import { env } from '../config/env.js';

export class VirtualAccessPointState {
  constructor() {
    this.startedAt = Date.now();
    this.rebootingUntil = 0;
    this.isSimulated = true;
    this.vendor = 'TP-Link Omada (Virtual Simulator)';
    this.name = env.ap.name;
    this.model = env.ap.model;
    this.macAddress = env.ap.mac;
    this.ipAddress = env.ap.ip;
    this.subnetMask = '255.255.255.0';
    this.gateway = '192.168.2.1';
    this.firmware = env.ap.firmware;
    this.location = 'Floor 1 Ceiling Zone A';
    this.switchUplink = {
      connected: true,
      switchAdminEnabled: true,
      poeSupplied: true,
      portName: 'eth0',
      speedMbps: 2500,
      duplex: 'full',
      poeStandard: '802.3at PoE+',
      poeDrawWatts: 14.5,
      inOctets: BigInt(48_200_000),
      outOctets: BigInt(92_450_000),
      inBps: 0,
      outBps: 0,
    };

    this.cpuPercent = 18;
    this.memoryPercent = 41;
    this.memoryTotalMb = 512;
    this.memoryUsedMb = 210;
    this.temperatureC = 44;

    this.radios = {
      '2.4g': {
        band: '2.4GHz',
        enabled: true,
        mode: '802.11ax/n/g/b',
        channel: 6,
        width: '20 MHz',
        txPowerDbm: 20,
        utilizationPct: 24,
        noiseDbm: -94,
        txBps: 0,
        rxBps: 0,
        txBytes: BigInt(18_400_000),
        rxBytes: BigInt(11_900_000),
      },
      '5g': {
        band: '5GHz',
        enabled: true,
        mode: '802.11ax/ac/n',
        channel: 36,
        width: '80 MHz',
        txPowerDbm: 23,
        utilizationPct: 19,
        noiseDbm: -96,
        txBps: 0,
        rxBps: 0,
        txBytes: BigInt(74_050_000),
        rxBytes: BigInt(36_300_000),
      },
    };

    this.ssids = [
      {
        id: 'ssid-1',
        name: 'Corporate-WiFi',
        band: '2.4GHz + 5GHz',
        security: 'WPA2/WPA3-Enterprise',
        vlanId: 10,
        enabled: true,
        hidden: false,
        rateLimitMbps: 0,
      },
      {
        id: 'ssid-2',
        name: 'Staff-Floor1',
        band: '5GHz',
        security: 'WPA2-PSK',
        vlanId: 2,
        enabled: true,
        hidden: false,
        rateLimitMbps: 200,
      },
      {
        id: 'ssid-3',
        name: 'Guest-Portal',
        band: '2.4GHz + 5GHz',
        security: 'Open (Captive Portal)',
        vlanId: 20,
        enabled: true,
        hidden: false,
        rateLimitMbps: 25,
      },
    ];

    this.clients = this._defaultClients();
    this.logs = [];
    this.addLog('INFO', `Virtual ${this.model} initialized (${this.ipAddress})`);
  }

  _defaultClients() {
    return [
      {
        id: 'sta-1',
        hostname: 'Eng-MacBook-Pro',
        macAddress: 'a4:83:e7:21:9a:01',
        ipAddress: '192.168.10.42',
        ssid: 'Corporate-WiFi',
        radioKey: '5g',
        band: '5GHz',
        rssiDbm: -52,
        txRateMbps: 1201,
        rxRateMbps: 1080,
        txBytes: 24_500_000,
        rxBytes: 8_900_000,
        uptimeSec: 3420,
      },
      {
        id: 'sta-2',
        hostname: 'Ops-iPhone-15',
        macAddress: '7c:ab:33:90:12:44',
        ipAddress: '192.168.2.88',
        ssid: 'Staff-Floor1',
        radioKey: '5g',
        band: '5GHz',
        rssiDbm: -61,
        txRateMbps: 866,
        rxRateMbps: 780,
        txBytes: 11_200_000,
        rxBytes: 3_400_000,
        uptimeSec: 1850,
      },
      {
        id: 'sta-3',
        hostname: 'Warehouse-Scanner-04',
        macAddress: '00:1b:63:44:71:09',
        ipAddress: '192.168.2.91',
        ssid: 'Corporate-WiFi',
        radioKey: '2.4g',
        band: '2.4GHz',
        rssiDbm: -67,
        txRateMbps: 144,
        rxRateMbps: 130,
        txBytes: 3_120_000,
        rxBytes: 1_940_000,
        uptimeSec: 9420,
      },
      {
        id: 'sta-4',
        hostname: 'Visitor-Pixel-8',
        macAddress: '3c:5a:b4:12:88:cd',
        ipAddress: '192.168.20.17',
        ssid: 'Guest-Portal',
        radioKey: '2.4g',
        band: '2.4GHz',
        rssiDbm: -71,
        txRateMbps: 115,
        rxRateMbps: 96,
        txBytes: 6_450_000,
        rxBytes: 1_120_000,
        uptimeSec: 610,
      },
    ];
  }

  addLog(level, message) {
    this.logs.unshift({
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      message,
    });
    if (this.logs.length > 80) this.logs.length = 80;
  }

  getUptimeSec() {
    if (this.isRebooting()) return 0;
    return Math.floor((Date.now() - this.startedAt) / 1000);
  }

  isRebooting() {
    return this.rebootingUntil > Date.now();
  }

  tick() {
    if (this.isRebooting()) {
      this.switchUplink.inBps = 0;
      this.switchUplink.outBps = 0;
      this.radios['2.4g'].txBps = 0;
      this.radios['2.4g'].rxBps = 0;
      this.radios['5g'].txBps = 0;
      this.radios['5g'].rxBps = 0;
      return;
    }

    const enabledSsidNames = new Set(this.ssids.filter((s) => s.enabled).map((s) => s.name));
    let total24Tx = 0;
    let total24Rx = 0;
    let total5Tx = 0;
    let total5Rx = 0;

    for (const c of this.clients) {
      const radio = this.radios[c.radioKey];
      if (!radio?.enabled || !enabledSsidNames.has(c.ssid)) continue;

      c.uptimeSec += 1;
      const jitterTx =
        c.radioKey === '5g'
          ? 120_000 + Math.floor(Math.random() * 1_650_000)
          : 25_000 + Math.floor(Math.random() * 340_000);
      const jitterRx = Math.floor(jitterTx * (0.28 + Math.random() * 0.35));

      c.txBytes += jitterTx;
      c.rxBytes += jitterRx;
      c.rssiDbm = Math.max(-88, Math.min(-38, c.rssiDbm + Math.floor(Math.random() * 3) - 1));

      if (c.radioKey === '5g') {
        total5Tx += jitterTx * 8;
        total5Rx += jitterRx * 8;
      } else {
        total24Tx += jitterTx * 8;
        total24Rx += jitterRx * 8;
      }
    }

    const r24 = this.radios['2.4g'];
    const r5 = this.radios['5g'];

    r24.txBps = r24.enabled ? total24Tx : 0;
    r24.rxBps = r24.enabled ? total24Rx : 0;
    r24.txBytes += BigInt(Math.floor(r24.txBps / 8));
    r24.rxBytes += BigInt(Math.floor(r24.rxBps / 8));
    r24.utilizationPct = r24.enabled
      ? Math.min(95, 8 + Math.round((r24.txBps + r24.rxBps) / 400_000))
      : 0;

    r5.txBps = r5.enabled ? total5Tx : 0;
    r5.rxBps = r5.enabled ? total5Rx : 0;
    r5.txBytes += BigInt(Math.floor(r5.txBps / 8));
    r5.rxBytes += BigInt(Math.floor(r5.rxBps / 8));
    r5.utilizationPct = r5.enabled
      ? Math.min(95, 6 + Math.round((r5.txBps + r5.rxBps) / 1_200_000))
      : 0;

    this.switchUplink.outBps = r24.rxBps + r5.rxBps;
    this.switchUplink.inBps = r24.txBps + r5.txBps;
    this.switchUplink.inOctets += BigInt(Math.floor(this.switchUplink.inBps / 8));
    this.switchUplink.outOctets += BigInt(Math.floor(this.switchUplink.outBps / 8));

    const activeRadios = (r24.enabled ? 1 : 0) + (r5.enabled ? 1 : 0);
    const activeClients = this.clients.length;
    this.switchUplink.poeDrawWatts = Number(
      (5.2 + activeRadios * 3.8 + activeClients * 0.45).toFixed(1)
    );
    this.cpuPercent = Math.min(
      95,
      10 + activeClients * 2 + Math.round((this.switchUplink.inBps + this.switchUplink.outBps) / 2_000_000)
    );
    this.memoryUsedMb = Math.min(480, 192 + activeClients * 3 + this.ssids.length * 4);
    this.memoryPercent = Number(((this.memoryUsedMb / this.memoryTotalMb) * 100).toFixed(1));
  }

  getSnapshot() {
    return {
      isSimulated: this.isSimulated,
      vendor: this.vendor,
      name: this.name,
      model: this.model,
      macAddress: this.macAddress,
      ipAddress: this.ipAddress,
      subnetMask: this.subnetMask,
      gateway: this.gateway,
      firmware: this.firmware,
      location: this.location,
      rebooting: this.isRebooting(),
      uptimeSec: this.getUptimeSec(),
      cpuPercent: this.cpuPercent,
      memoryPercent: this.memoryPercent,
      memoryUsedMb: this.memoryUsedMb,
      memoryTotalMb: this.memoryTotalMb,
      temperatureC: this.temperatureC,
      uplink: {
        ...this.switchUplink,
        inOctets: this.switchUplink.inOctets.toString(),
        outOctets: this.switchUplink.outOctets.toString(),
      },
      radios: {
        '2.4g': {
          ...this.radios['2.4g'],
          txBytes: this.radios['2.4g'].txBytes.toString(),
          rxBytes: this.radios['2.4g'].rxBytes.toString(),
        },
        '5g': {
          ...this.radios['5g'],
          txBytes: this.radios['5g'].txBytes.toString(),
          rxBytes: this.radios['5g'].rxBytes.toString(),
        },
      },
      ssids: this.ssids,
      clients: this.clients,
      logs: this.logs.slice(0, 30),
    };
  }
}
