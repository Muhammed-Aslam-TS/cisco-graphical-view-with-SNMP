import { Switch } from '../models/Switch.js';
import { SwitchInterface } from '../models/SwitchInterface.js';
import { InterfaceTrafficHistory } from '../models/InterfaceTrafficHistory.js';
import { VLAN } from '../models/VLAN.js';
import { NetworkDevice } from '../models/NetworkDevice.js';
import { NetworkNeighbor } from '../models/NetworkNeighbor.js';
import { Alert } from '../models/Alert.js';
import { AuditLog } from '../models/AuditLog.js';
import { recordAudit } from '../services/auditService.js';
import { probeDevicePortal } from '../services/devicePortalService.js';
import { enrichPortsWithDiscovery } from '../utils/portEnricher.js';

export async function getDashboardSummary(_req, res, next) {
  try {
    const [switches, activeAlerts, recentAlerts] = await Promise.all([
      Switch.find().populate('snmpConfigId').sort({ createdAt: 1 }).lean(),
      Alert.find({ status: { $in: ['active', 'acknowledged'] } }).lean(),
      Alert.find().sort({ createdAt: -1 }).limit(15).lean(),
    ]);

    let onlineSwitches = 0;
    let offlineSwitches = 0;
    let totalPorts = 0;
    let activePorts = 0;
    let disconnectedPorts = 0;
    let disabledPorts = 0;
    let warningPorts = 0;
    let totalPoeConsumedWatts = 0;
    let totalPoeBudgetWatts = 0;
    let poeSupportedCount = 0;

    for (const sw of switches) {
      if (sw.status === 'online') onlineSwitches += 1;
      else if (sw.status === 'offline') offlineSwitches += 1;

      const ps = sw.portSummary || {};
      totalPorts += ps.total || 0;
      activePorts += ps.up || 0;
      disconnectedPorts += ps.down || 0;
      disabledPorts += ps.disabled || 0;
      warningPorts += ps.warning || 0;

      if (sw.health?.poeConsumedWatts !== null && sw.health?.poeConsumedWatts !== undefined) {
        totalPoeConsumedWatts += sw.health.poeConsumedWatts;
        poeSupportedCount += 1;
      }
      if (sw.health?.poeBudgetWatts !== null && sw.health?.poeBudgetWatts !== undefined) {
        totalPoeBudgetWatts += sw.health.poeBudgetWatts;
      }
    }

    return res.json({
      summary: {
        totalSwitches: switches.length,
        onlineSwitches,
        offlineSwitches,
        totalPorts,
        activePorts,
        disconnectedPorts,
        disabledPorts,
        warningPorts,
        totalPoeConsumedWatts: poeSupportedCount > 0 ? Number(totalPoeConsumedWatts.toFixed(2)) : null,
        totalPoeBudgetWatts: totalPoeBudgetWatts > 0 ? Number(totalPoeBudgetWatts.toFixed(2)) : null,
        activeAlertsCount: activeAlerts.length,
        criticalAlertsCount: activeAlerts.filter((a) => a.severity === 'critical').length,
      },
      switches,
      recentAlerts,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAllPorts(req, res, next) {
  try {
    const filter = {};
    if (req.query.switchId) filter.switchId = req.query.switchId;
    if (req.query.physicalOnly !== 'false') filter.isPhysical = true;

    const devFilter = req.query.switchId ? { switchId: req.query.switchId } : {};
    const [ports, switches, devices, neighbors] = await Promise.all([
      SwitchInterface.find(filter).sort({ switchId: 1, portNumber: 1, ifIndex: 1 }).lean(),
      Switch.find({}, { name: 1, managementIp: 1, model: 1, status: 1 }).lean(),
      NetworkDevice.find(devFilter).lean(),
      NetworkNeighbor.find({ ...devFilter, status: 'up' }).lean(),
    ]);

    const switchMap = new Map(switches.map((s) => [s._id.toString(), s]));
    const withDiscovery = enrichPortsWithDiscovery(ports, devices, neighbors);
    const enriched = withDiscovery.map((p) => ({
      ...p,
      switchName: switchMap.get(p.switchId.toString())?.name || 'Unknown Switch',
      switchIp: switchMap.get(p.switchId.toString())?.managementIp || '',
      switchStatus: switchMap.get(p.switchId.toString())?.status || 'unknown',
    }));

    return res.json({ ports: enriched });
  } catch (err) {
    return next(err);
  }
}

export async function getAllVlans(req, res, next) {
  try {
    const filter = req.query.switchId ? { switchId: req.query.switchId } : {};
    const [vlans, switches] = await Promise.all([
      VLAN.find(filter).sort({ switchId: 1, vlanId: 1 }).lean(),
      Switch.find({}, { name: 1, managementIp: 1, capabilities: 1 }).lean(),
    ]);
    const switchMap = new Map(switches.map((s) => [s._id.toString(), s]));
    return res.json({
      vlans: vlans.map((v) => ({
        ...v,
        switchName: switchMap.get(v.switchId.toString())?.name || 'Unknown',
      })),
      switches,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAllPoe(req, res, next) {
  try {
    const switchFilter = req.query.switchId ? { _id: req.query.switchId } : {};
    const portFilter = { isPhysical: true, portType: 'ethernet' };
    if (req.query.switchId) portFilter.switchId = req.query.switchId;

    const [switches, ports] = await Promise.all([
      Switch.find(switchFilter, { name: 1, managementIp: 1, model: 1, status: 1, health: 1, capabilities: 1 }).lean(),
      SwitchInterface.find(portFilter).sort({ switchId: 1, portNumber: 1 }).lean(),
    ]);

    const switchMap = new Map(switches.map((s) => [s._id.toString(), s]));
    return res.json({
      switches,
      ports: ports.map((p) => ({
        ...p,
        switchName: switchMap.get(p.switchId.toString())?.name || 'Unknown',
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAllDevices(req, res, next) {
  try {
    const filter = req.query.switchId ? { switchId: req.query.switchId } : {};
    const [devices, neighbors, switches] = await Promise.all([
      NetworkDevice.find(filter).sort({ lastSeenAt: -1 }).limit(500).lean(),
      NetworkNeighbor.find({ ...filter, status: 'up' }).lean(),
      Switch.find({}, { name: 1, managementIp: 1 }).lean(),
    ]);
    const switchMap = new Map(switches.map((s) => [s._id.toString(), s]));

    return res.json({
      devices: devices.map((d) => ({
        ...d,
        switchName: switchMap.get(d.switchId.toString())?.name || 'Unknown',
      })),
      neighbors: neighbors.map((n) => ({
        ...n,
        switchName: switchMap.get(n.switchId.toString())?.name || 'Unknown',
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTrafficAnalytics(req, res, next) {
  try {
    const hours = Math.min(168, Math.max(1, Number(req.query.hours || 24)));
    const since = new Date(Date.now() - hours * 3600 * 1000);
    const filter = { timestamp: { $gte: since } };
    if (req.query.switchId) filter.switchId = req.query.switchId;
    if (req.query.ifIndex) filter.ifIndex = Number(req.query.ifIndex);

    const [history, livePorts, switches] = await Promise.all([
      InterfaceTrafficHistory.find(filter).sort({ timestamp: 1 }).limit(3000).lean(),
      SwitchInterface.find({
        ...(req.query.switchId ? { switchId: req.query.switchId } : {}),
        isPhysical: true,
      })
        .sort({ inBps: -1 })
        .lean(),
      Switch.find({}, { name: 1, managementIp: 1, status: 1 }).lean(),
    ]);

    // Aggregate time-series buckets across interfaces for total switch throughput chart
    const buckets = new Map();
    let peakInBps = 0;
    let peakOutBps = 0;
    for (const row of history) {
      const minuteKey = new Date(Math.floor(new Date(row.timestamp).getTime() / 60000) * 60000).toISOString();
      if (!buckets.has(minuteKey)) {
        buckets.set(minuteKey, { timestamp: minuteKey, inBps: 0, outBps: 0 });
      }
      const b = buckets.get(minuteKey);
      b.inBps += row.inBps || 0;
      b.outBps += row.outBps || 0;
      if (b.inBps > peakInBps) peakInBps = b.inBps;
      if (b.outBps > peakOutBps) peakOutBps = b.outBps;
    }

    const switchMap = new Map(switches.map((s) => [s._id.toString(), s]));
    return res.json({
      timeline: Array.from(buckets.values()),
      history,
      peakInBps,
      peakOutBps,
      livePorts: livePorts.map((p) => ({
        ...p,
        switchName: switchMap.get(p.switchId.toString())?.name || 'Unknown',
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTopology(req, res, next) {
  try {
    const requestedSwitchId = req.query.switchId ? String(req.query.switchId) : null;
    const switchFilter = requestedSwitchId ? { _id: requestedSwitchId } : {};
    const scopedFilter = requestedSwitchId ? { switchId: requestedSwitchId } : {};

    const [switches, neighbors, devices, ports] = await Promise.all([
      Switch.find(switchFilter).lean(),
      NetworkNeighbor.find({ ...scopedFilter, status: 'up' }).lean(),
      NetworkDevice.find(scopedFilter).sort({ lastSeenAt: -1 }).limit(300).lean(),
      SwitchInterface.find({ ...scopedFilter, isPhysical: true }).lean(),
    ]);

    const portBySwitchAndIf = new Map(
      ports.map((p) => [`${p.switchId.toString()}:${p.ifIndex}`, p])
    );

    const nodes = [];
    const edges = [];

    const switchByName = new Map();
    const switchByIp = new Map();
    for (const sw of switches) {
      const id = `switch:${sw._id.toString()}`;
      switchByName.set((sw.name || '').toLowerCase(), id);
      if (sw.systemInfo?.sysName) switchByName.set(sw.systemInfo.sysName.toLowerCase(), id);
      switchByIp.set(sw.managementIp, id);

      nodes.push({
        id,
        type: 'switch',
        switchId: sw._id.toString(),
        label: sw.name,
        model: sw.systemInfo?.hardwareModelDetected || sw.model,
        ipAddress: sw.managementIp,
        status: sw.status,
        portSummary: sw.portSummary,
        confidence: 'direct',
      });
    }

    const neighborPortsSeen = new Set();

    for (const n of neighbors) {
      const swIdStr = n.switchId.toString();
      const sourceNodeId = `switch:${swIdStr}`;
      const port = portBySwitchAndIf.get(`${swIdStr}:${n.localIfIndex}`);

      // Check if neighbor matches another monitored switch
      const matchedSwitchId =
        (n.managementIp && switchByIp.get(n.managementIp)) ||
        (n.sysName && switchByName.get(n.sysName.toLowerCase()));

      const targetNodeId = matchedSwitchId || `neighbor:${n.chassisId}`;
      if (!matchedSwitchId && !nodes.some((nd) => nd.id === targetNodeId)) {
        nodes.push({
          id: targetNodeId,
          type: n.deviceType || 'unknown',
          label: n.sysName || n.chassisId,
          ipAddress: n.managementIp || null,
          macAddress: n.chassisId,
          status: port?.operStatus === 'up' ? 'online' : port ? 'offline' : 'unknown',
          sysDescr: n.sysDescr,
          lastSeenAt: n.lastSeenAt,
          confidence: 'direct',
          source: 'lldp',
        });
      }

      neighborPortsSeen.add(`${swIdStr}:${n.localIfIndex}`);

      edges.push({
        id: `lldp:${swIdStr}:${n.localIfIndex}:${n.chassisId}`,
        switchId: swIdStr,
        ifIndex: n.localIfIndex,
        portNumber: port?.portNumber ?? null,
        source: sourceNodeId,
        target: targetNodeId,
        sourceSwitch: switches.find((s) => s._id.toString() === swIdStr)?.name || 'Switch',
        sourceInterface: port?.name || n.localPortName,
        destinationDevice: n.sysName || n.chassisId,
        destinationInterface: n.portId || n.portDesc || 'Unknown',
        status: port?.operStatus || 'unknown',
        speedBps: port?.speedBps || 0,
        vlanId: port?.vlanId ?? null,
        hasTraffic: Boolean(port?.hasTrafficActivity),
        inBps: port?.inBps || 0,
        outBps: port?.outBps || 0,
        inErrors: port?.inErrors || 0,
        outErrors: port?.outErrors || 0,
        poeWatts: port?.poe?.supported ? port.poe.consumedWatts ?? null : null,
        protocol: 'lldp',
        confidence: 'direct',
      });
    }

    // Add MAC-table learned devices on ports that don't already have an LLDP trunk neighbor
    // (limit per port so trunk uplinks don't explode topology readability, unless single endpoint)
    const devicesByPort = new Map();
    for (const dev of devices) {
      if (!dev.ifIndex) continue;
      const key = `${dev.switchId.toString()}:${dev.ifIndex}`;
      if (neighborPortsSeen.has(key)) continue;
      if (!devicesByPort.has(key)) devicesByPort.set(key, []);
      devicesByPort.get(key).push(dev);
    }

    for (const [portKey, portDevs] of devicesByPort.entries()) {
      const [swIdStr, ifIdxStr] = portKey.split(':');
      const port = portBySwitchAndIf.get(portKey);
      const sw = switches.find((s) => s._id.toString() === swIdStr);

      // Show up to 4 directly learned MAC endpoints per access port
      for (const dev of portDevs.slice(0, 4)) {
        const nodeId = `device:${dev.macAddress}`;
        if (!nodes.some((nd) => nd.id === nodeId)) {
          nodes.push({
            id: nodeId,
            type: dev.deviceType || 'workstation',
            label: dev.hostname || dev.ipAddress || dev.macAddress,
            ipAddress: dev.ipAddress,
            macAddress: dev.macAddress,
            vendor: dev.vendor,
            lastSeenAt: dev.lastSeenAt,
            status: port?.operStatus === 'up' ? 'online' : 'offline',
            confidence: dev.confidence,
            source: dev.source,
          });
        }

        edges.push({
          id: `mac:${swIdStr}:${ifIdxStr}:${dev.macAddress}`,
          switchId: swIdStr,
          ifIndex: dev.ifIndex,
          portNumber: port?.portNumber ?? null,
          source: `switch:${swIdStr}`,
          target: nodeId,
          sourceSwitch: sw?.name || 'Switch',
          sourceInterface: port?.name || dev.interfaceName || `if-${ifIdxStr}`,
          destinationDevice: dev.hostname || dev.ipAddress || dev.macAddress,
          destinationInterface: dev.macAddress,
          status: port?.operStatus || 'unknown',
          speedBps: port?.speedBps || 0,
          vlanId: dev.vlanId ?? port?.vlanId ?? null,
          hasTraffic: Boolean(port?.hasTrafficActivity),
          inBps: port?.inBps || 0,
          outBps: port?.outBps || 0,
          inErrors: port?.inErrors || 0,
          outErrors: port?.outErrors || 0,
          poeWatts: port?.poe?.supported ? port.poe.consumedWatts ?? null : null,
          protocol: 'mac_table',
          confidence: dev.confidence,
        });
      }
    }

    edges.sort((a, b) => (a.portNumber ?? a.ifIndex ?? 0) - (b.portNumber ?? b.ifIndex ?? 0));

    return res.json({ nodes, edges });
  } catch (err) {
    return next(err);
  }
}

export async function listAlerts(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.severity) filter.severity = req.query.severity;
    if (req.query.switchId) filter.switchId = req.query.switchId;

    const alerts = await Alert.find(filter).sort({ createdAt: -1 }).limit(300).lean();
    return res.json({ alerts });
  } catch (err) {
    return next(err);
  }
}

export async function acknowledgeAlert(req, res, next) {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'acknowledged',
          acknowledgedBy: req.user.username,
          acknowledgedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    await recordAudit({
      user: req.user,
      action: 'ACKNOWLEDGE_ALERT',
      resource: 'Alert',
      resourceId: alert._id.toString(),
      ipAddress: req.ip,
    });

    return res.json({ alert });
  } catch (err) {
    return next(err);
  }
}

export async function resolveAlert(req, res, next) {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'resolved',
          resolvedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    await recordAudit({
      user: req.user,
      action: 'RESOLVE_ALERT',
      resource: 'Alert',
      resourceId: alert._id.toString(),
      ipAddress: req.ip,
    });

    return res.json({ alert });
  } catch (err) {
    return next(err);
  }
}

export async function checkDevicePortal(req, res, next) {
  try {
    const { ipAddress, protocol, port, path, username, password } = req.body;
    const result = await probeDevicePortal({
      ipAddress,
      protocol,
      port,
      path,
      username,
      password,
    });

    await recordAudit({
      user: req.user,
      action: 'DEVICE_PORTAL_CHECK',
      resource: 'NetworkDevice',
      resourceId: ipAddress,
      ipAddress: req.ip,
      details: { targetIp: ipAddress, protocol, port, reachable: result.reachable },
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listAuditLogs(_req, res, next) {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(200).lean();
    return res.json({ logs });
  } catch (err) {
    return next(err);
  }
}
