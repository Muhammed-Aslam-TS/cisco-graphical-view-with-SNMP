import test from 'node:test';
import assert from 'node:assert/strict';
import snmp from 'net-snmp';
import { SnmpClient, decodePortListBitmask } from '../src/snmp/snmpClient.js';
import { pollSystemInfo } from '../src/snmp/systemMonitor.js';
import { classifyInterface, computeLedState, pollInterfaces } from '../src/snmp/interfaceMonitor.js';
import { calculateTrafficRates, computeCounterDelta, pollTrafficCounters } from '../src/snmp/trafficMonitor.js';
import { pollVlans } from '../src/snmp/vlanMonitor.js';
import { pollPoe } from '../src/snmp/poeMonitor.js';
import { pollLldpNeighbors } from '../src/snmp/lldpMonitor.js';
import { encryptSecret, decryptSecret } from '../src/utils/crypto.js';
import { OIDS } from '../src/snmp/oids.js';

function createScalarProvider(oid, type, value) {
  return {
    name: oid,
    type: snmp.MibProviderType.Scalar,
    oid,
    scalarType: type,
    handler: (mibRequest) => {
      mibRequest.done();
    },
    value,
  };
}

test('AES-256-GCM credential encryption roundtrip', () => {
  const secret = 'SuperSecretAuthPass!99';
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(encrypted.split(':').length, 3);
  assert.equal(decryptSecret(encrypted), secret);
});

test('Cisco Catalyst 1300 interface classifier and LED rules', () => {
  assert.deepEqual(classifyInterface('gi1', 'GigabitEthernet1', 6), {
    portType: 'ethernet',
    portNumber: 1,
    isPhysical: true,
  });
  assert.deepEqual(classifyInterface('gi24', 'GigabitEthernet24', 6), {
    portType: 'ethernet',
    portNumber: 24,
    isPhysical: true,
  });
  assert.deepEqual(classifyInterface('gi25', 'GigabitEthernet25', 6), {
    portType: 'sfp',
    portNumber: 25,
    isPhysical: true,
  });
  assert.deepEqual(classifyInterface('te1/0/2', 'TenGigabitEthernet1/0/2', 6), {
    portType: 'sfp',
    portNumber: 26,
    isPhysical: true,
  });
  assert.deepEqual(classifyInterface('vlan1', 'Vlan1', 53), {
    portType: 'vlan',
    portNumber: null,
    isPhysical: false,
  });

  assert.equal(computeLedState({ adminStatus: 'up', operStatus: 'up' }), 'green');
  assert.equal(computeLedState({ adminStatus: 'up', operStatus: 'down' }), 'red');
  assert.equal(computeLedState({ adminStatus: 'down', operStatus: 'down' }), 'grey');
  assert.equal(computeLedState({ adminStatus: 'up', operStatus: 'up', hasErrorWarning: true }), 'amber');
  assert.equal(computeLedState({ adminStatus: 'up', operStatus: 'up', hasPoeFault: true }), 'amber');
});

test('Traffic counter delta handles 32-bit rollover and reset', () => {
  const max32 = 4294967296;
  assert.equal(computeCounterDelta(1000, 2500, false), 1500);
  // 32-bit rollover: prev = max32 - 500, curr = 1500 => delta = 2000
  assert.equal(computeCounterDelta(max32 - 500, 1500, false), 2000);
  // 64-bit counter reset: curr < prev => 0 (no bogus spike)
  assert.equal(computeCounterDelta(500000, 100, true), 0);

  const prev = {
    inOctets: 10000,
    outOctets: 20000,
    inErrors: 0,
    outErrors: 0,
    lastCounterTimestamp: new Date(1000000),
  };
  const sample = {
    inOctets: 10000,
    outOctets: 20000,
    inErrors: 0,
    outErrors: 0,
    is64BitCounter: true,
    timestamp: new Date(1005000),
  };
  const idle = calculateTrafficRates(prev, sample);
  assert.equal(idle.hasTrafficActivity, false);
  assert.equal(idle.inBps, 0);

  const active = calculateTrafficRates(prev, {
    ...sample,
    inOctets: 20000, // +10000 bytes over 5s = 16000 bps
  });
  assert.equal(active.hasTrafficActivity, true);
  assert.equal(active.inBps, 16000);
});

test('Q-BRIDGE-MIB port list bitmask decoding', () => {
  // Byte 0: 0x81 = bits 0 and 7 => port 1 and port 8
  // Byte 1: 0x40 = bit 1 => port 10
  const buf = Buffer.from([0x81, 0x40]);
  assert.deepEqual(decodePortListBitmask(buf), [1, 8, 10]);
});

test('Real UDP SNMPv3 authPriv (SHA+AES) and SNMPv2c polling against net-snmp agent', async () => {
  const port = 16199;
  const agent = snmp.createAgent(
    {
      port,
      address: '127.0.0.1',
      disableAuthorization: false,
      accessControlModelType: snmp.AccessControlModelType.None,
      transport: 'udp4',
    },
    (error) => {
      // Agent reports ProcessingError when badClient sends an invalid auth digest during negative test
      if (error && error.name !== 'ProcessingError') throw error;
    }
  );

  const authorizer = agent.getAuthorizer();
  authorizer.addCommunity('public');
  authorizer.addUser({
    name: 'netmonv3',
    level: snmp.SecurityLevel.authPriv,
    authProtocol: snmp.AuthProtocols.sha,
    authKey: 'AuthPass1234',
    privProtocol: snmp.PrivProtocols.aes,
    privKey: 'PrivPass1234',
  });

  const mib = agent.getMib();

  const registerScalar = (oidWithZero, scalarType, val) => {
    const base = oidWithZero.replace(/\.0$/, '');
    mib.registerProvider({
      name: `prov_${base.replace(/\./g, '_')}`,
      type: snmp.MibProviderType.Scalar,
      oid: base,
      scalarType,
      maxAccess: snmp.MaxAccess['read-only'],
    });
    mib.setScalarValue(`prov_${base.replace(/\./g, '_')}`, val);
  };

  registerScalar(OIDS.sysDescr, snmp.ObjectType.OctetString, 'Cisco Catalyst 1300 C1300-24P-4G Switch');
  registerScalar(OIDS.sysObjectID, snmp.ObjectType.OID, '1.3.6.1.4.1.9.6.1.104.24.4');
  registerScalar(OIDS.sysUpTime, snmp.ObjectType.TimeTicks, 1234567);
  registerScalar(OIDS.sysContact, snmp.ObjectType.OctetString, 'noc@example.com');
  registerScalar(OIDS.sysName, snmp.ObjectType.OctetString, 'CORE-SW-01');
  registerScalar(OIDS.sysLocation, snmp.ObjectType.OctetString, 'Server Rack A1');

  // Register IF-MIB table entries (gi1 up, gi2 down, gi25 sfp up)
  mib.registerProvider({
    name: 'ifEntry',
    type: snmp.MibProviderType.Table,
    oid: OIDS.ifTable,
    maxAccess: snmp.MaxAccess['read-only'],
    tableColumns: [
      { number: 1, name: 'ifIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 2, name: 'ifDescr', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 3, name: 'ifType', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 4, name: 'ifMtu', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 5, name: 'ifSpeed', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 6, name: 'ifPhysAddress', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 7, name: 'ifAdminStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 8, name: 'ifOperStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 10, name: 'ifInOctets', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 14, name: 'ifInErrors', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 16, name: 'ifOutOctets', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
      { number: 20, name: 'ifOutErrors', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
    ],
    tableIndex: [{ columnName: 'ifIndex' }],
  });

  mib.addTableRow('ifEntry', [1, 'gi1', 6, 1500, 1000000000, Buffer.from([0x70, 0x69, 0x5a, 0x01, 0x02, 0x01]), 1, 1, 500000, 0, 750000, 0]);
  mib.addTableRow('ifEntry', [2, 'gi2', 6, 1500, 1000000000, Buffer.from([0x70, 0x69, 0x5a, 0x01, 0x02, 0x02]), 1, 2, 0, 0, 0, 0]);
  mib.addTableRow('ifEntry', [25, 'gi25', 6, 1500, 1000000000, Buffer.from([0x70, 0x69, 0x5a, 0x01, 0x02, 0x19]), 1, 1, 900000, 0, 800000, 0]);

  try {
    const v3Client = new SnmpClient(
      '127.0.0.1',
      {
        version: 'v3',
        port,
        timeoutMs: 2000,
        retries: 1,
        v3: {
          username: 'netmonv3',
          securityLevel: 'authPriv',
          authProtocol: 'sha',
          authPassword: 'AuthPass1234',
          privProtocol: 'aes',
          privPassword: 'PrivPass1234',
        },
      },
      { encrypted: false }
    );

    const sysInfo = await pollSystemInfo(v3Client);
    assert.equal(sysInfo.sysName, 'CORE-SW-01');
    assert.equal(sysInfo.sysDescr, 'Cisco Catalyst 1300 C1300-24P-4G Switch');
    assert.equal(sysInfo.sysUpTimeTicks, 1234567);

    const { interfaces } = await pollInterfaces(v3Client);
    assert.equal(interfaces.length, 3);
    assert.equal(interfaces[0].portType, 'ethernet');
    assert.equal(interfaces[0].ledState, 'green');
    assert.equal(interfaces[1].ledState, 'red');
    assert.equal(interfaces[2].portType, 'sfp');
    assert.equal(interfaces[2].portNumber, 25);

    const traffic = await pollTrafficCounters(v3Client, false);
    assert.equal(traffic.is64BitCounter, false);
    assert.equal(traffic.countersByIfIndex.get(1).inOctets, 500000);

    // Unsupported MIBs must return supported: false without inventing values
    const vlanRes = await pollVlans(v3Client, interfaces);
    assert.equal(vlanRes.supported, false);
    const poeRes = await pollPoe(v3Client, interfaces);
    assert.equal(poeRes.supported, false);
    assert.equal(poeRes.summary.poeConsumedWatts, null);
    const lldpRes = await pollLldpNeighbors(v3Client, interfaces);
    assert.equal(lldpRes.supported, false);

    // Test SNMPv2c too
    const v2Client = new SnmpClient(
      '127.0.0.1',
      { version: 'v2c', port, timeoutMs: 2000, retries: 1, v2c: { community: 'public' } },
      { encrypted: false }
    );
    const v2Sys = await pollSystemInfo(v2Client);
    assert.equal(v2Sys.sysName, 'CORE-SW-01');

    // Test wrong credentials reject cleanly
    const badClient = new SnmpClient(
      '127.0.0.1',
      {
        version: 'v3',
        port,
        timeoutMs: 1000,
        retries: 0,
        v3: {
          username: 'netmonv3',
          securityLevel: 'authPriv',
          authProtocol: 'sha',
          authPassword: 'WrongPassword',
          privProtocol: 'aes',
          privPassword: 'PrivPass1234',
        },
      },
      { encrypted: false }
    );
    await assert.rejects(() => pollSystemInfo(badClient));
  } finally {
    agent.close();
  }
});
