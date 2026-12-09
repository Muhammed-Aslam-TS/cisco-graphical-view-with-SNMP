import { OIDS } from './oids.js';
import { varbindToMac, varbindToNumber, varbindToString } from './snmpClient.js';

const ADMIN_STATUS_MAP = {
  1: 'up',
  2: 'down',
  3: 'testing',
};

const OPER_STATUS_MAP = {
  1: 'up',
  2: 'down',
  3: 'testing',
  4: 'unknown',
  5: 'dormant',
  6: 'notPresent',
  7: 'lowerLayerDown',
};

const DUPLEX_MAP = {
  1: 'unknown',
  2: 'half',
  3: 'full',
};

function getSuffixIndex(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const idx = Number.parseInt(oid.slice(prefix.length), 10);
  return Number.isFinite(idx) ? idx : null;
}

/**
 * Classify Cisco Catalyst 1300 (C1300-24P-4G) and standard Cisco interface names.
 * C1300 typically exposes gi1..gi24 (1G copper), gi25..gi28 or te1..te4 / sfp1..sfp4 (4 SFP uplinks),
 * or gi1/0/1..gi1/0/28.
 */
export function classifyInterface(name, descr, ifType) {
  const raw = (name || descr || '').trim();
  const lower = raw.toLowerCase();

  if (lower.startsWith('vl') || lower.includes('vlan')) {
    return { portType: 'vlan', portNumber: null, isPhysical: false };
  }
  if (lower.startsWith('lo') || lower.includes('loopback')) {
    return { portType: 'loopback', portNumber: null, isPhysical: false };
  }
  if (lower.startsWith('po') || lower.includes('port-channel') || lower.includes('lag')) {
    return { portType: 'lag', portNumber: null, isPhysical: false };
  }

  // Match SFP explicitly (e.g., sfp1..4, te1..4, tengigabitethernet1/0/1..4, gi25..28)
  const sfpMatch = raw.match(/^(?:sfp|te|tengigabitethernet|xg)(?:1\/0\/)?(\d+)$/i);
  if (sfpMatch) {
    const n = Number.parseInt(sfpMatch[1], 10);
    return {
      portType: 'sfp',
      portNumber: n <= 4 ? 24 + n : n,
      isPhysical: true,
    };
  }

  // Match GigabitEthernet or gi1..gi28 or gi1/0/1..gi1/0/28
  const giMatch = raw.match(/^(?:gi|gigabitethernet|fa|fastethernet|eth)(?:\d+\/\d+\/)?(\d+)$/i);
  if (giMatch) {
    const n = Number.parseInt(giMatch[1], 10);
    if (n >= 1 && n <= 24) {
      return { portType: 'ethernet', portNumber: n, isPhysical: true };
    }
    if (n >= 25 && n <= 28) {
      return { portType: 'sfp', portNumber: n, isPhysical: true };
    }
    return { portType: 'ethernet', portNumber: n, isPhysical: true };
  }

  // ifType 6 = ethernetCsmacd, 117 = gigabitEthernet
  if (ifType === 6 || ifType === 117) {
    const numMatch = raw.match(/(\d+)$/);
    const n = numMatch ? Number.parseInt(numMatch[1], 10) : null;
    if (n && n >= 25 && n <= 28) {
      return { portType: 'sfp', portNumber: n, isPhysical: true };
    }
    return { portType: 'ethernet', portNumber: n, isPhysical: Boolean(n) };
  }

  return { portType: 'other', portNumber: null, isPhysical: false };
}

export function computeLedState({ adminStatus, operStatus, hasErrorWarning = false, hasPoeFault = false }) {
  if (adminStatus === 'down') return 'grey';
  if (hasPoeFault || (operStatus === 'up' && hasErrorWarning)) return 'amber';
  if (operStatus === 'up') return 'green';
  if (operStatus === 'testing' || operStatus === 'dormant') return 'amber';
  if (adminStatus === 'up' && (operStatus === 'down' || operStatus === 'lowerLayerDown')) return 'red';
  return 'grey';
}

export async function pollInterfaces(client) {
  const [
    descrRes,
    typeRes,
    mtuRes,
    speedRes,
    macRes,
    adminRes,
    operRes,
    lastChangeRes,
    inErrRes,
    outErrRes,
    inDiscRes,
    outDiscRes,
    nameRes,
    highSpeedRes,
    aliasRes,
    duplexRes,
    ipAddrIfIndexRes,
  ] = await Promise.all([
    client.safeSubtree(OIDS.ifDescr),
    client.safeSubtree(OIDS.ifType),
    client.safeSubtree(OIDS.ifMtu),
    client.safeSubtree(OIDS.ifSpeed),
    client.safeSubtree(OIDS.ifPhysAddress),
    client.safeSubtree(OIDS.ifAdminStatus),
    client.safeSubtree(OIDS.ifOperStatus),
    client.safeSubtree(OIDS.ifLastChange),
    client.safeSubtree(OIDS.ifInErrors),
    client.safeSubtree(OIDS.ifOutErrors),
    client.safeSubtree(OIDS.ifInDiscards),
    client.safeSubtree(OIDS.ifOutDiscards),
    client.safeSubtree(OIDS.ifName),
    client.safeSubtree(OIDS.ifHighSpeed),
    client.safeSubtree(OIDS.ifAlias),
    client.safeSubtree(OIDS.dot3StatsDuplexStatus),
    client.safeSubtree(OIDS.ipAdEntIfIndex),
  ]);

  const mapByIdx = new Map();
  const ensure = (idx) => {
    if (!mapByIdx.has(idx)) {
      mapByIdx.set(idx, { ifIndex: idx });
    }
    return mapByIdx.get(idx);
  };

  const applySubtree = (res, baseOid, field, parser) => {
    for (const vb of res.varbinds || []) {
      const idx = getSuffixIndex(vb.oid, baseOid);
      if (idx === null) continue;
      ensure(idx)[field] = parser(vb);
    }
  };

  applySubtree(descrRes, OIDS.ifDescr, 'descr', varbindToString);
  applySubtree(typeRes, OIDS.ifType, 'ifType', varbindToNumber);
  applySubtree(mtuRes, OIDS.ifMtu, 'mtu', varbindToNumber);
  applySubtree(speedRes, OIDS.ifSpeed, 'ifSpeedRaw', varbindToNumber);
  applySubtree(macRes, OIDS.ifPhysAddress, 'macAddress', varbindToMac);
  applySubtree(adminRes, OIDS.ifAdminStatus, 'adminStatusCode', varbindToNumber);
  applySubtree(operRes, OIDS.ifOperStatus, 'operStatusCode', varbindToNumber);
  applySubtree(lastChangeRes, OIDS.ifLastChange, 'lastChangeTicks', varbindToNumber);
  applySubtree(inErrRes, OIDS.ifInErrors, 'inErrors', varbindToNumber);
  applySubtree(outErrRes, OIDS.ifOutErrors, 'outErrors', varbindToNumber);
  applySubtree(inDiscRes, OIDS.ifInDiscards, 'inDiscards', varbindToNumber);
  applySubtree(outDiscRes, OIDS.ifOutDiscards, 'outDiscards', varbindToNumber);
  applySubtree(nameRes, OIDS.ifName, 'ifName', varbindToString);
  applySubtree(highSpeedRes, OIDS.ifHighSpeed, 'highSpeedMbps', varbindToNumber);
  applySubtree(aliasRes, OIDS.ifAlias, 'alias', varbindToString);
  applySubtree(duplexRes, OIDS.dot3StatsDuplexStatus, 'duplexCode', varbindToNumber);

  // Map IP-MIB ipAdEntIfIndex (.1.3.6.1.2.1.4.20.1.2.<a.b.c.d> -> ifIndex)
  const ipByIfIndex = new Map();
  const ipPrefix = `${OIDS.ipAdEntIfIndex}.`;
  for (const vb of ipAddrIfIndexRes.varbinds || []) {
    if (!vb.oid.startsWith(ipPrefix)) continue;
    const ip = vb.oid.slice(ipPrefix.length);
    const ifIdx = varbindToNumber(vb);
    if (ifIdx !== null && /^\d+\.\d+\.\d+\.\d+$/.test(ip) && !ipByIfIndex.has(ifIdx)) {
      ipByIfIndex.set(ifIdx, ip);
    }
  }

  const interfaces = [];
  for (const item of mapByIdx.values()) {
    const name = item.ifName || item.descr || `if-${item.ifIndex}`;
    const descr = item.descr || name;
    const { portType, portNumber, isPhysical } = classifyInterface(name, descr, item.ifType);
    const adminStatus = ADMIN_STATUS_MAP[item.adminStatusCode] || 'unknown';
    const operStatus = OPER_STATUS_MAP[item.operStatusCode] || 'unknown';
    const highSpeedBps =
      item.highSpeedMbps !== null && item.highSpeedMbps !== undefined && item.highSpeedMbps > 0
        ? item.highSpeedMbps * 1_000_000
        : null;
    const speedBps = highSpeedBps ?? item.ifSpeedRaw ?? 0;
    const duplex = duplexRes.supported ? DUPLEX_MAP[item.duplexCode] || 'unknown' : 'unsupported';

    interfaces.push({
      ifIndex: item.ifIndex,
      name,
      descr,
      alias: item.alias || '',
      ifType: item.ifType ?? null,
      portType,
      portNumber,
      isPhysical,
      adminStatus,
      operStatus,
      ledState: computeLedState({ adminStatus, operStatus }),
      speedBps,
      highSpeedMbps: item.highSpeedMbps ?? null,
      duplex,
      mtu: item.mtu ?? null,
      macAddress: item.macAddress || null,
      interfaceIp: ipByIfIndex.get(item.ifIndex) || null,
      inErrors: item.inErrors ?? 0,
      outErrors: item.outErrors ?? 0,
      inDiscards: item.inDiscards ?? 0,
      outDiscards: item.outDiscards ?? 0,
      lastChangeTicks: item.lastChangeTicks ?? null,
    });
  }

  interfaces.sort((a, b) => {
    if (a.isPhysical !== b.isPhysical) return a.isPhysical ? -1 : 1;
    if (a.portNumber !== null && b.portNumber !== null) return a.portNumber - b.portNumber;
    return a.ifIndex - b.ifIndex;
  });

  return {
    interfaces,
    hasIfXTable: nameRes.supported,
  };
}
