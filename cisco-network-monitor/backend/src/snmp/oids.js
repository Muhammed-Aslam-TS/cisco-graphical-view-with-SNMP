export const OIDS = {
  // System MIB (RFC 1213 / SNMPv2-MIB)
  sysDescr: '1.3.6.1.2.1.1.1.0',
  sysObjectID: '1.3.6.1.2.1.1.2.0',
  sysUpTime: '1.3.6.1.2.1.1.3.0',
  sysContact: '1.3.6.1.2.1.1.4.0',
  sysName: '1.3.6.1.2.1.1.5.0',
  sysLocation: '1.3.6.1.2.1.1.6.0',

  // IF-MIB (ifEntry)
  ifTable: '1.3.6.1.2.1.2.2.1',
  ifIndex: '1.3.6.1.2.1.2.2.1.1',
  ifDescr: '1.3.6.1.2.1.2.2.1.2',
  ifType: '1.3.6.1.2.1.2.2.1.3',
  ifMtu: '1.3.6.1.2.1.2.2.1.4',
  ifSpeed: '1.3.6.1.2.1.2.2.1.5',
  ifPhysAddress: '1.3.6.1.2.1.2.2.1.6',
  ifAdminStatus: '1.3.6.1.2.1.2.2.1.7',
  ifOperStatus: '1.3.6.1.2.1.2.2.1.8',
  ifLastChange: '1.3.6.1.2.1.2.2.1.9',
  ifInOctets: '1.3.6.1.2.1.2.2.1.10',
  ifInDiscards: '1.3.6.1.2.1.2.2.1.13',
  ifInErrors: '1.3.6.1.2.1.2.2.1.14',
  ifOutOctets: '1.3.6.1.2.1.2.2.1.16',
  ifOutDiscards: '1.3.6.1.2.1.2.2.1.19',
  ifOutErrors: '1.3.6.1.2.1.2.2.1.20',

  // IF-X-MIB (ifXEntry - 64-bit counters & names)
  ifXTable: '1.3.6.1.2.1.31.1.1.1',
  ifName: '1.3.6.1.2.1.31.1.1.1.1',
  ifHCInOctets: '1.3.6.1.2.1.31.1.1.1.6',
  ifHCOutOctets: '1.3.6.1.2.1.31.1.1.1.10',
  ifHighSpeed: '1.3.6.1.2.1.31.1.1.1.15',
  ifAlias: '1.3.6.1.2.1.31.1.1.1.18',

  // EtherLike-MIB
  dot3StatsDuplexStatus: '1.3.6.1.2.1.10.7.2.1.19',

  // BRIDGE-MIB
  dot1dBasePortIfIndex: '1.3.6.1.2.1.17.1.4.1.2',
  dot1dTpFdbAddress: '1.3.6.1.2.1.17.4.3.1.1',
  dot1dTpFdbPort: '1.3.6.1.2.1.17.4.3.1.2',
  dot1dTpFdbStatus: '1.3.6.1.2.1.17.4.3.1.3',

  // Q-BRIDGE-MIB
  dot1qTpFdbPort: '1.3.6.1.2.1.17.7.1.2.2.1.2',
  dot1qVlanCurrentEgressPorts: '1.3.6.1.2.1.17.7.1.4.2.1.4',
  dot1qVlanCurrentUntaggedPorts: '1.3.6.1.2.1.17.7.1.4.2.1.5',
  dot1qVlanStaticName: '1.3.6.1.2.1.17.7.1.4.3.1.1',
  dot1qVlanStaticEgressPorts: '1.3.6.1.2.1.17.7.1.4.3.1.2',
  dot1qVlanStaticUntaggedPorts: '1.3.6.1.2.1.17.7.1.4.3.1.4',
  dot1qVlanStaticRowStatus: '1.3.6.1.2.1.17.7.1.4.3.1.5',
  dot1qPvid: '1.3.6.1.2.1.17.7.1.4.5.1.1',

  // LLDP-MIB
  lldpLocPortId: '1.0.8802.1.1.2.1.3.7.1.3',
  lldpLocPortDesc: '1.0.8802.1.1.2.1.3.7.1.4',
  lldpRemTable: '1.0.8802.1.1.2.1.4.1.1',
  lldpRemChassisIdSubtype: '1.0.8802.1.1.2.1.4.1.1.4',
  lldpRemChassisId: '1.0.8802.1.1.2.1.4.1.1.5',
  lldpRemPortIdSubtype: '1.0.8802.1.1.2.1.4.1.1.6',
  lldpRemPortId: '1.0.8802.1.1.2.1.4.1.1.7',
  lldpRemPortDesc: '1.0.8802.1.1.2.1.4.1.1.8',
  lldpRemSysName: '1.0.8802.1.1.2.1.4.1.1.9',
  lldpRemSysDesc: '1.0.8802.1.1.2.1.4.1.1.10',
  lldpRemSysCapEnabled: '1.0.8802.1.1.2.1.4.1.1.12',
  lldpRemManAddrIfSubtype: '1.0.8802.1.1.2.1.4.2.1.3',

  // POWER-ETHERNET-MIB (RFC 3621)
  pethPsePortAdminEnable: '1.3.6.1.2.1.105.1.1.1.3',
  pethPsePortDetectionStatus: '1.3.6.1.2.1.105.1.1.1.6',
  pethPsePortPowerClassifications: '1.3.6.1.2.1.105.1.1.1.7',
  pethMainPsePower: '1.3.6.1.2.1.105.1.3.1.1.2',
  pethMainPseOperStatus: '1.3.6.1.2.1.105.1.3.1.1.3',
  pethMainPseConsumptionPower: '1.3.6.1.2.1.105.1.3.1.1.4',

  // Cisco Power Ethernet Ext MIB & Cisco Catalyst 1300 SMB PoE MIB
  cpeExtPsePortPwrAllocated: '1.3.6.1.4.1.9.9.402.1.2.1.7',
  cpeExtPsePortPwrConsumption: '1.3.6.1.4.1.9.9.402.1.2.1.9',
  rlPethPsePortPowerLimit: '1.3.6.1.4.1.9.6.1.101.108.1.1.4',
  rlPethPsePortOutputPower: '1.3.6.1.4.1.9.6.1.101.108.1.1.5',

  // ENTITY-MIB
  entPhysicalDescr: '1.3.6.1.2.1.47.1.1.1.1.2',
  entPhysicalClass: '1.3.6.1.2.1.47.1.1.1.1.5',
  entPhysicalName: '1.3.6.1.2.1.47.1.1.1.1.7',
  entPhysicalFirmwareRev: '1.3.6.1.2.1.47.1.1.1.1.9',
  entPhysicalSoftwareRev: '1.3.6.1.2.1.47.1.1.1.1.10',
  entPhysicalSerialNum: '1.3.6.1.2.1.47.1.1.1.1.11',
  entPhysicalModelName: '1.3.6.1.2.1.47.1.1.1.1.13',

  // IP-MIB (Interface IPs & ARP)
  ipAdEntAddr: '1.3.6.1.2.1.4.20.1.1',
  ipAdEntIfIndex: '1.3.6.1.2.1.4.20.1.2',
  ipNetToMediaPhysAddress: '1.3.6.1.2.1.4.22.1.2',
  ipNetToMediaNetAddress: '1.3.6.1.2.1.4.22.1.3',

  // Cisco Catalyst 1300 / Cisco Enterprise & HOST-RESOURCES Health OIDs
  rlCpuUtilDuringLastMinute: '1.3.6.1.4.1.9.6.1.101.1.8.0',
  rlPhdUnitEnvParamTempSensorValue: '1.3.6.1.4.1.9.6.1.101.53.15.1.10',
  rlEnvMonFanStatusDescr: '1.3.6.1.4.1.9.6.1.101.83.1.1.1.2',
  rlEnvMonFanState: '1.3.6.1.4.1.9.6.1.101.83.1.1.1.3',
  rlEnvMonSupplyStatusDescr: '1.3.6.1.4.1.9.6.1.101.83.1.2.1.2',
  rlEnvMonSupplyState: '1.3.6.1.4.1.9.6.1.101.83.1.2.1.3',
  cpmCPUTotal1minRev: '1.3.6.1.4.1.9.9.109.1.1.1.1.7',
  ciscoEnvMonTemperatureStatusValue: '1.3.6.1.4.1.9.9.13.1.3.1.3',
  ciscoEnvMonFanStatusDescr: '1.3.6.1.4.1.9.9.13.1.4.1.2',
  ciscoEnvMonFanState: '1.3.6.1.4.1.9.9.13.1.4.1.3',
  ciscoEnvMonSupplyStatusDescr: '1.3.6.1.4.1.9.9.13.1.5.1.2',
  ciscoEnvMonSupplyState: '1.3.6.1.4.1.9.9.13.1.5.1.3',
  ciscoMemoryPoolUsed: '1.3.6.1.4.1.9.9.48.1.1.1.5',
  ciscoMemoryPoolFree: '1.3.6.1.4.1.9.9.48.1.1.1.6',
  hrStorageType: '1.3.6.1.2.1.25.2.3.1.2',
  hrStorageDescr: '1.3.6.1.2.1.25.2.3.1.3',
  hrStorageAllocationUnits: '1.3.6.1.2.1.25.2.3.1.4',
  hrStorageSize: '1.3.6.1.2.1.25.2.3.1.5',
  hrStorageUsed: '1.3.6.1.2.1.25.2.3.1.6',
};
