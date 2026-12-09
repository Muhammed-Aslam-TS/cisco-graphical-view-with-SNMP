import snmp from 'net-snmp';

const MAX_U32 = 4294967296n;

export function toCounter64Buffer(bigVal) {
  const buf = Buffer.alloc(8);
  const safe = bigVal >= 0n ? bigVal : 0n;
  buf.writeBigUInt64BE(safe);
  return buf;
}

export function toCounter32Number(bigVal) {
  const safe = bigVal >= 0n ? bigVal : 0n;
  return Number(safe % MAX_U32);
}

export function macToBuffer(macStr) {
  return Buffer.from(
    macStr
      .split(':')
      .map((hex) => Number.parseInt(hex, 16))
  );
}

export function macToBytes(macStr) {
  return macStr.split(':').map((hex) => Number.parseInt(hex, 16));
}

export function ipToBytes(ipStr) {
  return ipStr.split('.').map((octet) => Number.parseInt(octet, 10));
}

/**
 * Encode RFC 2674 PortList bitmask OCTET STRING for ports 1..28.
 */
export function encodePortListBitmask(portNumbers) {
  const buf = Buffer.alloc(4, 0); // 32 ports capacity
  for (const p of portNumbers) {
    if (p < 1 || p > 32) continue;
    const byteIdx = Math.floor((p - 1) / 8);
    const bit = (p - 1) % 8;
    buf[byteIdx] |= 0x80 >> bit;
  }
  return buf;
}

const ADMIN_CODE = { up: 1, down: 2, testing: 3 };
const OPER_CODE = { up: 1, down: 2, testing: 3 };
const DUPLEX_CODE = { unknown: 1, half: 2, full: 3 };
const POE_DETECT_CODE = { disabled: 1, searching: 2, deliveringPower: 3, fault: 4 };

export class SimulatorMibRegistry {
  constructor(mib, state) {
    this.mib = mib;
    this.state = state;
    this.dynamicKeys = {
      ipAddr: new Set(),
      dot1qVlanStatic: new Set(),
      dot1qVlanCurrent: new Set(),
      dot1qTpFdb: new Set(),
      dot1dTpFdb: new Set(),
      ipNetToMedia: new Set(),
      lldpRem: new Set(),
      lldpRemManAddr: new Set(),
    };
  }

  registerAll() {
    this._registerScalars();
    this._registerIpMib();
    this._registerIfMib();
    this._registerEtherLikeMib();
    this._registerBridgeMib();
    this._registerQBridgeMib();
    this._registerIfXMib();
    this._registerHostResourcesMib();
    this._registerEntityMib();
    this._registerPoeMib();
    this._registerCiscoSmbMib();
    this._registerCiscoEnvMonAndMemoryMib();
    this._registerLldpMib();
    this.syncDynamic();
  }

  _regScalar(name, oidBase, scalarType, initialValue) {
    this.mib.registerProvider({
      name,
      type: snmp.MibProviderType.Scalar,
      oid: oidBase,
      scalarType,
      maxAccess: snmp.MaxAccess['read-only'],
    });
    this.mib.setScalarValue(name, initialValue);
  }

  _registerScalars() {
    this._regScalar('sysDescr', '1.3.6.1.2.1.1.1', snmp.ObjectType.OctetString, this.state.sysDescr);
    this._regScalar('sysObjectID', '1.3.6.1.2.1.1.2', snmp.ObjectType.OID, this.state.sysObjectID);
    this._regScalar('sysUpTime', '1.3.6.1.2.1.1.3', snmp.ObjectType.TimeTicks, this.state.getUptimeTicks());
    this._regScalar('sysContact', '1.3.6.1.2.1.1.4', snmp.ObjectType.OctetString, this.state.sysContact);
    this._regScalar('sysName', '1.3.6.1.2.1.1.5', snmp.ObjectType.OctetString, this.state.sysName);
    this._regScalar('sysLocation', '1.3.6.1.2.1.1.6', snmp.ObjectType.OctetString, this.state.sysLocation);

    this._regScalar(
      'rlCpuUtilDuringLastMinute',
      '1.3.6.1.4.1.9.6.1.101.1.8',
      snmp.ObjectType.Integer,
      this.state.cpuPercent
    );
  }

  _registerIpMib() {
    this.mib.registerProvider({
      name: 'ipAddrEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.4.20.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'ipAdEntAddr', type: snmp.ObjectType.IpAddress, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 2, name: 'ipAdEntIfIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'ipAdEntNetMask', type: snmp.ObjectType.IpAddress, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'ipAdEntAddr' }],
    });

    this.mib.registerProvider({
      name: 'ipNetToMediaEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.4.22.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'ipNetToMediaIfIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 2, name: 'ipNetToMediaPhysAddress', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'ipNetToMediaNetAddress', type: snmp.ObjectType.IpAddress, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 4, name: 'ipNetToMediaType', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [
        { columnName: 'ipNetToMediaIfIndex' },
        { columnName: 'ipNetToMediaNetAddress' },
      ],
    });
  }

  _registerIfMib() {
    this.mib.registerProvider({
      name: 'ifEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.2.2.1',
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
        { number: 9, name: 'ifLastChange', type: snmp.ObjectType.TimeTicks, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 10, name: 'ifInOctets', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 11, name: 'ifInUcastPkts', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 13, name: 'ifInDiscards', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 14, name: 'ifInErrors', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 16, name: 'ifOutOctets', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 17, name: 'ifOutUcastPkts', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 19, name: 'ifOutDiscards', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 20, name: 'ifOutErrors', type: snmp.ObjectType.Counter, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'ifIndex' }],
    });

    for (const p of this.state.ports) {
      this.mib.addTableRow('ifEntry', [
        p.ifIndex,
        p.descr,
        p.ifType,
        p.mtu,
        p.speedBps,
        p.macBytes,
        ADMIN_CODE[p.adminStatus],
        OPER_CODE[p.operStatus],
        p.lastChangeTicks,
        toCounter32Number(p.inOctets),
        toCounter32Number(p.inUcastPkts),
        p.inDiscards,
        p.inErrors,
        toCounter32Number(p.outOctets),
        toCounter32Number(p.outUcastPkts),
        p.outDiscards,
        p.outErrors,
      ]);
    }
  }

  _registerEtherLikeMib() {
    this.mib.registerProvider({
      name: 'dot3StatsEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.10.7.2.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'dot3StatsIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 19, name: 'dot3StatsDuplexStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'dot3StatsIndex' }],
    });

    for (const p of this.state.ports) {
      this.mib.addTableRow('dot3StatsEntry', [p.ifIndex, DUPLEX_CODE[p.duplex] || 1]);
    }
  }

  _registerBridgeMib() {
    this.mib.registerProvider({
      name: 'dot1dBasePortEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.17.1.4.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'dot1dBasePort', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 2, name: 'dot1dBasePortIfIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'dot1dBasePort' }],
    });

    for (const p of this.state.ports) {
      this.mib.addTableRow('dot1dBasePortEntry', [p.portNumber, p.ifIndex]);
    }

    this.mib.registerProvider({
      name: 'dot1dTpFdbEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.17.4.3.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'dot1dTpFdbAddress', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 2, name: 'dot1dTpFdbPort', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'dot1dTpFdbStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'dot1dTpFdbAddress' }],
    });
  }

  _registerQBridgeMib() {
    this.mib.registerProvider({
      name: 'dot1qTpFdbEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.17.7.1.2.2.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'qFdbVlan', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 1, name: 'dot1qTpFdbAddress', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'dot1qTpFdbPort', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'dot1qTpFdbStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'qFdbVlan' }, { columnName: 'dot1qTpFdbAddress' }],
    });

    this.mib.registerProvider({
      name: 'dot1qVlanCurrentEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.17.7.1.4.2.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'dot1qVlanTimeMark', type: snmp.ObjectType.TimeTicks, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'dot1qVlanIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 4, name: 'dot1qVlanCurrentEgressPorts', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'dot1qVlanCurrentUntaggedPorts', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'dot1qVlanTimeMark' }, { columnName: 'dot1qVlanIndex' }],
    });

    this.mib.registerProvider({
      name: 'dot1qVlanStaticEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.17.7.1.4.3.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'vlanStaticIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 1, name: 'dot1qVlanStaticName', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 2, name: 'dot1qVlanStaticEgressPorts', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 4, name: 'dot1qVlanStaticUntaggedPorts', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'dot1qVlanStaticRowStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'vlanStaticIdx' }],
    });

    this.mib.registerProvider({
      name: 'dot1qPortVlanEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.17.7.1.4.5.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'qPortIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 1, name: 'dot1qPvid', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'qPortIdx' }],
    });

    for (const p of this.state.ports) {
      this.mib.addTableRow('dot1qPortVlanEntry', [p.portNumber, p.pvid]);
    }
  }

  _registerIfXMib() {
    this.mib.registerProvider({
      name: 'ifXEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.31.1.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'ifXIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 1, name: 'ifName', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 6, name: 'ifHCInOctets', type: snmp.ObjectType.Counter64, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 10, name: 'ifHCOutOctets', type: snmp.ObjectType.Counter64, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 15, name: 'ifHighSpeed', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 18, name: 'ifAlias', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'ifXIdx' }],
    });

    for (const p of this.state.ports) {
      this.mib.addTableRow('ifXEntry', [
        p.ifIndex,
        p.name,
        toCounter64Buffer(p.inOctets),
        toCounter64Buffer(p.outOctets),
        p.highSpeedMbps,
        p.alias,
      ]);
    }
  }

  _registerEntityMib() {
    this.mib.registerProvider({
      name: 'entPhysicalEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.47.1.1.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'entPhysicalIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'entPhysicalDescr', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'entPhysicalClass', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 7, name: 'entPhysicalName', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 9, name: 'entPhysicalFirmwareRev', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 10, name: 'entPhysicalSoftwareRev', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 11, name: 'entPhysicalSerialNum', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 13, name: 'entPhysicalModelName', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'entPhysicalIndex' }],
    });

    this.mib.addTableRow('entPhysicalEntry', [
      1,
      this.state.sysDescr,
      3, // chassis
      this.state.sysName,
      this.state.firmwareVersion,
      this.state.firmwareVersion,
      this.state.serialNumber,
      'C1300-24P-4G (Virtual)',
    ]);
  }

  _registerPoeMib() {
    this.mib.registerProvider({
      name: 'pethPsePortEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.105.1.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'pethPsePortGroupIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'pethPsePortIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 3, name: 'pethPsePortAdminEnable', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 6, name: 'pethPsePortDetectionStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 7, name: 'pethPsePortPowerClassifications', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'pethPsePortGroupIndex' }, { columnName: 'pethPsePortIndex' }],
    });

    for (const p of this.state.ports.filter((x) => x.poe.supported)) {
      this.mib.addTableRow('pethPsePortEntry', [
        1,
        p.portNumber,
        p.poe.adminEnabled ? 1 : 2,
        POE_DETECT_CODE[p.poe.detectionStatus] || 2,
        p.poe.powerClass || 1,
      ]);
    }

    this.mib.registerProvider({
      name: 'pethMainPseEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.105.1.3.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'pethMainPseGroupIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'pethMainPsePower', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'pethMainPseOperStatus', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 4, name: 'pethMainPseConsumptionPower', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'pethMainPseGroupIndex' }],
    });

    const poeSum = this.state.getPoeSummary();
    this.mib.addTableRow('pethMainPseEntry', [
      1,
      poeSum.budgetWatts,
      1,
      Math.round(poeSum.consumedWatts),
    ]);
  }

  _registerCiscoSmbMib() {
    this.mib.registerProvider({
      name: 'rlEnvTempEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.4.1.9.6.1.101.53.15.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'rlTempUnitIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 10, name: 'rlPhdUnitEnvParamTempSensorValue', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'rlTempUnitIdx' }],
    });
    this.mib.addTableRow('rlEnvTempEntry', [1, this.state.temperatureC]);

    this.mib.registerProvider({
      name: 'rlPethPsePortEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.4.1.9.6.1.101.108.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'rlPoeIfIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 4, name: 'rlPethPsePortPowerLimit', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'rlPethPsePortOutputPower', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'rlPoeIfIdx' }],
    });

    for (const p of this.state.ports.filter((x) => x.poe.supported)) {
      this.mib.addTableRow('rlPethPsePortEntry', [
        p.ifIndex,
        Math.round((p.poe.allocatedWatts || 0) * 1000),
        Math.round((p.poe.consumedWatts || 0) * 1000),
      ]);
    }
  }

  _registerHostResourcesMib() {
    this.mib.registerProvider({
      name: 'hrStorageEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.2.1.25.2.3.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'hrStorageIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 2, name: 'hrStorageType', type: snmp.ObjectType.OID, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'hrStorageDescr', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 4, name: 'hrStorageAllocationUnits', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'hrStorageSize', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 6, name: 'hrStorageUsed', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'hrStorageIndex' }],
    });

    const unit = 1024;
    this.mib.addTableRow('hrStorageEntry', [
      1,
      '1.3.6.1.2.1.25.2.1.2', // hrStorageRam
      'System DDR4 RAM',
      unit,
      Math.round(this.state.memory.totalBytes / unit),
      Math.round(this.state.memory.usedBytes / unit),
    ]);
    this.mib.addTableRow('hrStorageEntry', [
      2,
      '1.3.6.1.2.1.25.2.1.4', // hrStorageFixedDisk
      this.state.storage.name,
      unit,
      Math.round(this.state.storage.totalBytes / unit),
      Math.round(this.state.storage.usedBytes / unit),
    ]);
  }

  _registerCiscoEnvMonAndMemoryMib() {
    const ENVMON_STATE = { normal: 1, warning: 2, critical: 3, shutdown: 4, notPresent: 5, notFunctioning: 6 };

    this.mib.registerProvider({
      name: 'ciscoEnvMonFanStatusEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.4.1.9.9.13.1.4.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'fanIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'ciscoEnvMonFanStatusDescr', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'ciscoEnvMonFanState', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'fanIdx' }],
    });
    for (const fan of this.state.fans) {
      this.mib.addTableRow('ciscoEnvMonFanStatusEntry', [
        fan.index,
        fan.name,
        ENVMON_STATE[fan.state] || 1,
      ]);
    }

    this.mib.registerProvider({
      name: 'ciscoEnvMonSupplyStatusEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.4.1.9.9.13.1.5.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'psuIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'ciscoEnvMonSupplyStatusDescr', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 3, name: 'ciscoEnvMonSupplyState', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 4, name: 'ciscoEnvMonSupplySource', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'psuIdx' }],
    });
    for (const psu of this.state.powerSupplies) {
      this.mib.addTableRow('ciscoEnvMonSupplyStatusEntry', [
        psu.index,
        psu.name,
        ENVMON_STATE[psu.state] || 1,
        2, // ac
      ]);
    }

    this.mib.registerProvider({
      name: 'ciscoMemoryPoolEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.3.6.1.4.1.9.9.48.1.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'memPoolIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'ciscoMemoryPoolName', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'ciscoMemoryPoolUsed', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 6, name: 'ciscoMemoryPoolFree', type: snmp.ObjectType.Gauge, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'memPoolIdx' }],
    });
    this.mib.addTableRow('ciscoMemoryPoolEntry', [
      1,
      'Processor',
      this.state.memory.usedBytes,
      Math.max(0, this.state.memory.totalBytes - this.state.memory.usedBytes),
    ]);
  }

  _registerLldpMib() {
    this.mib.registerProvider({
      name: 'lldpLocPortEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.0.8802.1.1.2.1.3.7.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'lldpLocPortNum', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 3, name: 'lldpLocPortId', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 4, name: 'lldpLocPortDesc', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [{ columnName: 'lldpLocPortNum' }],
    });

    for (const p of this.state.ports) {
      this.mib.addTableRow('lldpLocPortEntry', [p.portNumber, p.name, p.descr]);
    }

    this.mib.registerProvider({
      name: 'lldpRemEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.0.8802.1.1.2.1.4.1.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 1, name: 'lldpRemTimeMark', type: snmp.ObjectType.TimeTicks, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'lldpRemLocalPortNum', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 3, name: 'lldpRemIndex', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 4, name: 'lldpRemChassisIdSubtype', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 5, name: 'lldpRemChassisId', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 6, name: 'lldpRemPortIdSubtype', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 7, name: 'lldpRemPortId', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 8, name: 'lldpRemPortDesc', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 9, name: 'lldpRemSysName', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 10, name: 'lldpRemSysDesc', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
        { number: 12, name: 'lldpRemSysCapEnabled', type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [
        { columnName: 'lldpRemTimeMark' },
        { columnName: 'lldpRemLocalPortNum' },
        { columnName: 'lldpRemIndex' },
      ],
    });

    this.mib.registerProvider({
      name: 'lldpRemManAddrEntry',
      type: snmp.MibProviderType.Table,
      oid: '1.0.8802.1.1.2.1.4.2.1',
      maxAccess: snmp.MaxAccess['read-only'],
      tableColumns: [
        { number: 0, name: 'mTimeMark', type: snmp.ObjectType.TimeTicks, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 1, name: 'mLocPort', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 2, name: 'mRemIdx', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 4, name: 'mSubtype', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 5, name: 'mAddrLen', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 6, name: 'mA1', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 7, name: 'mA2', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 8, name: 'mA3', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 9, name: 'mA4', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['not-accessible'] },
        { number: 3, name: 'lldpRemManAddrIfSubtype', type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess['read-only'] },
      ],
      tableIndex: [
        { columnName: 'mTimeMark' },
        { columnName: 'mLocPort' },
        { columnName: 'mRemIdx' },
        { columnName: 'mSubtype' },
        { columnName: 'mAddrLen' },
        { columnName: 'mA1' },
        { columnName: 'mA2' },
        { columnName: 'mA3' },
        { columnName: 'mA4' },
      ],
    });
  }

  _reconcileTable(tableName, keySet, desiredRows) {
    const desiredMap = new Map(desiredRows.map((r) => [r.key, r]));

    for (const existingKey of Array.from(keySet)) {
      if (!desiredMap.has(existingKey)) {
        const idx = JSON.parse(existingKey);
        try {
          this.mib.deleteTableRow(tableName, idx);
        } catch {
          // ignore if missing
        }
        keySet.delete(existingKey);
      }
    }

    for (const [key, row] of desiredMap.entries()) {
      if (keySet.has(key)) {
        try {
          this.mib.deleteTableRow(tableName, row.index);
        } catch {
          // ignore
        }
      }
      this.mib.addTableRow(tableName, row.values);
      keySet.add(key);
    }
  }

  syncCountersAndScalars() {
    this.mib.setScalarValue('sysUpTime', this.state.getUptimeTicks());
    this.mib.setScalarValue('sysName', this.state.sysName);
    this.mib.setScalarValue('rlCpuUtilDuringLastMinute', this.state.cpuPercent);
    this.mib.setTableSingleCell('rlEnvTempEntry', 10, [1], this.state.temperatureC);

    const memFree = Math.max(0, this.state.memory.totalBytes - this.state.memory.usedBytes);
    this.mib.setTableSingleCell('ciscoMemoryPoolEntry', 5, [1], this.state.memory.usedBytes);
    this.mib.setTableSingleCell('ciscoMemoryPoolEntry', 6, [1], memFree);
    this.mib.setTableSingleCell('hrStorageEntry', 6, [1], Math.round(this.state.memory.usedBytes / 1024));
    this.mib.setTableSingleCell('hrStorageEntry', 6, [2], Math.round(this.state.storage.usedBytes / 1024));

    for (const p of this.state.ports) {
      this.mib.setTableSingleCell('ifEntry', 5, [p.ifIndex], p.speedBps);
      this.mib.setTableSingleCell('ifEntry', 7, [p.ifIndex], ADMIN_CODE[p.adminStatus]);
      this.mib.setTableSingleCell('ifEntry', 8, [p.ifIndex], OPER_CODE[p.operStatus]);
      this.mib.setTableSingleCell('ifEntry', 9, [p.ifIndex], p.lastChangeTicks);
      this.mib.setTableSingleCell('ifEntry', 10, [p.ifIndex], toCounter32Number(p.inOctets));
      this.mib.setTableSingleCell('ifEntry', 11, [p.ifIndex], toCounter32Number(p.inUcastPkts));
      this.mib.setTableSingleCell('ifEntry', 13, [p.ifIndex], p.inDiscards);
      this.mib.setTableSingleCell('ifEntry', 14, [p.ifIndex], p.inErrors);
      this.mib.setTableSingleCell('ifEntry', 16, [p.ifIndex], toCounter32Number(p.outOctets));
      this.mib.setTableSingleCell('ifEntry', 17, [p.ifIndex], toCounter32Number(p.outUcastPkts));
      this.mib.setTableSingleCell('ifEntry', 19, [p.ifIndex], p.outDiscards);
      this.mib.setTableSingleCell('ifEntry', 20, [p.ifIndex], p.outErrors);

      this.mib.setTableSingleCell('ifXEntry', 6, [p.ifIndex], toCounter64Buffer(p.inOctets));
      this.mib.setTableSingleCell('ifXEntry', 10, [p.ifIndex], toCounter64Buffer(p.outOctets));
      this.mib.setTableSingleCell('ifXEntry', 15, [p.ifIndex], p.highSpeedMbps);

      this.mib.setTableSingleCell('dot3StatsEntry', 19, [p.ifIndex], DUPLEX_CODE[p.duplex] || 1);
      this.mib.setTableSingleCell('dot1qPortVlanEntry', 1, [p.portNumber], p.pvid);

      if (p.poe.supported) {
        this.mib.setTableSingleCell('pethPsePortEntry', 3, [1, p.portNumber], p.poe.adminEnabled ? 1 : 2);
        this.mib.setTableSingleCell(
          'pethPsePortEntry',
          6,
          [1, p.portNumber],
          POE_DETECT_CODE[p.poe.detectionStatus] || 2
        );
        this.mib.setTableSingleCell(
          'rlPethPsePortEntry',
          4,
          [p.ifIndex],
          Math.round((p.poe.allocatedWatts || 0) * 1000)
        );
        this.mib.setTableSingleCell(
          'rlPethPsePortEntry',
          5,
          [p.ifIndex],
          Math.round((p.poe.consumedWatts || 0) * 1000)
        );
      }
    }

    const poeSum = this.state.getPoeSummary();
    this.mib.setTableSingleCell('pethMainPseEntry', 2, [1], poeSum.budgetWatts);
    this.mib.setTableSingleCell('pethMainPseEntry', 4, [1], Math.round(poeSum.consumedWatts));
  }

  syncDynamic() {
    this.syncCountersAndScalars();

    // VLANs
    const staticRows = [];
    const currentRows = [];
    for (const v of this.state.vlans) {
      const untaggedPorts = this.state.ports
        .filter((p) => p.pvid === v.vlanId)
        .map((p) => p.portNumber);
      const taggedPorts = this.state.ports
        .filter((p) => p.taggedVlans.includes(v.vlanId) && p.pvid !== v.vlanId)
        .map((p) => p.portNumber);
      const egressPorts = Array.from(new Set([...untaggedPorts, ...taggedPorts]));
      const egressMask = encodePortListBitmask(egressPorts);
      const untaggedMask = encodePortListBitmask(untaggedPorts);

      staticRows.push({
        key: JSON.stringify([v.vlanId]),
        index: [v.vlanId],
        values: [v.vlanId, v.name, egressMask, untaggedMask, 1],
      });
      currentRows.push({
        key: JSON.stringify([0, v.vlanId]),
        index: [0, v.vlanId],
        values: [0, v.vlanId, egressMask, untaggedMask],
      });
    }
    this._reconcileTable('dot1qVlanStaticEntry', this.dynamicKeys.dot1qVlanStatic, staticRows);
    this._reconcileTable('dot1qVlanCurrentEntry', this.dynamicKeys.dot1qVlanCurrent, currentRows);

    // Switch L3 Interface IPs (IP-MIB ipAddrTable)
    const ipAddrRows = [];
    for (const port of this.state.ports) {
      if (!port.interfaceIp) continue;
      ipAddrRows.push({
        key: JSON.stringify([port.interfaceIp]),
        index: [port.interfaceIp],
        values: [port.interfaceIp, port.ifIndex, '255.255.255.0'],
      });
    }
    this._reconcileTable('ipAddrEntry', this.dynamicKeys.ipAddr, ipAddrRows);

    // MAC & ARP entries (only on operStatus === 'up' ports)
    const qFdbRows = [];
    const dFdbRows = [];
    const arpRows = [];
    for (const entry of this.state.macEntries) {
      const port = this.state.ports.find((p) => p.portNumber === entry.portNumber);
      if (!port || port.operStatus !== 'up') continue;
      const macBuf = macToBuffer(entry.mac);

      qFdbRows.push({
        key: JSON.stringify([port.pvid, entry.mac]),
        index: [port.pvid, macBuf],
        values: [port.pvid, macBuf, port.portNumber, 3], // 3 = learned
      });
      dFdbRows.push({
        key: JSON.stringify([entry.mac]),
        index: [macBuf],
        values: [macBuf, port.portNumber, 3],
      });
      if (entry.ip) {
        arpRows.push({
          key: JSON.stringify([port.ifIndex, entry.ip]),
          index: [port.ifIndex, entry.ip],
          values: [port.ifIndex, macBuf, entry.ip, 3], // 3 = dynamic
        });
      }
    }
    this._reconcileTable('dot1qTpFdbEntry', this.dynamicKeys.dot1qTpFdb, qFdbRows);
    this._reconcileTable('dot1dTpFdbEntry', this.dynamicKeys.dot1dTpFdb, dFdbRows);
    this._reconcileTable('ipNetToMediaEntry', this.dynamicKeys.ipNetToMedia, arpRows);

    // LLDP Neighbors (only when active AND local port is up)
    const lldpRows = [];
    const lldpManRows = [];
    for (const n of this.state.neighbors) {
      const port = this.state.ports.find((p) => p.portNumber === n.localPortNum);
      if (!n.active || !port || port.operStatus !== 'up') continue;

      lldpRows.push({
        key: JSON.stringify([0, n.localPortNum, n.remIndex]),
        index: [0, n.localPortNum, n.remIndex],
        values: [
          0,
          n.localPortNum,
          n.remIndex,
          4, // macAddress chassis subtype
          macToBuffer(n.chassisId),
          5, // interfaceName port subtype
          n.portId,
          n.portDesc,
          n.sysName,
          n.sysDescr,
          Buffer.from([n.capabilities, 0x00]),
        ],
      });

      if (n.managementIp) {
        const [a1, a2, a3, a4] = ipToBytes(n.managementIp);
        const idx = [0, n.localPortNum, n.remIndex, 1, 4, a1, a2, a3, a4];
        lldpManRows.push({
          key: JSON.stringify(idx),
          index: idx,
          values: [...idx, 2], // ifIndex subtype
        });
      }
    }
    this._reconcileTable('lldpRemEntry', this.dynamicKeys.lldpRem, lldpRows);
    this._reconcileTable('lldpRemManAddrEntry', this.dynamicKeys.lldpRemManAddr, lldpManRows);
  }
}
