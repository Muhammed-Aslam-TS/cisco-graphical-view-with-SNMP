import { OIDS } from './oids.js';
import { varbindToNumber } from './snmpClient.js';

const POE_DETECTION_STATUS = {
  1: 'disabled',
  2: 'searching',
  3: 'deliveringPower',
  4: 'fault',
  5: 'test',
  6: 'otherFault',
};

const POE_POWER_CLASS = {
  1: 'class0',
  2: 'class1',
  3: 'class2',
  4: 'class3',
  5: 'class4',
};

function getSuffixParts(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  return oid
    .slice(prefix.length)
    .split('.')
    .map((p) => Number.parseInt(p, 10))
    .filter((n) => Number.isFinite(n));
}

/**
 * Poll standard POWER-ETHERNET-MIB plus Cisco SMB / Catalyst 1300 per-port PoE power OIDs.
 * Never fabricates wattage values when OIDs are unsupported.
 */
export async function pollPoe(client, interfaces = []) {
  const [
    mainBudgetRes,
    mainOperRes,
    mainConsumedRes,
    portAdminRes,
    portDetectRes,
    portClassRes,
    rlPowerOutRes,
    rlPowerLimitRes,
    cpeConsumedRes,
    cpeAllocatedRes,
  ] = await Promise.all([
    client.safeSubtree(OIDS.pethMainPsePower),
    client.safeSubtree(OIDS.pethMainPseOperStatus),
    client.safeSubtree(OIDS.pethMainPseConsumptionPower),
    client.safeSubtree(OIDS.pethPsePortAdminEnable),
    client.safeSubtree(OIDS.pethPsePortDetectionStatus),
    client.safeSubtree(OIDS.pethPsePortPowerClassifications),
    client.safeSubtree(OIDS.rlPethPsePortOutputPower),
    client.safeSubtree(OIDS.rlPethPsePortPowerLimit),
    client.safeSubtree(OIDS.cpeExtPsePortPwrConsumption),
    client.safeSubtree(OIDS.cpeExtPsePortPwrAllocated),
  ]);

  const supported =
    mainBudgetRes.supported ||
    mainConsumedRes.supported ||
    portDetectRes.supported ||
    rlPowerOutRes.supported ||
    cpeConsumedRes.supported;

  if (!supported) {
    return {
      supported: false,
      summary: {
        poeBudgetWatts: null,
        poeAllocatedWatts: null,
        poeConsumedWatts: null,
        poeAvailableWatts: null,
        poeStatus: 'unsupported',
      },
      perPortByIndex: new Map(),
    };
  }

  let poeBudgetWatts = null;
  let poeConsumedWatts = null;

  for (const vb of mainBudgetRes.varbinds || []) {
    const val = varbindToNumber(vb);
    if (val !== null) poeBudgetWatts = (poeBudgetWatts ?? 0) + val;
  }
  for (const vb of mainConsumedRes.varbinds || []) {
    const val = varbindToNumber(vb);
    if (val !== null) poeConsumedWatts = (poeConsumedWatts ?? 0) + val;
  }

  const mainStatusCode = mainOperRes.varbinds?.[0] ? varbindToNumber(mainOperRes.varbinds[0]) : null;
  const poeStatus = mainStatusCode === 1 ? 'on' : mainStatusCode === 2 ? 'off' : mainStatusCode === 3 ? 'faulty' : 'available';

  // Map physical ethernet port numbers (1..24) to ifIndex for group.port PoE OIDs
  const ifIndexByPortNumber = new Map();
  for (const iface of interfaces) {
    if (iface.isPhysical && iface.portNumber !== null) {
      ifIndexByPortNumber.set(iface.portNumber, iface.ifIndex);
    }
  }

  const perPort = new Map();
  const ensurePort = (key) => {
    if (!perPort.has(key)) {
      perPort.set(key, {
        supported: true,
        adminEnabled: null,
        detectionStatus: 'unknown',
        powerClass: null,
        allocatedWatts: null,
        consumedWatts: null,
        faultDescription: null,
      });
    }
    return perPort.get(key);
  };

  // pethPsePort* is indexed by <groupIndex>.<portIndex>
  const resolveIfIndexFromGroupPort = (parts) => {
    if (!parts || parts.length === 0) return null;
    const portIndex = parts[parts.length - 1];
    return ifIndexByPortNumber.get(portIndex) ?? portIndex;
  };

  for (const vb of portAdminRes.varbinds || []) {
    const idx = resolveIfIndexFromGroupPort(getSuffixParts(vb.oid, OIDS.pethPsePortAdminEnable));
    if (idx === null) continue;
    const val = varbindToNumber(vb);
    ensurePort(idx).adminEnabled = val === 1;
  }

  for (const vb of portDetectRes.varbinds || []) {
    const idx = resolveIfIndexFromGroupPort(getSuffixParts(vb.oid, OIDS.pethPsePortDetectionStatus));
    if (idx === null) continue;
    const val = varbindToNumber(vb);
    const status = POE_DETECTION_STATUS[val] || 'unknown';
    const entry = ensurePort(idx);
    entry.detectionStatus = status;
    if (status === 'fault' || status === 'otherFault') {
      entry.faultDescription = `PoE port reported ${status}`;
    }
  }

  for (const vb of portClassRes.varbinds || []) {
    const idx = resolveIfIndexFromGroupPort(
      getSuffixParts(vb.oid, OIDS.pethPsePortPowerClassifications)
    );
    if (idx === null) continue;
    const val = varbindToNumber(vb);
    ensurePort(idx).powerClass = POE_POWER_CLASS[val] || null;
  }

  // Per-port milliwatt counters (Cisco SMB rlPeth / Cisco Ext MIB)
  const applyMilliwatts = (res, baseOid, field) => {
    for (const vb of res.varbinds || []) {
      const parts = getSuffixParts(vb.oid, baseOid);
      if (!parts || !parts.length) continue;
      // Cisco rlPeth is indexed by ifIndex or group.port; check ifIndex first
      const rawIdx = parts[parts.length - 1];
      const ifIndex = interfaces.some((i) => i.ifIndex === rawIdx)
        ? rawIdx
        : ifIndexByPortNumber.get(rawIdx) ?? rawIdx;
      const mw = varbindToNumber(vb);
      if (mw !== null && mw >= 0) {
        ensurePort(ifIndex)[field] = Number((mw / 1000).toFixed(2));
      }
    }
  };

  if (rlPowerOutRes.supported) applyMilliwatts(rlPowerOutRes, OIDS.rlPethPsePortOutputPower, 'consumedWatts');
  if (rlPowerLimitRes.supported) applyMilliwatts(rlPowerLimitRes, OIDS.rlPethPsePortPowerLimit, 'allocatedWatts');
  if (cpeConsumedRes.supported) applyMilliwatts(cpeConsumedRes, OIDS.cpeExtPsePortPwrConsumption, 'consumedWatts');
  if (cpeAllocatedRes.supported) applyMilliwatts(cpeAllocatedRes, OIDS.cpeExtPsePortPwrAllocated, 'allocatedWatts');

  let totalAllocated = null;
  let sumPortConsumed = 0;
  let hasPortConsumed = false;
  for (const p of perPort.values()) {
    if (p.allocatedWatts !== null) {
      totalAllocated = Number(((totalAllocated ?? 0) + p.allocatedWatts).toFixed(2));
    }
    if (p.consumedWatts !== null) {
      sumPortConsumed += p.consumedWatts;
      hasPortConsumed = true;
    }
  }

  if (poeConsumedWatts === null && hasPortConsumed) {
    poeConsumedWatts = Number(sumPortConsumed.toFixed(2));
  }

  const poeAvailableWatts =
    poeBudgetWatts !== null && poeConsumedWatts !== null
      ? Number(Math.max(0, poeBudgetWatts - poeConsumedWatts).toFixed(2))
      : null;

  return {
    supported: true,
    summary: {
      poeBudgetWatts,
      poeAllocatedWatts: totalAllocated,
      poeConsumedWatts,
      poeAvailableWatts,
      poeStatus,
    },
    perPortByIndex: perPort,
  };
}
