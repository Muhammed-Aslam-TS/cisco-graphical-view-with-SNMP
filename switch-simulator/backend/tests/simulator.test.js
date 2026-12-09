import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import snmp from 'net-snmp';
import { createSimulatorRuntime } from '../src/server.js';
import { env } from '../src/config/env.js';

function snmpGet(session, oids) {
  return new Promise((resolve, reject) => {
    session.get(oids, (err, vbs) => {
      if (err) reject(err);
      else resolve(vbs);
    });
  });
}

function snmpWalk(session, baseOid) {
  return new Promise((resolve, reject) => {
    const out = [];
    session.walk(
      baseOid,
      20,
      (vbs) => {
        for (const vb of vbs) {
          if (vb.oid === baseOid || vb.oid.startsWith(`${baseOid}.`)) {
            out.push(vb);
          } else {
            return true;
          }
        }
        return false;
      },
      (err) => {
        if (err) reject(err);
        else resolve(out);
      }
    );
  });
}

function decodeCounter64(buf) {
  let n = 0n;
  for (const b of buf) n = (n << 8n) + BigInt(b);
  return n;
}

test('Virtual Catalyst 1300 simulator full SNMPv3/v2c, counters, REST auth & scenarios', async () => {
  const { app, state, snmpAgent, trafficEngine } = createSimulatorRuntime();
  state.snmpPort = 11619; // isolated test port

  await snmpAgent.start();
  trafficEngine.start();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port: apiPort } = server.address();
  const apiBase = `http://127.0.0.1:${apiPort}/api/simulator`;

  try {
    // 1. Control API rejects unauthorized access
    const unauth = await fetch(`${apiBase}/status`);
    assert.equal(unauth.status, 401);

    const authHeaders = {
      'Content-Type': 'application/json',
      'x-simulator-key': env.apiKey,
    };

    // 2. Test SNMPv2c GET & WALK
    const v2 = snmp.createSession('127.0.0.1', env.snmpV2c.community, {
      port: state.snmpPort,
      version: snmp.Version2c,
      timeout: 2000,
      retries: 1,
    });
    const sysV2 = await snmpGet(v2, ['1.3.6.1.2.1.1.1.0', '1.3.6.1.2.1.1.5.0']);
    assert.match(sysV2[0].value.toString(), /Virtual Cisco Catalyst 1300/i);
    assert.equal(sysV2[1].value.toString(), env.switchHostname);
    v2.close();

    // 3. Test SNMPv3 authPriv (SHA+AES) GET & WALK across 28 ports
    const v3 = snmp.createV3Session(
      '127.0.0.1',
      {
        name: env.snmpV3.username,
        level: snmp.SecurityLevel.authPriv,
        authProtocol: snmp.AuthProtocols.sha,
        authKey: env.snmpV3.authPassword,
        privProtocol: snmp.PrivProtocols.aes,
        privKey: env.snmpV3.privPassword,
      },
      { port: state.snmpPort, version: snmp.Version3, timeout: 2500, retries: 1 }
    );

    const ifNames = await snmpWalk(v3, '1.3.6.1.2.1.31.1.1.1.1');
    assert.equal(ifNames.length, 28);
    assert.equal(ifNames[0].value.toString(), 'gi1');
    assert.equal(ifNames[27].value.toString(), 'gi28');

    // Verify VLAN, PoE, LLDP tables respond
    const vlans = await snmpWalk(v3, '1.3.6.1.2.1.17.7.1.4.3.1.1');
    assert.equal(vlans.length, 7);
    const poeMain = await snmpWalk(v3, '1.3.6.1.2.1.105.1.3.1.1.2');
    assert.equal(poeMain.length, 1);
    const lldpNames = await snmpWalk(v3, '1.0.8802.1.1.2.1.4.1.1.9');
    assert.ok(lldpNames.length >= 2);

    // 4. Verify 64-bit traffic counters increase over time
    const hc1 = await snmpGet(v3, ['1.3.6.1.2.1.31.1.1.1.6.1']);
    const val1 = decodeCounter64(hc1[0].value);
    await new Promise((r) => setTimeout(r, 1250));
    const hc2 = await snmpGet(v3, ['1.3.6.1.2.1.31.1.1.1.6.1']);
    const val2 = decodeCounter64(hc2[0].value);
    assert.ok(val2 > val1, `Expected ifHCInOctets.1 to increase (${val1} -> ${val2})`);

    // 5. Disconnect port 5 via REST API & verify SNMP ifOperStatus.5 flips from 1 -> 2
    const operBefore = await snmpGet(v3, ['1.3.6.1.2.1.2.2.1.8.5']);
    assert.equal(operBefore[0].value, 1);

    const downRes = await fetch(`${apiBase}/interfaces/5/down`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ mode: 'disconnect' }),
    });
    assert.equal(downRes.status, 200);

    const operAfter = await snmpGet(v3, ['1.3.6.1.2.1.2.2.1.8.5']);
    assert.equal(operAfter[0].value, 2);

    // 6. Verify wrong SNMPv3 password fails authentication
    const badV3 = snmp.createV3Session(
      '127.0.0.1',
      {
        name: env.snmpV3.username,
        level: snmp.SecurityLevel.authPriv,
        authProtocol: snmp.AuthProtocols.sha,
        authKey: 'WrongAuthPassword',
        privProtocol: snmp.PrivProtocols.aes,
        privKey: env.snmpV3.privPassword,
      },
      { port: state.snmpPort, version: snmp.Version3, timeout: 800, retries: 0 }
    );
    await assert.rejects(() => snmpGet(badV3, ['1.3.6.1.2.1.1.1.0']));
    badV3.close();
    v3.close();

    // 7. Scenario 5 makes SNMP agent stop
    const sc5 = await fetch(`${apiBase}/scenarios/5`, { method: 'POST', headers: authHeaders });
    assert.equal(sc5.status, 200);
    assert.equal(state.agentRunning, false);
  } finally {
    trafficEngine.stop();
    await snmpAgent.stop();
    server.close();
  }
});
