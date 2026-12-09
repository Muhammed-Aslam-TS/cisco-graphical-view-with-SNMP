import { OIDS } from './oids.js';
import { varbindToNumber } from './snmpClient.js';

const COUNTER32_MAX = 4294967296; // 2^32

function getSuffixIndex(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const idx = Number.parseInt(oid.slice(prefix.length), 10);
  return Number.isFinite(idx) ? idx : null;
}

/**
 * Compute byte delta safely accounting for 32-bit counter rollover or counter reset.
 */
export function computeCounterDelta(prevValue, currValue, is64Bit) {
  if (prevValue === null || prevValue === undefined || currValue === null || currValue === undefined) {
    return 0;
  }
  if (currValue >= prevValue) {
    return currValue - prevValue;
  }
  // 32-bit counter rollover
  if (!is64Bit && prevValue <= COUNTER32_MAX) {
    return COUNTER32_MAX - prevValue + currValue;
  }
  // Counter reset (e.g. switch reboot / clear counters)
  return 0;
}

export async function pollTrafficCounters(client, prefer64Bit = true) {
  const timestamp = new Date();
  let use64Bit = false;
  let inRes = { supported: false, varbinds: [] };
  let outRes = { supported: false, varbinds: [] };

  if (prefer64Bit) {
    [inRes, outRes] = await Promise.all([
      client.safeSubtree(OIDS.ifHCInOctets),
      client.safeSubtree(OIDS.ifHCOutOctets),
    ]);
    use64Bit = inRes.supported && outRes.supported;
  }

  if (!use64Bit) {
    [inRes, outRes] = await Promise.all([
      client.safeSubtree(OIDS.ifInOctets),
      client.safeSubtree(OIDS.ifOutOctets),
    ]);
  }

  const [inErrRes, outErrRes] = await Promise.all([
    client.safeSubtree(OIDS.ifInErrors),
    client.safeSubtree(OIDS.ifOutErrors),
  ]);

  const byIdx = new Map();
  const ensure = (idx) => {
    if (!byIdx.has(idx)) {
      byIdx.set(idx, {
        ifIndex: idx,
        inOctets: null,
        outOctets: null,
        inErrors: 0,
        outErrors: 0,
        is64BitCounter: use64Bit,
        timestamp,
      });
    }
    return byIdx.get(idx);
  };

  const inBase = use64Bit ? OIDS.ifHCInOctets : OIDS.ifInOctets;
  const outBase = use64Bit ? OIDS.ifHCOutOctets : OIDS.ifOutOctets;

  for (const vb of inRes.varbinds || []) {
    const idx = getSuffixIndex(vb.oid, inBase);
    if (idx !== null) ensure(idx).inOctets = varbindToNumber(vb);
  }
  for (const vb of outRes.varbinds || []) {
    const idx = getSuffixIndex(vb.oid, outBase);
    if (idx !== null) ensure(idx).outOctets = varbindToNumber(vb);
  }
  for (const vb of inErrRes.varbinds || []) {
    const idx = getSuffixIndex(vb.oid, OIDS.ifInErrors);
    if (idx !== null) ensure(idx).inErrors = varbindToNumber(vb) ?? 0;
  }
  for (const vb of outErrRes.varbinds || []) {
    const idx = getSuffixIndex(vb.oid, OIDS.ifOutErrors);
    if (idx !== null) ensure(idx).outErrors = varbindToNumber(vb) ?? 0;
  }

  return {
    timestamp,
    is64BitCounter: use64Bit,
    countersByIfIndex: byIdx,
  };
}

export function calculateTrafficRates(prevIface, sample) {
  if (!prevIface || !prevIface.lastCounterTimestamp) {
    return {
      inOctetsDelta: 0,
      outOctetsDelta: 0,
      inErrorsDelta: 0,
      outErrorsDelta: 0,
      inBps: 0,
      outBps: 0,
      hasTrafficActivity: false,
    };
  }

  const elapsedMs = sample.timestamp.getTime() - new Date(prevIface.lastCounterTimestamp).getTime();
  if (elapsedMs <= 0) {
    return {
      inOctetsDelta: 0,
      outOctetsDelta: 0,
      inErrorsDelta: 0,
      outErrorsDelta: 0,
      inBps: 0,
      outBps: 0,
      hasTrafficActivity: false,
    };
  }

  const elapsedSec = elapsedMs / 1000;
  const inOctetsDelta = computeCounterDelta(
    prevIface.inOctets,
    sample.inOctets,
    sample.is64BitCounter
  );
  const outOctetsDelta = computeCounterDelta(
    prevIface.outOctets,
    sample.outOctets,
    sample.is64BitCounter
  );
  const inErrorsDelta = Math.max(0, (sample.inErrors ?? 0) - (prevIface.inErrors ?? 0));
  const outErrorsDelta = Math.max(0, (sample.outErrors ?? 0) - (prevIface.outErrors ?? 0));

  const inBps = Math.round((inOctetsDelta * 8) / elapsedSec);
  const outBps = Math.round((outOctetsDelta * 8) / elapsedSec);

  return {
    inOctetsDelta,
    outOctetsDelta,
    inErrorsDelta,
    outErrorsDelta,
    inBps,
    outBps,
    hasTrafficActivity: inOctetsDelta > 0 || outOctetsDelta > 0,
  };
}
