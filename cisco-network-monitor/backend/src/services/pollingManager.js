import { Switch } from '../models/Switch.js';
import { SwitchInterface } from '../models/SwitchInterface.js';
import { InterfaceTrafficHistory } from '../models/InterfaceTrafficHistory.js';
import { SwitchHealthHistory } from '../models/SwitchHealthHistory.js';
import { VLAN } from '../models/VLAN.js';
import { NetworkDevice } from '../models/NetworkDevice.js';
import { NetworkNeighbor } from '../models/NetworkNeighbor.js';
import { SNMPConfiguration } from '../models/SNMPConfiguration.js';
import { enrichPortsWithDiscovery } from '../utils/portEnricher.js';
import { SnmpClient } from '../snmp/snmpClient.js';
import { pollSystemHealth, pollSystemInfo } from '../snmp/systemMonitor.js';
import { computeLedState, pollInterfaces } from '../snmp/interfaceMonitor.js';
import { calculateTrafficRates, pollTrafficCounters } from '../snmp/trafficMonitor.js';
import { pollVlans } from '../snmp/vlanMonitor.js';
import { pollPoe } from '../snmp/poeMonitor.js';
import { pollMacAndArpTables } from '../snmp/macAddressMonitor.js';
import { pollLldpNeighbors } from '../snmp/lldpMonitor.js';
import { reconcileDiscoveredDevices } from '../discovery/deviceDiscoveryService.js';
import { createAlert } from './alertService.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const HIGH_TRAFFIC_UTIL_THRESHOLD = 0.85;

class PollingManager {
  constructor() {
    this.io = null;
    this.workers = new Map(); // switchId -> { timers: [], locks: Set, lastTrafficPersist: Map }
  }

  init(io) {
    this.io = io;
  }

  async startAll() {
    const switches = await Switch.find({ pollingEnabled: true }).lean();
    for (const sw of switches) {
      await this.startSwitch(sw._id.toString());
    }
    logger.info(`Polling manager initialized for ${switches.length} switch(es)`);
  }

  stopAll() {
    for (const switchId of Array.from(this.workers.keys())) {
      this.stopSwitch(switchId);
    }
  }

  stopSwitch(switchId) {
    const id = String(switchId);
    const worker = this.workers.get(id);
    if (!worker) return;
    for (const timer of worker.timers) {
      clearInterval(timer);
    }
    this.workers.delete(id);
    logger.info('Stopped polling worker', { switchId: id });
  }

  async startSwitch(switchId) {
    const id = String(switchId);
    this.stopSwitch(id);

    const sw = await Switch.findById(id).lean();
    if (!sw || !sw.pollingEnabled) return;

    const state = {
      timers: [],
      locks: new Set(),
      lastTrafficPersist: new Map(),
      lastPvidMap: new Map(),
    };
    this.workers.set(id, state);

    const intervals = sw.pollingIntervals || env.pollIntervals;

    // Run initial discovery & cycles asynchronously without blocking startup
    this.runGuarded(id, 'fast', () => this.pollFastCycle(id));
    this.runGuarded(id, 'healthPoe', () => this.pollHealthAndPoeCycle(id));
    this.runGuarded(id, 'vlanLldp', () => this.pollVlanAndLldpCycle(id));
    this.runGuarded(id, 'mac', () => this.pollMacCycle(id));

    state.timers.push(
      setInterval(
        () => this.runGuarded(id, 'fast', () => this.pollFastCycle(id)),
        Math.max(2000, intervals.portStatusMs || env.pollIntervals.portStatusMs)
      )
    );
    state.timers.push(
      setInterval(
        () => this.runGuarded(id, 'healthPoe', () => this.pollHealthAndPoeCycle(id)),
        Math.max(5000, intervals.healthMs || env.pollIntervals.healthMs)
      )
    );
    state.timers.push(
      setInterval(
        () => this.runGuarded(id, 'mac', () => this.pollMacCycle(id)),
        Math.max(5000, intervals.macMs || env.pollIntervals.macMs)
      )
    );
    state.timers.push(
      setInterval(
        () => this.runGuarded(id, 'vlanLldp', () => this.pollVlanAndLldpCycle(id)),
        Math.max(10000, intervals.vlanMs || env.pollIntervals.vlanMs)
      )
    );

    logger.info('Started polling worker', { switchId: id, name: sw.name, ip: sw.managementIp });
  }

  async runGuarded(switchId, jobName, fn) {
    const worker = this.workers.get(switchId);
    if (!worker || worker.locks.has(jobName)) return;
    worker.locks.add(jobName);
    try {
      await fn();
    } catch (err) {
      logger.error(`Polling job ${jobName} failed`, { switchId, error: err.message });
    } finally {
      worker.locks.delete(jobName);
    }
  }

  async getClientForSwitch(switchId) {
    const sw = await Switch.findById(switchId);
    if (!sw) return { sw: null, client: null };
    const snmpConfig = await SNMPConfiguration.findById(sw.snmpConfigId).lean();
    if (!snmpConfig) {
      throw new Error('Missing SNMP configuration for switch');
    }
    const client = new SnmpClient(sw.managementIp, snmpConfig, { encrypted: true });
    return { sw, client };
  }

  async markSwitchFailure(sw, errorMessage) {
    const wasOnline = sw.status === 'online';
    sw.consecutiveFailures = (sw.consecutiveFailures || 0) + 1;
    sw.lastPolledAt = new Date();
    sw.lastError = errorMessage;
    if (sw.consecutiveFailures >= 2 || sw.status === 'unknown') {
      sw.status = 'offline';
    }
    await sw.save();

    if (wasOnline && sw.status === 'offline') {
      await createAlert(this.io, {
        switchId: sw._id,
        switchName: sw.name,
        type: 'SWITCH_UNREACHABLE',
        severity: 'critical',
        title: `Switch ${sw.name} unreachable`,
        message: `SNMP polling failed for ${sw.managementIp}: ${errorMessage}`,
      });
    }

    this.emitSwitchUpdate(sw);
  }

  async markSwitchSuccess(sw) {
    const wasOffline = sw.status === 'offline';
    sw.status = 'online';
    sw.consecutiveFailures = 0;
    sw.lastError = null;
    sw.lastPolledAt = new Date();
    sw.lastSuccessAt = new Date();
    await sw.save();

    if (wasOffline) {
      await createAlert(this.io, {
        switchId: sw._id,
        switchName: sw.name,
        type: 'SWITCH_RECOVERED',
        severity: 'info',
        title: `Switch ${sw.name} recovered`,
        message: `SNMP connectivity restored for ${sw.managementIp}`,
      });
    }
  }

  emitSwitchUpdate(sw) {
    if (!this.io) return;
    const payload = sw.toJSON ? sw.toJSON() : sw;
    this.io.emit('switch:update', payload);
  }

  async pollNow(switchId) {
    await this.pollHealthAndPoeCycle(switchId);
    await this.pollFastCycle(switchId);
    await this.pollVlanAndLldpCycle(switchId);
    await this.pollMacCycle(switchId);
  }

  async pollFastCycle(switchId) {
    const { sw, client } = await this.getClientForSwitch(switchId);
    if (!sw || !client) return;

    try {
      const [{ interfaces, hasIfXTable }, traffic] = await Promise.all([
        pollInterfaces(client),
        pollTrafficCounters(client, sw.capabilities?.hasIfXTable !== false),
      ]);

      const existingIfaces = await SwitchInterface.find({ switchId: sw._id }).lean();
      const prevByIfIndex = new Map(existingIfaces.map((i) => [i.ifIndex, i]));
      const worker = this.workers.get(String(switchId));
      const now = traffic.timestamp;

      const summary = { total: 0, up: 0, down: 0, disabled: 0, warning: 0 };
      const bulkOps = [];
      const historyDocs = [];
      const emittedPorts = [];

      for (const iface of interfaces) {
        const prev = prevByIfIndex.get(iface.ifIndex);
        const counterSample = traffic.countersByIfIndex.get(iface.ifIndex);

        const rates = counterSample
          ? calculateTrafficRates(prev, counterSample)
          : {
              inOctetsDelta: 0,
              outOctetsDelta: 0,
              inErrorsDelta: 0,
              outErrorsDelta: 0,
              inBps: 0,
              outBps: 0,
              hasTrafficActivity: false,
            };

        const hasErrorWarning = rates.inErrorsDelta > 0 || rates.outErrorsDelta > 0;
        const hasPoeFault =
          prev?.poe?.detectionStatus === 'fault' || prev?.poe?.detectionStatus === 'otherFault';
        const ledState = computeLedState({
          adminStatus: iface.adminStatus,
          operStatus: iface.operStatus,
          hasErrorWarning,
          hasPoeFault,
        });

        const vlanId = worker?.lastPvidMap.get(iface.ifIndex) ?? prev?.vlanId ?? null;

        if (iface.isPhysical) {
          summary.total += 1;
          if (ledState === 'green') summary.up += 1;
          else if (ledState === 'red') summary.down += 1;
          else if (ledState === 'amber') summary.warning += 1;
          else summary.disabled += 1;
        }

        // Port state transition alerts (only for physical ports with prior state)
        if (iface.isPhysical && prev && prev.operStatus !== iface.operStatus) {
          if (iface.operStatus === 'down' && iface.adminStatus === 'up') {
            await createAlert(this.io, {
              switchId: sw._id,
              switchName: sw.name,
              ifIndex: iface.ifIndex,
              interfaceName: iface.name,
              type: 'PORT_DOWN',
              severity: 'warning',
              title: `Port ${iface.name} went down`,
              message: `Physical interface ${iface.name} on ${sw.name} changed state from ${prev.operStatus} to down`,
            });
          } else if (iface.operStatus === 'up' && prev.operStatus === 'down') {
            await createAlert(this.io, {
              switchId: sw._id,
              switchName: sw.name,
              ifIndex: iface.ifIndex,
              interfaceName: iface.name,
              type: 'PORT_UP',
              severity: 'info',
              title: `Port ${iface.name} came online`,
              message: `Physical interface ${iface.name} on ${sw.name} is now operationally up`,
            });
          }
        }

        if (iface.isPhysical && (rates.inErrorsDelta > 0 || rates.outErrorsDelta > 0)) {
          await createAlert(this.io, {
            switchId: sw._id,
            switchName: sw.name,
            ifIndex: iface.ifIndex,
            interfaceName: iface.name,
            type: 'PORT_ERRORS',
            severity: 'warning',
            title: `Interface errors on ${iface.name}`,
            message: `Detected +${rates.inErrorsDelta} inbound / +${rates.outErrorsDelta} outbound errors on ${sw.name} ${iface.name}`,
            metadata: { inErrorsDelta: rates.inErrorsDelta, outErrorsDelta: rates.outErrorsDelta },
          });
        }

        if (iface.isPhysical && iface.speedBps > 0) {
          const maxBps = Math.max(rates.inBps, rates.outBps);
          if (maxBps / iface.speedBps >= HIGH_TRAFFIC_UTIL_THRESHOLD) {
            await createAlert(this.io, {
              switchId: sw._id,
              switchName: sw.name,
              ifIndex: iface.ifIndex,
              interfaceName: iface.name,
              type: 'HIGH_TRAFFIC',
              severity: 'warning',
              title: `High bandwidth utilization on ${iface.name}`,
              message: `Traffic reached ${Math.round((maxBps / iface.speedBps) * 100)}% of link capacity on ${sw.name}`,
              metadata: { inBps: rates.inBps, outBps: rates.outBps, speedBps: iface.speedBps },
            });
          }
        }

        const updatedFields = {
          ...iface,
          ledState,
          vlanId,
          inOctets: counterSample?.inOctets ?? prev?.inOctets ?? null,
          outOctets: counterSample?.outOctets ?? prev?.outOctets ?? null,
          inErrors: counterSample?.inErrors ?? iface.inErrors,
          outErrors: counterSample?.outErrors ?? iface.outErrors,
          inBps: rates.inBps,
          outBps: rates.outBps,
          inOctetsDelta: rates.inOctetsDelta,
          outOctetsDelta: rates.outOctetsDelta,
          hasTrafficActivity: rates.hasTrafficActivity,
          is64BitCounter: counterSample?.is64BitCounter ?? prev?.is64BitCounter ?? false,
          lastCounterTimestamp: counterSample ? now : prev?.lastCounterTimestamp ?? null,
          lastUpdatedAt: now,
        };

        bulkOps.push({
          updateOne: {
            filter: { switchId: sw._id, ifIndex: iface.ifIndex },
            update: { $set: updatedFields },
            upsert: true,
          },
        });

        emittedPorts.push({
          ...updatedFields,
          switchId: sw._id,
          poe: prev?.poe || { supported: false, detectionStatus: 'unsupported' },
        });

        // Persist traffic history at most every TRAFFIC_PERSIST_MIN_INTERVAL_MS per interface
        if (iface.isPhysical && counterSample && prev?.lastCounterTimestamp) {
          const lastSaved = worker?.lastTrafficPersist.get(iface.ifIndex) || 0;
          if (now.getTime() - lastSaved >= env.retention.trafficPersistMinIntervalMs) {
            worker?.lastTrafficPersist.set(iface.ifIndex, now.getTime());
            const util =
              iface.speedBps > 0
                ? Number(((Math.max(rates.inBps, rates.outBps) / iface.speedBps) * 100).toFixed(2))
                : 0;
            historyDocs.push({
              switchId: sw._id,
              ifIndex: iface.ifIndex,
              interfaceName: iface.name,
              timestamp: now,
              inBps: rates.inBps,
              outBps: rates.outBps,
              inOctetsDelta: rates.inOctetsDelta,
              outOctetsDelta: rates.outOctetsDelta,
              inErrorsDelta: rates.inErrorsDelta,
              outErrorsDelta: rates.outErrorsDelta,
              utilizationPct: util,
            });
          }
        }
      }

      if (bulkOps.length > 0) {
        await SwitchInterface.bulkWrite(bulkOps, { ordered: false });
      }
      if (historyDocs.length > 0) {
        await InterfaceTrafficHistory.insertMany(historyDocs, { ordered: false });
      }

      sw.portSummary = summary;
      if (sw.capabilities && sw.capabilities.hasIfXTable === null) {
        sw.capabilities.hasIfXTable = hasIfXTable;
      }
      await this.markSwitchSuccess(sw);
      this.emitSwitchUpdate(sw);

      if (this.io) {
        const [devices, neighbors] = await Promise.all([
          NetworkDevice.find({ switchId: sw._id }).lean(),
          NetworkNeighbor.find({ switchId: sw._id, status: 'up' }).lean(),
        ]);
        this.io.emit('switch:ports', {
          switchId: sw._id.toString(),
          timestamp: now.toISOString(),
          portSummary: summary,
          interfaces: enrichPortsWithDiscovery(emittedPorts, devices, neighbors),
        });
      }
    } catch (err) {
      await this.markSwitchFailure(sw, err.message);
    }
  }

  async pollHealthAndPoeCycle(switchId) {
    const { sw, client } = await this.getClientForSwitch(switchId);
    if (!sw || !client) return;

    try {
      if (!sw.capabilities?.discoveredAt) {
        sw.capabilities = await client.discoverCapabilities();
      }

      const [systemInfo, healthMetrics] = await Promise.all([
        pollSystemInfo(client),
        pollSystemHealth(client),
      ]);

      sw.systemInfo = systemInfo;
      sw.health = {
        ...sw.health,
        ...healthMetrics,
      };

      const interfaces = await SwitchInterface.find({ switchId: sw._id }).lean();
      const poeRes = await pollPoe(client, interfaces);
      sw.capabilities.hasPoeMib = poeRes.supported;
      sw.health = {
        ...sw.health,
        ...poeRes.summary,
      };

      if (poeRes.supported && poeRes.perPortByIndex.size > 0) {
        const bulkOps = [];
        for (const [ifIndex, poeData] of poeRes.perPortByIndex.entries()) {
          bulkOps.push({
            updateOne: {
              filter: { switchId: sw._id, ifIndex },
              update: { $set: { poe: poeData } },
            },
          });

          if (poeData.detectionStatus === 'fault' || poeData.detectionStatus === 'otherFault') {
            const iface = interfaces.find((i) => i.ifIndex === ifIndex);
            await createAlert(this.io, {
              switchId: sw._id,
              switchName: sw.name,
              ifIndex,
              interfaceName: iface?.name || `if-${ifIndex}`,
              type: 'POE_FAULT',
              severity: 'critical',
              title: `PoE fault on ${iface?.name || `if-${ifIndex}`}`,
              message: poeData.faultDescription || `PoE fault detected on ${sw.name}`,
            });
          }
        }
        if (bulkOps.length > 0) {
          await SwitchInterface.bulkWrite(bulkOps, { ordered: false });
        }
      }

      // Compute aggregate switch network load from real physical interfaces
      let totalInBps = 0;
      let totalOutBps = 0;
      let totalCapacityBps = 0;
      for (const iface of interfaces) {
        if (!iface.isPhysical) continue;
        totalInBps += iface.inBps || 0;
        totalOutBps += iface.outBps || 0;
        if (iface.operStatus === 'up' && iface.speedBps > 0) {
          totalCapacityBps += iface.speedBps;
        }
      }
      const networkLoadPct =
        totalCapacityBps > 0
          ? Number(
              Math.min(100, ((totalInBps + totalOutBps) / (totalCapacityBps * 2)) * 100).toFixed(2)
            )
          : 0;
      const poeLoadPct =
        sw.health?.poeBudgetWatts > 0 && sw.health?.poeConsumedWatts !== null
          ? Number(Math.min(100, (sw.health.poeConsumedWatts / sw.health.poeBudgetWatts) * 100).toFixed(1))
          : null;

      const healthSample = await SwitchHealthHistory.create({
        switchId: sw._id,
        timestamp: new Date(),
        cpuPercent: sw.health?.cpuPercent ?? null,
        memoryPercent: sw.health?.memoryPercent ?? null,
        temperatureC: sw.health?.temperatureC ?? null,
        poeConsumedWatts: sw.health?.poeConsumedWatts ?? null,
        poeLoadPct,
        totalInBps,
        totalOutBps,
        networkLoadPct,
      });

      await this.markSwitchSuccess(sw);
      this.emitSwitchUpdate(sw);
      if (this.io) {
        this.io.emit('switch:health', {
          switchId: sw._id.toString(),
          sample: healthSample.toJSON(),
        });
      }
    } catch (err) {
      await this.markSwitchFailure(sw, err.message);
    } finally {
      client?.close();
    }
  }

  async pollVlanAndLldpCycle(switchId) {
    const { sw, client } = await this.getClientForSwitch(switchId);
    if (!sw || !client) return;

    try {
      const interfaces = await SwitchInterface.find({ switchId: sw._id }).lean();
      const worker = this.workers.get(String(switchId));

      // VLANs
      const vlanRes = await pollVlans(client, interfaces);
      sw.capabilities.hasQBridgeMib = vlanRes.supported;

      if (vlanRes.supported) {
        if (worker) {
          worker.lastPvidMap = vlanRes.pvidByIfIndex;
        }
        const now = new Date();
        const activeVlanIds = vlanRes.vlans.map((v) => v.vlanId);

        const vlanOps = vlanRes.vlans.map((v) => ({
          updateOne: {
            filter: { switchId: sw._id, vlanId: v.vlanId },
            update: { $set: { ...v, switchId: sw._id, lastUpdatedAt: now } },
            upsert: true,
          },
        }));
        if (vlanOps.length > 0) {
          await VLAN.bulkWrite(vlanOps, { ordered: false });
        }
        await VLAN.deleteMany({ switchId: sw._id, vlanId: { $nin: activeVlanIds } });

        // Update interface vlanId & taggedVlans
        const taggedByIf = new Map();
        for (const v of vlanRes.vlans) {
          for (const ifIdx of v.taggedIfIndices) {
            if (!taggedByIf.has(ifIdx)) taggedByIf.set(ifIdx, []);
            taggedByIf.get(ifIdx).push(v.vlanId);
          }
        }
        const ifaceVlanOps = [];
        for (const iface of interfaces) {
          const pvid = vlanRes.pvidByIfIndex.get(iface.ifIndex) ?? null;
          const tagged = taggedByIf.get(iface.ifIndex) || [];
          ifaceVlanOps.push({
            updateOne: {
              filter: { switchId: sw._id, ifIndex: iface.ifIndex },
              update: {
                $set: {
                  vlanId: pvid,
                  nativeVlanId: pvid,
                  taggedVlans: tagged,
                },
              },
            },
          });
        }
        if (ifaceVlanOps.length > 0) {
          await SwitchInterface.bulkWrite(ifaceVlanOps, { ordered: false });
        }
      }

      // LLDP Neighbors
      const lldpRes = await pollLldpNeighbors(client, interfaces);
      sw.capabilities.hasLldpMib = lldpRes.supported;

      if (lldpRes.supported) {
        const prevNeighbors = await NetworkNeighbor.find({ switchId: sw._id, status: 'up' }).lean();
        const currKeys = new Set(
          lldpRes.neighbors.map((n) => `${n.localIfIndex}:${n.chassisId}`)
        );

        for (const prev of prevNeighbors) {
          const key = `${prev.localIfIndex}:${prev.chassisId}`;
          if (!currKeys.has(key)) {
            await NetworkNeighbor.updateOne({ _id: prev._id }, { $set: { status: 'stale' } });
            await createAlert(this.io, {
              switchId: sw._id,
              switchName: sw.name,
              ifIndex: prev.localIfIndex,
              interfaceName: prev.localPortName,
              type: 'NEIGHBOR_DISAPPEARED',
              severity: 'warning',
              title: `LLDP neighbor ${prev.sysName || prev.chassisId} disappeared`,
              message: `Neighbor ${prev.sysName || prev.chassisId} is no longer seen on ${sw.name} port ${prev.localPortName}`,
            });
          }
        }

        const now = new Date();
        const neighborOps = lldpRes.neighbors.map((n) => ({
          updateOne: {
            filter: { switchId: sw._id, localIfIndex: n.localIfIndex, chassisId: n.chassisId },
            update: { $set: { ...n, switchId: sw._id, status: 'up', lastSeenAt: now } },
            upsert: true,
          },
        }));
        if (neighborOps.length > 0) {
          await NetworkNeighbor.bulkWrite(neighborOps, { ordered: false });
        }
      }

      await sw.save();
      if (this.io) {
        this.io.emit('switch:topology', { switchId: sw._id.toString() });
      }
    } catch (err) {
      logger.warn('VLAN/LLDP cycle failed', { switchId, error: err.message });
    }
  }

  async pollMacCycle(switchId) {
    const { sw, client } = await this.getClientForSwitch(switchId);
    if (!sw || !client) return;

    try {
      const interfaces = await SwitchInterface.find({ switchId: sw._id }).lean();
      const macRes = await pollMacAndArpTables(client, interfaces);
      sw.capabilities.hasBridgeMib = macRes.supported;
      sw.capabilities.hasIpNetToMedia = macRes.arpSupported;
      await sw.save();

      if (macRes.supported && macRes.entries.length > 0) {
        await reconcileDiscoveredDevices(sw._id, macRes.entries, macRes.ipByMac);
      }
    } catch (err) {
      logger.warn('MAC/ARP cycle failed', { switchId, error: err.message });
    }
  }
}

export const pollingManager = new PollingManager();
