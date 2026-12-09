import { OIDS } from './oids.js';
import { varbindToNumber, varbindToString } from './snmpClient.js';

export function formatSysUpTime(ticks) {
  if (ticks === null || ticks === undefined) return null;
  const totalSeconds = Math.floor(ticks / 100);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

export async function pollSystemInfo(client) {
  const baseVbs = await client.get([
    OIDS.sysDescr,
    OIDS.sysObjectID,
    OIDS.sysUpTime,
    OIDS.sysContact,
    OIDS.sysName,
    OIDS.sysLocation,
  ]);

  const byOid = new Map(baseVbs.map((vb) => [vb.oid, vb]));
  const sysUpTimeTicks = varbindToNumber(byOid.get(OIDS.sysUpTime));

  const systemInfo = {
    sysDescr: varbindToString(byOid.get(OIDS.sysDescr)),
    sysObjectID: varbindToString(byOid.get(OIDS.sysObjectID)),
    sysUpTimeTicks,
    sysUpTimeFormatted: formatSysUpTime(sysUpTimeTicks),
    sysContact: varbindToString(byOid.get(OIDS.sysContact)),
    sysName: varbindToString(byOid.get(OIDS.sysName)),
    sysLocation: varbindToString(byOid.get(OIDS.sysLocation)),
    serialNumber: null,
    firmwareVersion: null,
    hardwareModelDetected: null,
  };

  // ENTITY-MIB optional enrichment
  try {
    const [serialRes, fwRes, swRes, modelRes] = await Promise.all([
      client.safeSubtree(OIDS.entPhysicalSerialNum),
      client.safeSubtree(OIDS.entPhysicalFirmwareRev),
      client.safeSubtree(OIDS.entPhysicalSoftwareRev),
      client.safeSubtree(OIDS.entPhysicalModelName),
    ]);

    const firstNonEmpty = (res) => {
      for (const vb of res.varbinds || []) {
        const val = varbindToString(vb);
        if (val) return val;
      }
      return null;
    };

    systemInfo.serialNumber = firstNonEmpty(serialRes);
    systemInfo.firmwareVersion = firstNonEmpty(swRes) || firstNonEmpty(fwRes);
    systemInfo.hardwareModelDetected = firstNonEmpty(modelRes);
  } catch {
    // ENTITY-MIB optional; leave null if unavailable
  }

  return systemInfo;
}

const ENVMON_STATE_MAP = {
  1: 'normal',
  2: 'warning',
  3: 'critical',
  4: 'shutdown',
  5: 'notPresent',
  6: 'notFunctioning',
};

function getSuffixIndex(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  return oid.slice(prefix.length);
}

async function pollEnvMonList(client, descrOid, stateOid, fallbackLabel) {
  const [descrRes, stateRes] = await Promise.all([
    client.safeSubtree(descrOid),
    client.safeSubtree(stateOid),
  ]);
  if (!stateRes.supported) return [];

  const descrByIdx = new Map();
  for (const vb of descrRes.varbinds || []) {
    const idx = getSuffixIndex(vb.oid, descrOid);
    const val = varbindToString(vb);
    if (idx && val) descrByIdx.set(idx, val);
  }

  const items = [];
  for (const vb of stateRes.varbinds || []) {
    const idx = getSuffixIndex(vb.oid, stateOid);
    const code = varbindToNumber(vb);
    if (!idx || code === null) continue;
    items.push({
      name: descrByIdx.get(idx) || `${fallbackLabel} ${idx}`,
      status: ENVMON_STATE_MAP[code] || 'unknown',
    });
  }
  return items;
}

export async function pollSystemHealth(client) {
  const health = {
    cpuPercent: null,
    memoryPercent: null,
    memoryUsedMb: null,
    memoryTotalMb: null,
    storagePercent: null,
    storageUsedMb: null,
    storageTotalMb: null,
    storageDescr: null,
    temperatureC: null,
    fans: [],
    powerSupplies: [],
  };

  // Try Cisco SMB (Catalyst 1300) CPU OID first, then classic IOS CPU OID
  for (const cpuOid of [OIDS.rlCpuUtilDuringLastMinute, OIDS.cpmCPUTotal1minRev]) {
    try {
      const res = cpuOid.endsWith('.0')
        ? { varbinds: await client.get([cpuOid]) }
        : await client.safeSubtree(cpuOid);
      const val = res.varbinds?.[0] ? varbindToNumber(res.varbinds[0]) : null;
      if (val !== null && val >= 0 && val <= 100) {
        health.cpuPercent = val;
        break;
      }
    } catch {
      // try next OID
    }
  }

  // Try Cisco SMB temperature sensor, then classic ciscoEnvMonTemperatureStatusValue
  for (const tempOid of [OIDS.rlPhdUnitEnvParamTempSensorValue, OIDS.ciscoEnvMonTemperatureStatusValue]) {
    try {
      const res = await client.safeSubtree(tempOid);
      const val = res.varbinds?.[0] ? varbindToNumber(res.varbinds[0]) : null;
      if (val !== null && val > -50 && val < 150) {
        health.temperatureC = val;
        break;
      }
    } catch {
      // try next OID
    }
  }

  // Fans & Power Supplies (CISCO-ENVMON-MIB then Cisco SMB fallback)
  try {
    const ciscoFans = await pollEnvMonList(
      client,
      OIDS.ciscoEnvMonFanStatusDescr,
      OIDS.ciscoEnvMonFanState,
      'Fan'
    );
    health.fans = ciscoFans.length
      ? ciscoFans
      : await pollEnvMonList(client, OIDS.rlEnvMonFanStatusDescr, OIDS.rlEnvMonFanState, 'Fan');
  } catch {
    // optional
  }

  try {
    const ciscoPsus = await pollEnvMonList(
      client,
      OIDS.ciscoEnvMonSupplyStatusDescr,
      OIDS.ciscoEnvMonSupplyState,
      'PSU'
    );
    health.powerSupplies = ciscoPsus.length
      ? ciscoPsus
      : await pollEnvMonList(
          client,
          OIDS.rlEnvMonSupplyStatusDescr,
          OIDS.rlEnvMonSupplyState,
          'PSU'
        );
  } catch {
    // optional
  }

  // Try Cisco Memory Pool MIB if supported (never fabricate if unavailable)
  try {
    const [usedRes, freeRes] = await Promise.all([
      client.safeSubtree(OIDS.ciscoMemoryPoolUsed),
      client.safeSubtree(OIDS.ciscoMemoryPoolFree),
    ]);
    if (usedRes.supported && freeRes.supported) {
      const used = usedRes.varbinds.reduce((sum, vb) => sum + (varbindToNumber(vb) || 0), 0);
      const free = freeRes.varbinds.reduce((sum, vb) => sum + (varbindToNumber(vb) || 0), 0);
      if (used + free > 0) {
        health.memoryUsedMb = Number((used / (1024 * 1024)).toFixed(1));
        health.memoryTotalMb = Number(((used + free) / (1024 * 1024)).toFixed(1));
        health.memoryPercent = Number(((used / (used + free)) * 100).toFixed(1));
      }
    }
  } catch {
    // memory pool MIB optional
  }

  // Try HOST-RESOURCES-MIB hrStorageTable for Flash Storage (and RAM fallback)
  try {
    const [typeRes, descrRes, unitRes, sizeRes, usedRes] = await Promise.all([
      client.safeSubtree(OIDS.hrStorageType),
      client.safeSubtree(OIDS.hrStorageDescr),
      client.safeSubtree(OIDS.hrStorageAllocationUnits),
      client.safeSubtree(OIDS.hrStorageSize),
      client.safeSubtree(OIDS.hrStorageUsed),
    ]);
    if (sizeRes.supported && usedRes.supported) {
      const rows = new Map();
      const ensureRow = (idx) => {
        if (!rows.has(idx)) rows.set(idx, {});
        return rows.get(idx);
      };
      for (const vb of typeRes.varbinds || []) {
        const idx = getSuffixIndex(vb.oid, OIDS.hrStorageType);
        if (idx) ensureRow(idx).type = varbindToString(vb);
      }
      for (const vb of descrRes.varbinds || []) {
        const idx = getSuffixIndex(vb.oid, OIDS.hrStorageDescr);
        if (idx) ensureRow(idx).descr = varbindToString(vb);
      }
      for (const vb of unitRes.varbinds || []) {
        const idx = getSuffixIndex(vb.oid, OIDS.hrStorageAllocationUnits);
        if (idx) ensureRow(idx).unit = varbindToNumber(vb) || 1;
      }
      for (const vb of sizeRes.varbinds || []) {
        const idx = getSuffixIndex(vb.oid, OIDS.hrStorageSize);
        if (idx) ensureRow(idx).size = varbindToNumber(vb);
      }
      for (const vb of usedRes.varbinds || []) {
        const idx = getSuffixIndex(vb.oid, OIDS.hrStorageUsed);
        if (idx) ensureRow(idx).used = varbindToNumber(vb);
      }

      for (const r of rows.values()) {
        if (!r.size || r.size <= 0) continue;
        const totalBytes = r.size * (r.unit || 1);
        const usedBytes = (r.used ?? 0) * (r.unit || 1);
        const isRam = r.type === '1.3.6.1.2.1.25.2.1.2' || /ram|memory/i.test(r.descr || '');
        const isFlash =
          r.type === '1.3.6.1.2.1.25.2.1.4' ||
          r.type === '1.3.6.1.2.1.25.2.1.9' ||
          /flash|disk|storage/i.test(r.descr || '');

        if (isRam && health.memoryPercent === null) {
          health.memoryUsedMb = Number((usedBytes / (1024 * 1024)).toFixed(1));
          health.memoryTotalMb = Number((totalBytes / (1024 * 1024)).toFixed(1));
          health.memoryPercent = Number(((usedBytes / totalBytes) * 100).toFixed(1));
        } else if (isFlash && health.storagePercent === null) {
          health.storageDescr = r.descr || 'flash:';
          health.storageUsedMb = Number((usedBytes / (1024 * 1024)).toFixed(1));
          health.storageTotalMb = Number((totalBytes / (1024 * 1024)).toFixed(1));
          health.storagePercent = Number(((usedBytes / totalBytes) * 100).toFixed(1));
        }
      }
    }
  } catch {
    // HOST-RESOURCES-MIB optional
  }

  return health;
}
