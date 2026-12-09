import { Switch } from '../models/Switch.js';
import { SwitchInterface } from '../models/SwitchInterface.js';
import { InterfaceTrafficHistory } from '../models/InterfaceTrafficHistory.js';
import { SwitchHealthHistory } from '../models/SwitchHealthHistory.js';
import { VLAN } from '../models/VLAN.js';
import { NetworkDevice } from '../models/NetworkDevice.js';
import { NetworkNeighbor } from '../models/NetworkNeighbor.js';
import { Alert } from '../models/Alert.js';
import { SNMPConfiguration } from '../models/SNMPConfiguration.js';
import { SnmpClient } from '../snmp/snmpClient.js';
import { pollSystemInfo } from '../snmp/systemMonitor.js';
import { pollInterfaces } from '../snmp/interfaceMonitor.js';
import { encryptSecret } from '../utils/crypto.js';
import { pollingManager } from '../services/pollingManager.js';
import { recordAudit } from '../services/auditService.js';
import { enrichPortsWithDiscovery } from '../utils/portEnricher.js';
import { env } from '../config/env.js';

function buildTempSnmpConfig(body) {
  if (body.version === 'v2c') {
    return {
      version: 'v2c',
      port: body.port || 161,
      timeoutMs: body.timeoutMs || env.snmpTimeoutMs,
      retries: body.retries ?? env.snmpRetries,
      v2c: { community: body.community },
    };
  }
  return {
    version: 'v3',
    port: body.port || 161,
    timeoutMs: body.timeoutMs || env.snmpTimeoutMs,
    retries: body.retries ?? env.snmpRetries,
    v3: {
      username: body.v3Username,
      securityLevel: body.v3SecurityLevel || 'authPriv',
      authProtocol: body.v3AuthProtocol || 'sha',
      authPassword: body.v3AuthPassword || '',
      privProtocol: body.v3PrivProtocol || 'aes',
      privPassword: body.v3PrivPassword || '',
      contextName: body.v3ContextName || '',
    },
  };
}

export async function testSnmpConnection(req, res) {
  let client;
  try {
    const { managementIp, snmpConfigId } = req.body;

    if (snmpConfigId) {
      const cfg = await SNMPConfiguration.findById(snmpConfigId).lean();
      if (!cfg) return res.status(404).json({ success: false, error: 'SNMP configuration not found' });
      client = new SnmpClient(managementIp, cfg, { encrypted: true });
    } else {
      const tempCfg = buildTempSnmpConfig(req.body);
      client = new SnmpClient(managementIp, tempCfg, { encrypted: false });
    }

    const systemInfo = await pollSystemInfo(client);
    const capabilities = await client.discoverCapabilities();
    const { interfaces } = await pollInterfaces(client);

    return res.json({
      success: true,
      systemInfo,
      capabilities,
      interfaceCount: interfaces.length,
      physicalPortCount: interfaces.filter((i) => i.isPhysical).length,
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      error: err.message || 'SNMP connection test failed',
    });
  } finally {
    client?.close();
  }
}

export async function listSwitches(_req, res, next) {
  try {
    const switches = await Switch.find()
      .populate('snmpConfigId')
      .sort({ createdAt: 1 });
    return res.json({ switches: switches.map((s) => s.toJSON()) });
  } catch (err) {
    return next(err);
  }
}

export async function getSwitchDetails(req, res, next) {
  try {
    const sw = await Switch.findById(req.params.id).populate('snmpConfigId');
    if (!sw) return res.status(404).json({ error: 'Switch not found' });

    const [interfaces, vlans, neighbors, devices, activeAlerts] = await Promise.all([
      SwitchInterface.find({ switchId: sw._id }).sort({ isPhysical: -1, portNumber: 1, ifIndex: 1 }).lean(),
      VLAN.find({ switchId: sw._id }).sort({ vlanId: 1 }).lean(),
      NetworkNeighbor.find({ switchId: sw._id, status: 'up' }).lean(),
      NetworkDevice.find({ switchId: sw._id }).sort({ lastSeenAt: -1 }).limit(200).lean(),
      Alert.find({ switchId: sw._id, status: { $in: ['active', 'acknowledged'] } })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    return res.json({
      switch: sw.toJSON(),
      interfaces: enrichPortsWithDiscovery(interfaces, devices, neighbors),
      vlans,
      neighbors,
      devices,
      activeAlerts,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createSwitch(req, res, next) {
  try {
    const data = req.body;
    const existing = await Switch.findOne({ managementIp: data.managementIp });
    if (existing) {
      return res.status(409).json({ error: `A switch with IP ${data.managementIp} already exists` });
    }

    let snmpConfigId = data.snmpConfigId;
    let testSystemInfo = null;
    let testCapabilities = null;

    if (!data.saveOfflineConfig) {
      let testClient;
      if (snmpConfigId) {
        const cfg = await SNMPConfiguration.findById(snmpConfigId).lean();
        if (!cfg) return res.status(404).json({ error: 'SNMP configuration not found' });
        testClient = new SnmpClient(data.managementIp, cfg, { encrypted: true });
      } else {
        testClient = new SnmpClient(data.managementIp, buildTempSnmpConfig(data), {
          encrypted: false,
        });
      }

      try {
        testSystemInfo = await pollSystemInfo(testClient);
        testCapabilities = await testClient.discoverCapabilities();
      } catch (err) {
        return res.status(400).json({
          error: `SNMP connection verification failed: ${err.message}. Fix credentials/reachability or explicitly save as offline configuration.`,
        });
      }
    }

    if (!snmpConfigId) {
      const cfgDoc = {
        name: `${data.name} SNMP`,
        version: data.version || 'v3',
        port: data.port || 161,
        timeoutMs: data.timeoutMs || env.snmpTimeoutMs,
        retries: data.retries ?? env.snmpRetries,
      };
      if (cfgDoc.version === 'v3') {
        cfgDoc.v3 = {
          username: data.v3Username,
          securityLevel: data.v3SecurityLevel || 'authPriv',
          authProtocol: data.v3AuthProtocol || 'sha',
          authPasswordEnc: data.v3AuthPassword ? encryptSecret(data.v3AuthPassword) : '',
          privProtocol: data.v3PrivProtocol || 'aes',
          privPasswordEnc: data.v3PrivPassword ? encryptSecret(data.v3PrivPassword) : '',
          contextName: data.v3ContextName || '',
        };
      } else {
        cfgDoc.v2c = {
          communityEnc: encryptSecret(data.community),
        };
      }
      const createdCfg = await SNMPConfiguration.create(cfgDoc);
      snmpConfigId = createdCfg._id;
    }

    const pollingIntervalMs = data.pollingIntervalMs || 5000;
    const sw = await Switch.create({
      name: data.name,
      managementIp: data.managementIp,
      vendor: data.vendor || 'Cisco',
      series: data.series || 'Catalyst 1300',
      model: data.model || 'C1300-24P-4G',
      status: data.saveOfflineConfig ? 'offline' : 'online',
      pollingEnabled: data.pollingEnabled !== false,
      pollingIntervals: {
        portStatusMs: pollingIntervalMs,
        trafficMs: pollingIntervalMs,
        healthMs: Math.max(15000, pollingIntervalMs * 6),
        poeMs: Math.max(15000, pollingIntervalMs * 6),
        macMs: Math.max(15000, pollingIntervalMs * 6),
        vlanMs: Math.max(30000, pollingIntervalMs * 12),
        lldpMs: Math.max(30000, pollingIntervalMs * 12),
      },
      snmpConfigId,
      systemInfo: testSystemInfo || {},
      capabilities: testCapabilities || {},
      lastSuccessAt: data.saveOfflineConfig ? null : new Date(),
      lastError: data.saveOfflineConfig ? 'Saved as offline configuration (not yet polled)' : null,
    });

    if (sw.pollingEnabled) {
      await pollingManager.startSwitch(sw._id.toString());
    }

    await recordAudit({
      user: req.user,
      action: 'CREATE_SWITCH',
      resource: 'Switch',
      resourceId: sw._id.toString(),
      details: { name: sw.name, managementIp: sw.managementIp, model: sw.model },
      ipAddress: req.ip,
    });

    const populated = await Switch.findById(sw._id).populate('snmpConfigId');
    return res.status(201).json({ switch: populated.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function updateSwitch(req, res, next) {
  try {
    const sw = await Switch.findById(req.params.id);
    if (!sw) return res.status(404).json({ error: 'Switch not found' });

    const data = req.body;
    if (data.name !== undefined) sw.name = data.name;
    if (data.managementIp !== undefined) sw.managementIp = data.managementIp;
    if (data.model !== undefined) sw.model = data.model;
    if (data.series !== undefined) sw.series = data.series;
    if (data.pollingEnabled !== undefined) sw.pollingEnabled = data.pollingEnabled;
    if (data.pollingIntervals) {
      sw.pollingIntervals = {
        ...sw.pollingIntervals.toObject(),
        ...data.pollingIntervals,
      };
    }

    await sw.save();

    if (sw.pollingEnabled) {
      await pollingManager.startSwitch(sw._id.toString());
    } else {
      pollingManager.stopSwitch(sw._id.toString());
    }

    await recordAudit({
      user: req.user,
      action: 'UPDATE_SWITCH',
      resource: 'Switch',
      resourceId: sw._id.toString(),
      details: { name: sw.name, pollingEnabled: sw.pollingEnabled },
      ipAddress: req.ip,
    });

    const populated = await Switch.findById(sw._id).populate('snmpConfigId');
    return res.json({ switch: populated.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function deleteSwitch(req, res, next) {
  try {
    const sw = await Switch.findById(req.params.id);
    if (!sw) return res.status(404).json({ error: 'Switch not found' });

    pollingManager.stopSwitch(sw._id.toString());

    await Promise.all([
      SwitchInterface.deleteMany({ switchId: sw._id }),
      InterfaceTrafficHistory.deleteMany({ switchId: sw._id }),
      SwitchHealthHistory.deleteMany({ switchId: sw._id }),
      VLAN.deleteMany({ switchId: sw._id }),
      NetworkDevice.deleteMany({ switchId: sw._id }),
      NetworkNeighbor.deleteMany({ switchId: sw._id }),
      Alert.deleteMany({ switchId: sw._id }),
      Switch.deleteOne({ _id: sw._id }),
    ]);

    await recordAudit({
      user: req.user,
      action: 'DELETE_SWITCH',
      resource: 'Switch',
      resourceId: req.params.id,
      details: { name: sw.name, managementIp: sw.managementIp },
      ipAddress: req.ip,
    });

    return res.json({ message: 'Switch deleted' });
  } catch (err) {
    return next(err);
  }
}

export async function pollSwitchNow(req, res, next) {
  try {
    const sw = await Switch.findById(req.params.id);
    if (!sw) return res.status(404).json({ error: 'Switch not found' });

    await pollingManager.pollNow(sw._id.toString());
    const updated = await Switch.findById(sw._id).populate('snmpConfigId');
    return res.json({ switch: updated.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function getSwitchPorts(req, res, next) {
  try {
    const [ports, devices, neighbors] = await Promise.all([
      SwitchInterface.find({ switchId: req.params.id })
        .sort({ isPhysical: -1, portNumber: 1, ifIndex: 1 })
        .lean(),
      NetworkDevice.find({ switchId: req.params.id }).lean(),
      NetworkNeighbor.find({ switchId: req.params.id, status: 'up' }).lean(),
    ]);
    return res.json({ ports: enrichPortsWithDiscovery(ports, devices, neighbors) });
  } catch (err) {
    return next(err);
  }
}

export async function getSwitchTraffic(req, res, next) {
  try {
    const hours = Math.min(168, Math.max(1, Number(req.query.hours || 24)));
    const ifIndex = req.query.ifIndex ? Number(req.query.ifIndex) : null;
    const since = new Date(Date.now() - hours * 3600 * 1000);

    const filter = { switchId: req.params.id, timestamp: { $gte: since } };
    if (ifIndex !== null && Number.isFinite(ifIndex)) {
      filter.ifIndex = ifIndex;
    }

    const history = await InterfaceTrafficHistory.find(filter)
      .sort({ timestamp: 1 })
      .limit(2000)
      .lean();

    return res.json({ history });
  } catch (err) {
    return next(err);
  }
}

export async function getSwitchHealth(req, res, next) {
  try {
    const sw = await Switch.findById(req.params.id, { health: 1, name: 1, status: 1 }).lean();
    if (!sw) return res.status(404).json({ error: 'Switch not found' });

    const hours = Math.min(168, Math.max(1, Number(req.query.hours || 24)));
    const since = new Date(Date.now() - hours * 3600 * 1000);

    const [history, livePorts] = await Promise.all([
      SwitchHealthHistory.find({ switchId: req.params.id, timestamp: { $gte: since } })
        .sort({ timestamp: 1 })
        .limit(1000)
        .lean(),
      SwitchInterface.find({ switchId: req.params.id, isPhysical: true }).lean(),
    ]);

    let totalInBps = 0;
    let totalOutBps = 0;
    let totalCapacityBps = 0;
    for (const p of livePorts) {
      totalInBps += p.inBps || 0;
      totalOutBps += p.outBps || 0;
      if (p.operStatus === 'up' && p.speedBps > 0) totalCapacityBps += p.speedBps;
    }

    const networkLoadPct =
      totalCapacityBps > 0
        ? Number(Math.min(100, ((totalInBps + totalOutBps) / (totalCapacityBps * 2)) * 100).toFixed(2))
        : 0;

    return res.json({
      current: {
        ...(sw.health || {}),
        totalInBps,
        totalOutBps,
        networkLoadPct,
        poeLoadPct:
          sw.health?.poeBudgetWatts > 0 && sw.health?.poeConsumedWatts !== null
            ? Number(
                Math.min(100, (sw.health.poeConsumedWatts / sw.health.poeBudgetWatts) * 100).toFixed(1)
              )
            : null,
      },
      history,
    });
  } catch (err) {
    return next(err);
  }
}
