import { OIDS } from './oids.js';
import {
  decodeVarbindValue,
  varbindToMac,
  varbindToNumber,
  varbindToString,
} from './snmpClient.js';

const LLDP_CAPS = [
  { bit: 0x80, name: 'other' },
  { bit: 0x40, name: 'repeater' },
  { bit: 0x20, name: 'bridge' }, // switch
  { bit: 0x10, name: 'wlan_ap' },
  { bit: 0x08, name: 'router' },
  { bit: 0x04, name: 'telephone' },
  { bit: 0x02, name: 'docsis' },
  { bit: 0x01, name: 'station' },
];

function decodeLldpCapabilities(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return [];
  const byte0 = buf[0];
  const caps = [];
  for (const cap of LLDP_CAPS) {
    if ((byte0 & cap.bit) !== 0) caps.push(cap.name);
  }
  return caps;
}

export function inferDeviceTypeFromLldp(caps = [], sysDescr = '') {
  const descr = (sysDescr || '').toLowerCase();
  if (caps.includes('wlan_ap') || descr.includes('access point') || descr.includes('aironet') || descr.includes('meraki mr')) {
    return 'access_point';
  }
  if (caps.includes('router') && !caps.includes('bridge')) return 'router';
  if (caps.includes('bridge') || descr.includes('catalyst') || descr.includes('switch')) return 'switch';
  if (caps.includes('telephone') || descr.includes('ip phone')) return 'phone';
  if (caps.includes('station')) return 'workstation';
  if (descr.includes('linux') || descr.includes('vmware') || descr.includes('esxi') || descr.includes('windows server')) {
    return 'server';
  }
  return 'unknown';
}

/**
 * LLDP remote table OID suffix: <timeMark>.<localPortNum>.<remIndex>
 */
function parseLldpRemSuffix(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const parts = oid
    .slice(prefix.length)
    .split('.')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length < 3) return null;
  const [timeMark, localPortNum, remIndex] = parts;
  return {
    key: `${localPortNum}.${remIndex}`,
    timeMark,
    localPortNum,
    remIndex,
  };
}

function getLastSubId(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const n = Number.parseInt(oid.slice(prefix.length), 10);
  return Number.isFinite(n) ? n : null;
}

export async function pollLldpNeighbors(client, interfaces = []) {
  const [
    locPortIdRes,
    locPortDescRes,
    remChassisSubtypeRes,
    remChassisIdRes,
    remPortIdRes,
    remPortDescRes,
    remSysNameRes,
    remSysDescRes,
    remCapsRes,
    remManAddrRes,
  ] = await Promise.all([
    client.safeSubtree(OIDS.lldpLocPortId),
    client.safeSubtree(OIDS.lldpLocPortDesc),
    client.safeSubtree(OIDS.lldpRemChassisIdSubtype),
    client.safeSubtree(OIDS.lldpRemChassisId),
    client.safeSubtree(OIDS.lldpRemPortId),
    client.safeSubtree(OIDS.lldpRemPortDesc),
    client.safeSubtree(OIDS.lldpRemSysName),
    client.safeSubtree(OIDS.lldpRemSysDesc),
    client.safeSubtree(OIDS.lldpRemSysCapEnabled),
    client.safeSubtree(OIDS.lldpRemManAddrIfSubtype),
  ]);

  if (!remSysNameRes.supported && !remChassisIdRes.supported) {
    return { supported: false, neighbors: [] };
  }

  const locPortNameByNum = new Map();
  for (const vb of locPortIdRes.varbinds || []) {
    const portNum = getLastSubId(vb.oid, OIDS.lldpLocPortId);
    const val = varbindToString(vb);
    if (portNum !== null && val) locPortNameByNum.set(portNum, val);
  }
  for (const vb of locPortDescRes.varbinds || []) {
    const portNum = getLastSubId(vb.oid, OIDS.lldpLocPortDesc);
    const val = varbindToString(vb);
    if (portNum !== null && val && !locPortNameByNum.has(portNum)) {
      locPortNameByNum.set(portNum, val);
    }
  }

  const ifaceByName = new Map(interfaces.map((i) => [i.name.toLowerCase(), i]));
  const ifaceByIfIndex = new Map(interfaces.map((i) => [i.ifIndex, i]));
  const ifaceByPortNum = new Map(
    interfaces.filter((i) => i.portNumber !== null).map((i) => [i.portNumber, i])
  );

  const remMap = new Map();
  const ensureRem = (parsed) => {
    if (!remMap.has(parsed.key)) {
      remMap.set(parsed.key, {
        localPortNum: parsed.localPortNum,
        remIndex: parsed.remIndex,
        chassisIdSubtype: null,
        chassisId: '',
        portId: '',
        portDesc: '',
        sysName: '',
        sysDescr: '',
        capabilities: [],
        managementIp: null,
      });
    }
    return remMap.get(parsed.key);
  };

  for (const vb of remChassisSubtypeRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemChassisIdSubtype);
    if (parsed) ensureRem(parsed).chassisIdSubtype = varbindToNumber(vb);
  }

  for (const vb of remChassisIdRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemChassisId);
    if (!parsed) continue;
    const entry = ensureRem(parsed);
    entry.chassisId = varbindToMac(vb) || varbindToString(vb) || '';
  }

  for (const vb of remPortIdRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemPortId);
    if (!parsed) continue;
    ensureRem(parsed).portId = varbindToMac(vb) || varbindToString(vb) || '';
  }

  for (const vb of remPortDescRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemPortDesc);
    if (!parsed) continue;
    ensureRem(parsed).portDesc = varbindToString(vb) || '';
  }

  for (const vb of remSysNameRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemSysName);
    if (!parsed) continue;
    ensureRem(parsed).sysName = varbindToString(vb) || '';
  }

  for (const vb of remSysDescRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemSysDesc);
    if (!parsed) continue;
    ensureRem(parsed).sysDescr = varbindToString(vb) || '';
  }

  for (const vb of remCapsRes.varbinds || []) {
    const parsed = parseLldpRemSuffix(vb.oid, OIDS.lldpRemSysCapEnabled);
    if (!parsed) continue;
    const raw = decodeVarbindValue(vb);
    ensureRem(parsed).capabilities = decodeLldpCapabilities(raw);
  }

  // lldpRemManAddrTable index: timeMark.localPortNum.remIndex.addrSubtype.addrLen.<addrBytes...>
  for (const vb of remManAddrRes.varbinds || []) {
    const prefix = `${OIDS.lldpRemManAddrIfSubtype}.`;
    if (!vb.oid.startsWith(prefix)) continue;
    const parts = vb.oid
      .slice(prefix.length)
      .split('.')
      .map((p) => Number.parseInt(p, 10));
    if (parts.length >= 9) {
      const [, localPortNum, remIndex, subtype, addrLen, ...addrBytes] = parts;
      const entry = remMap.get(`${localPortNum}.${remIndex}`);
      if (entry && subtype === 1 && addrLen === 4 && addrBytes.length >= 4) {
        entry.managementIp = addrBytes.slice(0, 4).join('.');
      }
    }
  }

  const neighbors = [];
  for (const rem of remMap.values()) {
    const locName = locPortNameByNum.get(rem.localPortNum) || '';
    const iface =
      (locName && ifaceByName.get(locName.toLowerCase())) ||
      ifaceByPortNum.get(rem.localPortNum) ||
      ifaceByIfIndex.get(rem.localPortNum);

    if (!rem.chassisId && !rem.sysName) continue;

    neighbors.push({
      localIfIndex: iface?.ifIndex ?? rem.localPortNum,
      localPortName: iface?.name || locName || `port-${rem.localPortNum}`,
      localPortNumber: iface?.portNumber ?? rem.localPortNum,
      chassisId: rem.chassisId || rem.sysName,
      chassisIdSubtype: rem.chassisIdSubtype,
      portId: rem.portId,
      portDesc: rem.portDesc,
      sysName: rem.sysName || rem.chassisId,
      sysDescr: rem.sysDescr,
      managementIp: rem.managementIp,
      capabilities: rem.capabilities,
      deviceType: inferDeviceTypeFromLldp(rem.capabilities, rem.sysDescr),
      protocol: 'lldp',
      status: 'up',
    });
  }

  return { supported: true, neighbors };
}
