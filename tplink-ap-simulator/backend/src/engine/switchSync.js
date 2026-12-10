import { detectLanIp, env } from '../config/env.js';

export class SwitchSimulatorBridge {
  constructor(state) {
    this.state = state;
    this.enabled = env.switchBridge.enabled && env.nodeEnv !== 'test';
    this.switchUrl = env.switchBridge.url;
    this.switchPort = env.switchBridge.portNumber;
    this.apiKey = env.switchBridge.apiKey;
    this.syncOk = false;
    this.lastSyncAt = null;
    this.lastError = null;
    this.remotePortName = `gi${this.switchPort}`;
    this.remoteOperStatus = null;
    this.remotePoeStatus = null;
    this.timer = null;
    this._inFlight = false;
  }

  start() {
    if (!this.enabled || this.timer) return;
    this.syncNow();
    this.timer = setInterval(() => this.syncNow(), 2000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async configure({ enabled, switchUrl, switchPort, connected }) {
    const prevPort = this.switchPort;
    if (enabled !== undefined) this.enabled = Boolean(enabled);
    if (switchUrl) this.switchUrl = switchUrl.replace(/\/$/, '');
    if (connected !== undefined) this.state.switchUplink.connected = Boolean(connected);

    if (switchPort !== undefined && Number(switchPort) !== prevPort) {
      // Mark old port neighbor inactive before switching cable to new port
      await this._pushPort(prevPort, false).catch(() => {});
      this.switchPort = Number(switchPort);
      this.remotePortName = `gi${this.switchPort}`;
    }

    if (this.enabled && !this.timer) {
      this.timer = setInterval(() => this.syncNow(), 2000);
    } else if (!this.enabled && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    if (this.enabled) {
      await this.syncNow();
    }
    return this.getStatus();
  }

  async _pushPort(portNum, forceConnected = null) {
    const isRebooting = this.state.isRebooting();
    const isCableUp =
      forceConnected !== null ? forceConnected : this.state.switchUplink.connected && !isRebooting;

    const primaryVlan = this.state.ssids.find((s) => s.enabled)?.vlanId || 1;
    const payload = {
      linkConnected: isCableUp,
      vlanId: primaryVlan,
      connectedIp: isCableUp ? this.state.ipAddress : '',
      trafficProfile: isCableUp ? 'custom' : 'idle',
      customRateBps: {
        // AP outBps -> switch inBps; AP inBps -> switch outBps
        inBps: isCableUp ? Math.round(this.state.switchUplink.outBps || 0) : 0,
        outBps: isCableUp ? Math.round(this.state.switchUplink.inBps || 0) : 0,
      },
      poe: {
        consumedWatts: isCableUp ? this.state.switchUplink.poeDrawWatts : 0,
      },
      neighbor: {
        sysName: this.state.name,
        sysDescr: `TP-Link Omada ${this.state.model} • Portal HTTP:${env.port}`,
        managementIp: this.state.ipAddress,
        chassisId: this.state.macAddress,
        portId: this.state.switchUplink.portName,
        portDesc: `Virtual AP Portal http://${this.state.ipAddress}:${env.port}`,
        active: isCableUp,
      },
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);
    try {
      const res = await fetch(`${this.switchUrl}/api/simulator/interfaces/${portNum}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-simulator-key': this.apiKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      return data.port || null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async syncNow() {
    if (!this.enabled || this._inFlight) return;
    this._inFlight = true;
    try {
      if (env.ap.autoIp) {
        const freshIp = detectLanIp();
        if (freshIp && freshIp !== this.state.ipAddress) {
          this.state.ipAddress = freshIp;
        }
      }
      const port = await this._pushPort(this.switchPort);
      this.syncOk = true;
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      if (port) {
        this.remotePortName = port.name || `gi${port.portNumber}`;
        this.remoteOperStatus = port.operStatus;
        this.remotePoeStatus = port.poe?.detectionStatus || null;
        this.state.switchUplink.switchAdminEnabled = port.adminStatus === 'up';
        this.state.switchUplink.poeSupplied = port.poe?.adminEnabled !== false;
      }
    } catch (err) {
      this.syncOk = false;
      this.lastError = err.message || 'Switch simulator unreachable';
    } finally {
      this._inFlight = false;
    }
  }

  getStatus() {
    return {
      enabled: this.enabled,
      switchUrl: this.switchUrl,
      switchPort: this.switchPort,
      remotePortName: this.remotePortName,
      remoteOperStatus: this.remoteOperStatus,
      remotePoeStatus: this.remotePoeStatus,
      syncOk: this.syncOk,
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
    };
  }
}
