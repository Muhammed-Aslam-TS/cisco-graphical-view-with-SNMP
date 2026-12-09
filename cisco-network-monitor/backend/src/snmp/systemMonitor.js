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

export async function pollSystemHealth(client) {
  const health = {
    cpuPercent: null,
    memoryPercent: null,
    temperatureC: null,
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
        health.memoryPercent = Number(((used / (used + free)) * 100).toFixed(1));
      }
    }
  } catch {
    // memory pool MIB optional
  }

  return health;
}
