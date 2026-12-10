import { env } from '../config/env.js';

export const DEFAULT_VLANS = [
  { vlanId: 1, name: 'DEFAULT' },
  { vlanId: 2, name: 'AP-01' },
  { vlanId: 3, name: 'AP-02' },
  { vlanId: 4, name: 'AP-03' },
  { vlanId: 5, name: 'SERVER' },
  { vlanId: 10, name: 'MANAGEMENT' },
  { vlanId: 24, name: 'PGS-SERVER' },
];

export const TRAFFIC_PROFILES = {
  idle: { minInBps: 0, maxInBps: 0, minOutBps: 0, maxOutBps: 0 },
  low: { minInBps: 40_000, maxInBps: 250_000, minOutBps: 30_000, maxOutBps: 180_000 },
  normal: { minInBps: 2_500_000, maxInBps: 24_000_000, minOutBps: 1_800_000, maxOutBps: 18_000_000 },
  heavy: { minInBps: 180_000_000, maxInBps: 750_000_000, minOutBps: 140_000_000, maxOutBps: 620_000_000 },
};

function makePortMac(portNumber) {
  const hex = portNumber.toString(16).padStart(2, '0');
  return Buffer.from([0x70, 0x69, 0x5a, 0xc1, 0x30, Number.parseInt(hex, 16)]);
}

function defaultVlanForPort(portNumber) {
  if (portNumber <= 2) return 10; // MANAGEMENT
  if (portNumber <= 4) return 5;  // SERVER
  if (portNumber <= 6) return 2;  // AP-01
  if (portNumber <= 8) return 3;  // AP-02
  if (portNumber <= 10) return 4; // AP-03
  if (portNumber <= 20) return 1; // DEFAULT
  if (portNumber <= 24) return 24; // PGS-SERVER
  return 1; // SFP uplinks native VLAN 1
}

function createInitialPorts() {
  const ports = [];
  for (let n = 1; n <= 28; n += 1) {
    const isSfp = n >= 25;
    const isConnectedByDefault = n <= 16 || n === 25 || n === 26;
    const pvid = defaultVlanForPort(n);
    const trafficProfile = !isConnectedByDefault
      ? 'idle'
      : n === 25 || n === 26
      ? 'normal'
      : n <= 10
      ? 'normal'
      : 'low';

    // PoE on copper ports 1-24; deliver simulated load on AP ports 5-8 & phones 11-12
    const poeSupported = !isSfp;
    const poeDelivering = poeSupported && isConnectedByDefault && n >= 5 && n <= 12;
    const poeConsumedWatts = poeDelivering ? (n <= 8 ? 14.5 : 6.2) : 0;
    const poeAllocatedWatts = poeDelivering ? (n <= 8 ? 25.5 : 15.4) : 0;

    ports.push({
      ifIndex: n,
      portNumber: n,
      name: `gi${n}`,
      descr: isSfp ? `GigabitEthernet${n} (SFP Uplink)` : `GigabitEthernet${n}`,
      alias: isSfp
        ? n === 25
          ? 'Uplink-DIST-SW-02'
          : n === 26
          ? 'Uplink-CORE-RTR-01'
          : `SFP-Spare-${n - 24}`
        : `Virtual Port ${n}`,
      portType: isSfp ? 'sfp' : 'ethernet',
      ifType: isSfp ? 117 : 6,
      mtu: 1500,
      macBytes: makePortMac(n),
      adminStatus: 'up',
      linkConnected: isConnectedByDefault,
      operStatus: isConnectedByDefault ? 'up' : 'down',
      speedBps: 1_000_000_000,
      highSpeedMbps: 1000,
      duplex: isConnectedByDefault ? 'full' : 'unknown',
      interfaceIp: null,
      pvid,
      taggedVlans: isSfp ? DEFAULT_VLANS.map((v) => v.vlanId).filter((v) => v !== pvid) : [],
      trafficProfile,
      customRateBps: { inBps: 5_000_000, outBps: 5_000_000 },
      errorRatePerSec: 0,
      discardRatePerSec: 0,
      inOctets: BigInt(isConnectedByDefault ? n * 1_250_000 : 0),
      outOctets: BigInt(isConnectedByDefault ? n * 980_000 : 0),
      inUcastPkts: BigInt(isConnectedByDefault ? n * 1500 : 0),
      outUcastPkts: BigInt(isConnectedByDefault ? n * 1200 : 0),
      inErrors: 0,
      outErrors: 0,
      inDiscards: 0,
      outDiscards: 0,
      currentInBps: 0,
      currentOutBps: 0,
      lastChangeTicks: 0,
      poe: {
        supported: poeSupported,
        adminEnabled: poeSupported,
        detectionStatus: !poeSupported
          ? 'disabled'
          : poeDelivering
          ? 'deliveringPower'
          : 'searching',
        powerClass: poeDelivering ? (n <= 8 ? 5 : 3) : 1, // 5=class4, 3=class2, 1=class0
        allocatedWatts: poeAllocatedWatts,
        consumedWatts: poeConsumedWatts,
        fault: false,
      },
    });
  }
  return ports;
}

function createInitialNeighbors() {
  return [
    {
      id: 'nbr-sw2',
      localPortNum: 25,
      remIndex: 1,
      chassisId: '00:1a:a1:22:33:02',
      portId: 'gi1/0/25',
      portDesc: 'Uplink from Virtual C1300',
      sysName: 'DIST-SW-02',
      sysDescr: 'Virtual Distribution Switch Peer',
      managementIp: '10.10.10.2',
      capabilities: 0x20, // bridge
      active: true,
    },
    {
      id: 'nbr-rtr1',
      localPortNum: 26,
      remIndex: 1,
      chassisId: '00:26:cb:44:55:01',
      portId: 'GigabitEthernet0/0/1',
      portDesc: 'Core Gateway Trunk',
      sysName: 'CORE-RTR-01',
      sysDescr: 'Virtual Core Router',
      managementIp: '10.10.10.1',
      capabilities: 0x08, // router
      active: true,
    },
    {
      id: 'nbr-ap1',
      localPortNum: 5,
      remIndex: 1,
      chassisId: '18:e8:29:11:22:05',
      portId: 'eth0',
      portDesc: 'PoE Access Point Floor 1',
      sysName: 'AP-FLOOR1-01',
      sysDescr: 'Virtual Wireless Access Point',
      managementIp: '192.168.2.51',
      capabilities: 0x10, // wlan_ap
      active: true,
    },
    {
      id: 'nbr-ap2',
      localPortNum: 6,
      remIndex: 1,
      chassisId: '18:e8:29:11:22:06',
      portId: 'eth0',
      portDesc: 'PoE Access Point Floor 2',
      sysName: 'AP-FLOOR2-01',
      sysDescr: 'Virtual Wireless Access Point',
      managementIp: '192.168.2.52',
      capabilities: 0x10, // wlan_ap
      active: true,
    },
  ];
}

function createInitialMacEntries() {
  return [
    { mac: '00:50:56:aa:01:01', ip: '192.168.10.20', portNumber: 1 },
    { mac: '00:50:56:aa:01:02', ip: '192.168.10.21', portNumber: 2 },
    { mac: '00:0c:29:bb:03:03', ip: '192.168.5.10', portNumber: 3 },
    { mac: '00:0c:29:bb:04:04', ip: '192.168.5.11', portNumber: 4 },
    { mac: '18:e8:29:11:22:05', ip: '192.168.2.51', portNumber: 5 },
    { mac: '18:e8:29:11:22:06', ip: '192.168.2.52', portNumber: 6 },
    { mac: '18:e8:29:11:22:07', ip: '192.168.3.53', portNumber: 7 },
    { mac: '18:e8:29:11:22:08', ip: '192.168.3.54', portNumber: 8 },
    { mac: 'f8:bc:12:33:44:09', ip: '192.168.4.30', portNumber: 9 },
    { mac: 'f8:bc:12:33:44:10', ip: '192.168.4.31', portNumber: 10 },
    { mac: '3c:fd:fe:55:66:11', ip: '192.168.1.101', portNumber: 11 },
    { mac: 'a4:bf:01:77:88:12', ip: '192.168.1.102', portNumber: 12 },
    { mac: 'b8:27:eb:99:aa:13', ip: '192.168.1.103', portNumber: 13 },
    { mac: '3c:fd:fe:55:66:14', ip: '192.168.1.104', portNumber: 14 },
    { mac: 'a4:bf:01:77:88:15', ip: '192.168.1.105', portNumber: 15 },
    { mac: 'b8:27:eb:99:aa:16', ip: '192.168.1.106', portNumber: 16 },
  ];
}

export class VirtualSwitchState {
  constructor() {
    this.startedAt = Date.now();
    this.snmpPort = env.snmpPort;
    this.snmpHost = env.snmpHost;
    this.agentRunning = false;
    this.trafficRunning = true;
    this.sysDescr =
      'Virtual Cisco Catalyst 1300 C1300-24P-4G Simulator (Simulated Device - Not Physical Hardware)';
    this.sysObjectID = '1.3.6.1.4.1.9.6.1.104.24.4';
    this.sysName = env.switchHostname;
    this.sysLocation = env.switchLocation;
    this.sysContact = env.switchContact;
    this.serialNumber = 'VSIM-C1300-24P4G';
    this.firmwareVersion = '4.1.0.82-VIRTUAL';
    this.poeTotalBudgetWatts = env.poeTotalBudgetWatts;
    this.cpuPercent = 14;
    this.temperatureC = 38;
    this.memory = {
      totalBytes: 512 * 1024 * 1024,
      usedBytes: 184 * 1024 * 1024,
    };
    this.storage = {
      name: 'flash:',
      totalBytes: 256 * 1024 * 1024,
      usedBytes: 94 * 1024 * 1024,
    };
    this.fans = [
      { index: 1, name: 'Chassis Fan 1', state: 'normal' },
      { index: 2, name: 'Chassis Fan 2', state: 'normal' },
    ];
    this.powerSupplies = [
      { index: 1, name: 'AC Power Socket (Internal PSU)', state: 'normal' },
    ];
    this.vlans = structuredClone(DEFAULT_VLANS);
    this.ports = createInitialPorts();
    this.neighbors = createInitialNeighbors();
    this.macEntries = createInitialMacEntries();
    this.activeScenario = null;
    this.onChange = null;
  }

  getUptimeTicks() {
    return Math.max(1, Math.floor((Date.now() - this.startedAt) / 10));
  }

  getPort(portId) {
    const id = Number(portId);
    const port = this.ports.find((p) => p.ifIndex === id || p.portNumber === id);
    if (!port) {
      const err = new Error(`Port ${portId} not found (valid: 1-28)`);
      err.statusCode = 404;
      throw err;
    }
    return port;
  }

  _recomputeOper(port) {
    const prevOper = port.operStatus;
    if (port.adminStatus === 'down') {
      port.operStatus = 'down';
      port.duplex = 'unknown';
      port.currentInBps = 0;
      port.currentOutBps = 0;
      if (port.poe.supported && !port.poe.fault) {
        port.poe.detectionStatus = 'disabled';
        port.poe.consumedWatts = 0;
        port.poe.allocatedWatts = 0;
      }
    } else if (port.linkConnected) {
      port.operStatus = 'up';
      if (port.duplex === 'unknown') port.duplex = 'full';
    } else {
      port.operStatus = 'down';
      port.duplex = 'unknown';
      port.currentInBps = 0;
      port.currentOutBps = 0;
      if (port.poe.supported && !port.poe.fault) {
        port.poe.detectionStatus = port.poe.adminEnabled ? 'searching' : 'disabled';
        port.poe.consumedWatts = 0;
        port.poe.allocatedWatts = 0;
      }
    }
    if (prevOper !== port.operStatus) {
      port.lastChangeTicks = this.getUptimeTicks();
    }
  }

  enablePort(id) {
    const port = this.getPort(id);
    port.adminStatus = 'up';
    if (port.poe.supported) port.poe.adminEnabled = true;
    this._recomputeOper(port);
    this.onChange?.();
    return port;
  }

  disablePort(id) {
    const port = this.getPort(id);
    port.adminStatus = 'down';
    this._recomputeOper(port);
    this.onChange?.();
    return port;
  }

  connectPort(id) {
    const port = this.getPort(id);
    port.adminStatus = 'up';
    port.linkConnected = true;
    this._recomputeOper(port);
    this.onChange?.();
    return port;
  }

  disconnectPort(id) {
    const port = this.getPort(id);
    port.linkConnected = false;
    this._recomputeOper(port);
    this.onChange?.();
    return port;
  }

  setPortSpeed(id, speedMbps) {
    const port = this.getPort(id);
    const valid = [10, 100, 1000, 10000];
    if (!valid.includes(speedMbps)) {
      const err = new Error('Speed must be 10, 100, 1000, or 10000 Mbps');
      err.statusCode = 400;
      throw err;
    }
    port.highSpeedMbps = speedMbps;
    port.speedBps = speedMbps >= 10000 ? 4294967295 : speedMbps * 1_000_000;
    this.onChange?.();
    return port;
  }

  setPortDuplex(id, duplex) {
    const port = this.getPort(id);
    port.duplex = duplex;
    this.onChange?.();
    return port;
  }

  setPortVlan(id, vlanId) {
    const port = this.getPort(id);
    if (!this.vlans.some((v) => v.vlanId === vlanId)) {
      const err = new Error(`VLAN ${vlanId} does not exist`);
      err.statusCode = 400;
      throw err;
    }
    port.pvid = vlanId;
    this.onChange?.();
    return port;
  }

  setPortIps(id, { interfaceIp, connectedIp }) {
    const port = this.getPort(id);
    if (interfaceIp !== undefined) {
      port.interfaceIp = interfaceIp ? String(interfaceIp).trim() : null;
    }
    if (connectedIp !== undefined) {
      const cleanIp = connectedIp ? String(connectedIp).trim() : null;
      const neighbor = this.neighbors.find((n) => n.localPortNum === port.portNumber && n.active);
      if (neighbor) {
        neighbor.managementIp = cleanIp;
      }
      const existingMac = this.macEntries.find((m) => m.portNumber === port.portNumber);
      if (existingMac) {
        existingMac.ip = cleanIp;
      } else if (cleanIp) {
        const hex = port.portNumber.toString(16).padStart(2, '0');
        this.macEntries.push({
          mac: `02:00:5e:00:01:${hex}`,
          ip: cleanIp,
          portNumber: port.portNumber,
        });
      }
    }
    this.onChange?.();
    return port;
  }

  setPortNeighbor(id, { sysName, sysDescr, managementIp, chassisId, portId, portDesc, active } = {}) {
    const port = this.getPort(id);
    const idx = this.neighbors.findIndex((n) => n.localPortNum === port.portNumber);
    if (idx !== -1) {
      const n = this.neighbors[idx];
      if (sysName !== undefined) n.sysName = sysName;
      if (sysDescr !== undefined) n.sysDescr = sysDescr;
      if (managementIp !== undefined) n.managementIp = managementIp;
      if (chassisId !== undefined) n.chassisId = chassisId;
      if (portId !== undefined) n.portId = portId;
      if (portDesc !== undefined) n.portDesc = portDesc;
      if (active !== undefined) n.active = Boolean(active);
    } else if (sysName) {
      this.neighbors.push({
        id: `nbr-port-${port.portNumber}`,
        localPortNum: port.portNumber,
        remIndex: 1,
        chassisId: chassisId || `02:00:5e:00:02:${port.portNumber.toString(16).padStart(2, '0')}`,
        portId: portId || 'eth0',
        portDesc: portDesc || 'Connected Device',
        sysName,
        sysDescr: sysDescr || 'Connected Network Device',
        managementIp: managementIp || null,
        capabilities: 0x10,
        active: active !== false,
      });
    }

    if (chassisId || managementIp) {
      const existingMac = this.macEntries.find((m) => m.portNumber === port.portNumber);
      if (existingMac) {
        if (chassisId) existingMac.mac = chassisId;
        if (managementIp !== undefined) existingMac.ip = managementIp;
      } else {
        this.macEntries.push({
          mac: chassisId || `02:00:5e:00:01:${port.portNumber.toString(16).padStart(2, '0')}`,
          ip: managementIp || null,
          portNumber: port.portNumber,
        });
      }
    }

    this.onChange?.();
    return port;
  }

  setPortTraffic(id, profile, customRateBps) {
    const port = this.getPort(id);
    port.trafficProfile = profile;
    if (customRateBps) {
      port.customRateBps = {
        inBps: Number(customRateBps.inBps ?? port.customRateBps.inBps),
        outBps: Number(customRateBps.outBps ?? port.customRateBps.outBps),
      };
    }
    this.onChange?.();
    return port;
  }

  injectErrors(id, { inErrors = 0, outErrors = 0, errorRatePerSec } = {}) {
    const port = this.getPort(id);
    port.inErrors += Number(inErrors) || 0;
    port.outErrors += Number(outErrors) || 0;
    if (errorRatePerSec !== undefined) {
      port.errorRatePerSec = Math.max(0, Number(errorRatePerSec));
    }
    this.onChange?.();
    return port;
  }

  setPortPoe(id, { adminEnabled, consumedWatts, allocatedWatts, fault }) {
    const port = this.getPort(id);
    if (!port.poe.supported) {
      const err = new Error(`Port ${id} (SFP) does not support PoE`);
      err.statusCode = 400;
      throw err;
    }
    if (adminEnabled !== undefined) port.poe.adminEnabled = Boolean(adminEnabled);
    if (fault !== undefined) port.poe.fault = Boolean(fault);
    if (consumedWatts !== undefined) port.poe.consumedWatts = Number(consumedWatts);
    if (allocatedWatts !== undefined) port.poe.allocatedWatts = Number(allocatedWatts);

    if (port.poe.fault) {
      port.poe.detectionStatus = 'fault';
      port.poe.consumedWatts = 0;
    } else if (!port.poe.adminEnabled || port.adminStatus === 'down') {
      port.poe.detectionStatus = 'disabled';
      port.poe.consumedWatts = 0;
    } else if (port.operStatus === 'up' && (port.poe.consumedWatts > 0 || port.poe.allocatedWatts > 0)) {
      port.poe.detectionStatus = 'deliveringPower';
    } else {
      port.poe.detectionStatus = 'searching';
    }
    this.onChange?.();
    return port;
  }

  resetPortCounters(id) {
    const port = this.getPort(id);
    port.inOctets = 0n;
    port.outOctets = 0n;
    port.inUcastPkts = 0n;
    port.outUcastPkts = 0n;
    port.inErrors = 0;
    port.outErrors = 0;
    port.inDiscards = 0;
    port.outDiscards = 0;
    port.errorRatePerSec = 0;
    port.currentInBps = 0;
    port.currentOutBps = 0;
    this.onChange?.();
    return port;
  }

  resetAllCounters() {
    for (const p of this.ports) {
      p.inOctets = 0n;
      p.outOctets = 0n;
      p.inUcastPkts = 0n;
      p.outUcastPkts = 0n;
      p.inErrors = 0;
      p.outErrors = 0;
      p.inDiscards = 0;
      p.outDiscards = 0;
      p.errorRatePerSec = 0;
      p.currentInBps = 0;
      p.currentOutBps = 0;
    }
    this.onChange?.();
  }

  enableAllPorts() {
    for (const p of this.ports) {
      p.adminStatus = 'up';
      p.linkConnected = true;
      this._recomputeOper(p);
    }
    this.onChange?.();
  }

  disableAllPorts() {
    for (const p of this.ports) {
      p.adminStatus = 'down';
      this._recomputeOper(p);
    }
    this.onChange?.();
  }

  getPoeSummary() {
    let allocated = 0;
    let consumed = 0;
    let faults = 0;
    let delivering = 0;
    for (const p of this.ports) {
      if (!p.poe.supported) continue;
      allocated += p.poe.allocatedWatts || 0;
      consumed += p.poe.consumedWatts || 0;
      if (p.poe.fault || p.poe.detectionStatus === 'fault') faults += 1;
      if (p.poe.detectionStatus === 'deliveringPower') delivering += 1;
    }
    return {
      budgetWatts: this.poeTotalBudgetWatts,
      allocatedWatts: Number(allocated.toFixed(2)),
      consumedWatts: Number(consumed.toFixed(2)),
      availableWatts: Number(Math.max(0, this.poeTotalBudgetWatts - consumed).toFixed(2)),
      deliveringPorts: delivering,
      faultCount: faults,
    };
  }

  getPortConnectedIp(portNumber) {
    const neighbor = this.neighbors.find(
      (n) => n.localPortNum === portNumber && n.active && n.managementIp
    );
    if (neighbor) return neighbor.managementIp;
    const mac = this.macEntries.find((m) => m.portNumber === portNumber && m.ip);
    return mac ? mac.ip : null;
  }

  serializePort(p) {
    return {
      ifIndex: p.ifIndex,
      portNumber: p.portNumber,
      name: p.name,
      descr: p.descr,
      alias: p.alias,
      portType: p.portType,
      adminStatus: p.adminStatus,
      linkConnected: p.linkConnected,
      operStatus: p.operStatus,
      speedBps: p.speedBps,
      highSpeedMbps: p.highSpeedMbps,
      duplex: p.duplex,
      interfaceIp: p.interfaceIp || null,
      connectedIp: p.operStatus === 'up' ? this.getPortConnectedIp(p.portNumber) : null,
      vlanId: p.pvid,
      taggedVlans: p.taggedVlans,
      trafficProfile: p.trafficProfile,
      customRateBps: p.customRateBps,
      errorRatePerSec: p.errorRatePerSec,
      inOctets: p.inOctets.toString(),
      outOctets: p.outOctets.toString(),
      inUcastPkts: p.inUcastPkts.toString(),
      outUcastPkts: p.outUcastPkts.toString(),
      inErrors: p.inErrors,
      outErrors: p.outErrors,
      inDiscards: p.inDiscards,
      outDiscards: p.outDiscards,
      currentInBps: p.currentInBps,
      currentOutBps: p.currentOutBps,
      poe: p.poe,
    };
  }

  getStatusSnapshot() {
    const upPorts = this.ports.filter((p) => p.operStatus === 'up').length;
    const disconnectedPorts = this.ports.filter(
      (p) => p.adminStatus === 'up' && p.operStatus === 'down'
    ).length;
    const disabledPorts = this.ports.filter((p) => p.adminStatus === 'down').length;
    const totalInBps = this.ports.reduce((acc, p) => acc + p.currentInBps, 0);
    const totalOutBps = this.ports.reduce((acc, p) => acc + p.currentOutBps, 0);

    return {
      virtualDeviceNotice: 'Virtual Cisco Catalyst 1300 C1300-24P-4G Simulator (Not Physical Hardware)',
      hostname: this.sysName,
      model: 'C1300-24P-4G',
      firmwareVersion: this.firmwareVersion,
      serialNumber: this.serialNumber,
      uptimeTicks: this.getUptimeTicks(),
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      agentRunning: this.agentRunning,
      trafficRunning: this.trafficRunning,
      snmpPort: this.snmpPort,
      snmpHost: this.snmpHost,
      activeScenario: this.activeScenario,
      cpuPercent: this.cpuPercent,
      temperatureC: this.temperatureC,
      memory: this.memory,
      storage: this.storage,
      fans: this.fans,
      powerSupplies: this.powerSupplies,
      portCounts: {
        total: this.ports.length,
        up: upPorts,
        disconnected: disconnectedPorts,
        disabled: disabledPorts,
      },
      traffic: {
        totalInBps,
        totalOutBps,
      },
      poe: this.getPoeSummary(),
      neighborsCount: this.neighbors.filter((n) => n.active).length,
    };
  }
}
