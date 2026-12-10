import snmp from 'net-snmp';
import { env } from '../config/env.js';

function createScalarProvider(name, oid, type, value) {
  return {
    name,
    type: snmp.MibProviderType.Scalar,
    oid,
    scalarType: type,
    maxAccess: snmp.MaxAccess['read-only'],
    defVal: value,
  };
}

function createTableProvider(name, oid, columns, index) {
  return {
    name,
    type: snmp.MibProviderType.Table,
    oid,
    maxAccess: snmp.MaxAccess['read-only'],
    tableColumns: columns,
    tableIndex: index,
  };
}

export class ApSnmpAgent {
  constructor(state) {
    this.state = state;
    this.agent = null;
    this.mib = null;
  }

  start() {
    if (this.agent || !env.snmp.enabled) return Promise.resolve();

    return new Promise((resolve) => {
      try {
        const agent = snmp.createAgent(
          {
            port: env.snmp.port,
            address: env.snmp.host,
            disableAuthorization: false,
            accessControlModelType: snmp.AccessControlModelType.None,
            transport: 'udp4',
          },
          () => {}
        );

        const authorizer = agent.getAuthorizer();
        if (env.snmp.v2cCommunity) {
          authorizer.addCommunity(env.snmp.v2cCommunity);
        }
        if (env.snmp.v3User) {
          authorizer.addUser({
            name: env.snmp.v3User,
            level: snmp.SecurityLevel.authPriv,
            authProtocol: snmp.AuthProtocols.sha,
            authKey: env.snmp.v3AuthPass,
            privProtocol: snmp.PrivProtocols.aes,
            privKey: env.snmp.v3PrivPass,
          });
        }

        const mib = agent.getMib();
        mib.registerProvider(
          createScalarProvider(
            'sysDescr',
            '1.3.6.1.2.1.1.1',
            snmp.ObjectType.OctetString,
            `TP-Link Omada ${this.state.model} (Virtual Simulator) Firmware ${this.state.firmware}`
          )
        );
        mib.registerProvider(
          createScalarProvider('sysObjectID', '1.3.6.1.2.1.1.2', snmp.ObjectType.OID, '1.3.6.1.4.1.11863.1.1.1')
        );
        mib.registerProvider(createScalarProvider('sysUpTime', '1.3.6.1.2.1.1.3', snmp.ObjectType.TimeTicks, 0));
        mib.registerProvider(
          createScalarProvider('sysName', '1.3.6.1.2.1.1.5', snmp.ObjectType.OctetString, this.state.name)
        );
        mib.registerProvider(
          createScalarProvider('sysLocation', '1.3.6.1.2.1.1.6', snmp.ObjectType.OctetString, this.state.location)
        );

        mib.registerProvider(
          createTableProvider(
            'ifEntry',
            '1.3.6.1.2.1.2.2.1',
            [
              { number: 1, name: 'ifIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 2, name: 'ifDescr', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 3, name: 'ifType', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 5, name: 'ifSpeed', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 7, name: 'ifAdminStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 8, name: 'ifOperStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 10, name: 'ifInOctets', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
              { number: 16, name: 'ifOutOctets', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
            ],
            [{ columnName: 'ifIndex' }]
          )
        );

        this.agent = agent;
        this.mib = mib;
        this.sync();
        resolve();
      } catch (err) {
        console.error('[TP-LINK AP SIM] SNMP init error:', err.message);
        resolve();
      }
    });
  }

  sync() {
    if (!this.mib) return;
    this.mib.setScalarValue('sysUpTime', this.state.getUptimeSec() * 100);
    this.mib.setScalarValue('sysName', this.state.name);

    const rows = [
      [
        1,
        'eth0 (2.5G PoE+ Uplink)',
        6,
        2_500_000_000,
        this.state.switchUplink.connected ? 1 : 2,
        this.state.switchUplink.connected ? 1 : 2,
        Number(this.state.switchUplink.inOctets & 0xffffffffn),
        Number(this.state.switchUplink.outOctets & 0xffffffffn),
      ],
      [
        2,
        'wlan0 (2.4GHz Radio)',
        71,
        574_000_000,
        this.state.radios['2.4g'].enabled ? 1 : 2,
        this.state.radios['2.4g'].enabled ? 1 : 2,
        Number(this.state.radios['2.4g'].rxBytes & 0xffffffffn),
        Number(this.state.radios['2.4g'].txBytes & 0xffffffffn),
      ],
      [
        3,
        'wlan1 (5GHz Radio)',
        71,
        2_402_000_000,
        this.state.radios['5g'].enabled ? 1 : 2,
        this.state.radios['5g'].enabled ? 1 : 2,
        Number(this.state.radios['5g'].rxBytes & 0xffffffffn),
        Number(this.state.radios['5g'].txBytes & 0xffffffffn),
      ],
    ];

    for (const row of rows) {
      try {
        this.mib.deleteTableRow('ifEntry', [row[0]]);
      } catch {
        // ignore missing row on initial add
      }
      this.mib.addTableRow('ifEntry', row);
    }
  }

  stop() {
    if (!this.agent) return;
    try {
      this.agent.close();
    } catch {
      // ignore close errors
    }
    this.agent = null;
    this.mib = null;
  }
}
