import { env } from '../config/env.js';
import { TRAFFIC_PROFILES } from './switchState.js';

function randomBetween(min, max) {
  if (max <= min) return min;
  return min + Math.random() * (max - min);
}

export class TrafficEngine {
  constructor(switchState, onTick) {
    this.state = switchState;
    this.onTick = onTick;
    this.timer = null;
    this.lastTickAt = Date.now();
  }

  start() {
    if (this.timer) return;
    this.lastTickAt = Date.now();
    this.state.trafficRunning = true;
    this.timer = setInterval(() => this.tick(), env.trafficTickMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.state.trafficRunning = false;
    for (const p of this.state.ports) {
      p.currentInBps = 0;
      p.currentOutBps = 0;
    }
  }

  tick() {
    const now = Date.now();
    const elapsedSec = Math.max(0.2, (now - this.lastTickAt) / 1000);
    this.lastTickAt = now;

    if (!this.state.trafficRunning) return;

    let totalLoadMbps = 0;

    for (const port of this.state.ports) {
      if (port.operStatus !== 'up') {
        port.currentInBps = 0;
        port.currentOutBps = 0;
        continue;
      }

      let inBps = 0;
      let outBps = 0;

      if (port.trafficProfile === 'custom') {
        const jitter = 0.85 + Math.random() * 0.3;
        inBps = Math.round((port.customRateBps?.inBps || 0) * jitter);
        outBps = Math.round((port.customRateBps?.outBps || 0) * jitter);
      } else {
        const prof = TRAFFIC_PROFILES[port.trafficProfile] || TRAFFIC_PROFILES.idle;
        inBps = Math.round(randomBetween(prof.minInBps, prof.maxInBps));
        outBps = Math.round(randomBetween(prof.minOutBps, prof.maxOutBps));
      }

      // Cap simulated bps to configured link speed
      const maxLinkBps = (port.highSpeedMbps || 1000) * 1_000_000;
      inBps = Math.min(inBps, maxLinkBps);
      outBps = Math.min(outBps, maxLinkBps);

      const inBytes = BigInt(Math.round((inBps * elapsedSec) / 8));
      const outBytes = BigInt(Math.round((outBps * elapsedSec) / 8));

      port.inOctets += inBytes;
      port.outOctets += outBytes;
      port.inUcastPkts += inBytes > 0n ? BigInt(Math.max(1, Number(inBytes / 512n))) : 0n;
      port.outUcastPkts += outBytes > 0n ? BigInt(Math.max(1, Number(outBytes / 512n))) : 0n;
      port.currentInBps = inBps;
      port.currentOutBps = outBps;

      if (port.errorRatePerSec > 0) {
        const errDelta = Math.max(1, Math.round(port.errorRatePerSec * elapsedSec));
        port.inErrors += errDelta;
        port.outErrors += Math.floor(errDelta / 2);
      }
      if (port.discardRatePerSec > 0) {
        port.inDiscards += Math.max(1, Math.round(port.discardRatePerSec * elapsedSec));
      }

      totalLoadMbps += (inBps + outBps) / 1_000_000;
    }

    // Subtle realistic CPU, temperature & RAM variation based on traffic load
    this.state.cpuPercent = Math.min(92, Math.max(8, Math.round(12 + totalLoadMbps / 120)));
    this.state.temperatureC = Math.min(68, Math.max(35, Math.round(37 + totalLoadMbps / 280)));
    const activePorts = this.state.ports.filter((p) => p.operStatus === 'up').length;
    this.state.memory.usedBytes = Math.min(
      this.state.memory.totalBytes - 32 * 1024 * 1024,
      Math.round((168 + activePorts * 1.4 + totalLoadMbps / 80) * 1024 * 1024)
    );

    this.onTick?.();
  }
}
