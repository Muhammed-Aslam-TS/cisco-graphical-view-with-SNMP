import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import snmp from 'net-snmp';

process.env.NODE_ENV = 'test';
process.env.SNMP_PORT = '12169';
process.env.AP_ADMIN_USERNAME = 'admin';
process.env.AP_ADMIN_PASSWORD = 'admin';

const { createApp } = await import('../src/server.js');

test('TP-Link Virtual AP Portal Auth, Radios, SSIDs, Clients & SNMP Agent', async () => {
  const { app, state, snmpAgent } = await createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Public info works without auth and clearly marks simulator
    const infoRes = await fetch(`${baseUrl}/api/ap/info`);
    assert.equal(infoRes.status, 200);
    const info = await infoRes.json();
    assert.equal(info.isSimulated, true);

    // 2. Unauthenticated status request returns 401 Basic challenge
    const unauthStatus = await fetch(`${baseUrl}/api/ap/status`);
    assert.equal(unauthStatus.status, 401);
    assert.ok(unauthStatus.headers.get('www-authenticate')?.includes('Basic'));

    // 3. /basic-portal rejects wrong creds and accepts right creds
    const wrongBasic = await fetch(`${baseUrl}/basic-portal`, {
      headers: { Authorization: `Basic ${Buffer.from('admin:wrong').toString('base64')}` },
    });
    assert.equal(wrongBasic.status, 401);

    const goodBasic = await fetch(`${baseUrl}/basic-portal`, {
      headers: { Authorization: `Basic ${Buffer.from('admin:admin').toString('base64')}` },
    });
    assert.equal(goodBasic.status, 200);

    // 4. Bearer login flow
    const loginRes = await fetch(`${baseUrl}/api/ap/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin' }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = await loginRes.json();
    assert.ok(token);

    // 5. Update 5GHz radio + create SSID + associate wireless client + tick counters
    const radioRes = await fetch(`${baseUrl}/api/ap/radios/5g`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ channel: 149, width: '80 MHz' }),
    });
    assert.equal(radioRes.status, 200);
    assert.equal((await radioRes.json()).radio.channel, 149);

    const ssidRes = await fetch(`${baseUrl}/api/ap/ssids`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: 'Lab-WiFi6', band: '5GHz', vlanId: 50 }),
    });
    assert.equal(ssidRes.status, 201);

    const beforeOctets = state.switchUplink.inOctets;
    state.tick();
    assert.ok(state.switchUplink.inOctets > beforeOctets);

    // 6. Real UDP SNMPv2c check against AP SNMP agent
    const session = snmp.createSession('127.0.0.1', 'public', { port: 12169, timeout: 2000 });
    const vbs = await new Promise((resolve, reject) => {
      session.get(['1.3.6.1.2.1.1.5.0', '1.3.6.1.2.1.2.2.1.2.1'], (err, data) => {
        session.close();
        if (err) reject(err);
        else resolve(data);
      });
    });
    assert.equal(vbs[0].value.toString(), state.name);
    assert.ok(vbs[1].value.toString().includes('eth0'));
  } finally {
    snmpAgent.stop();
    await new Promise((resolve) => server.close(resolve));
  }
});
