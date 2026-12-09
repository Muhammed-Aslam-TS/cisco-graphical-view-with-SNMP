import { OIDS } from './oids.js';
import { varbindToMac, varbindToNumber, varbindToString } from './snmpClient.js';

function parseMacFromOidSuffix(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const parts = oid
    .slice(prefix.length)
    .split('.')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length < 6) return null;
  const macBytes = parts.slice(-6);
  if (macBytes.some((b) => !Number.isFinite(b) || b < 0 || b > 255)) return null;
  return macBytes.map((b) => b.toString(16).padStart(2, '0')).join(':');
}

function parseQBridgeMacAndVlan(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const parts = oid
    .slice(prefix.length)
    .split('.')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length < 7) return null;
  const vlanId = parts[0];
  const macBytes = parts.slice(-6);
  if (macBytes.some((b) => !Number.isFinite(b) || b < 0 || b > 255)) return null;
  const macAddress = macBytes.map((b) => b.toString(16).padStart(2, '0')).join(':');
  return { vlanId, macAddress };
}

function getLastSubId(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const n = Number.parseInt(oid.slice(prefix.length).split('.').pop(), 10);
  return Number.isFinite(n) ? n : null;
}

export async function pollMacAndArpTables(client, interfaces = []) {
  const [bridgePortMapRes, qFdbRes, bridgeFdbPortRes, arpMacRes, arpIpRes] = await Promise.all([
    client.safeSubtree(OIDS.dot1dBasePortIfIndex),
    client.safeSubtree(OIDS.dot1qTpFdbPort),
    client.safeSubtree(OIDS.dot1dTpFdbPort),
    client.safeSubtree(OIDS.ipNetToMediaPhysAddress),
    client.safeSubtree(OIDS.ipNetToMediaNetAddress),
  ]);

  const bridgePortToIfIndex = new Map();
  for (const vb of bridgePortMapRes.varbinds || []) {
    const bp = getLastSubId(vb.oid, OIDS.dot1dBasePortIfIndex);
    const ifIdx = varbindToNumber(vb);
    if (bp !== null && ifIdx !== null) {
      bridgePortToIfIndex.set(bp, ifIdx);
    }
  }

  // ARP map: MAC -> IP
  const ipByMac = new Map();
  const arpIpBySuffix = new Map();
  for (const vb of arpIpRes.varbinds || []) {
    const suffix = vb.oid.slice(OIDS.ipNetToMediaNetAddress.length + 1);
    const ip = varbindToString(vb);
    if (ip) arpIpBySuffix.set(suffix, ip);
  }
  for (const vb of arpMacRes.varbinds || []) {
    const suffix = vb.oid.slice(OIDS.ipNetToMediaPhysAddress.length + 1);
    const mac = varbindToMac(vb);
    if (!mac) continue;
    const parts = suffix.split('.');
    const fallbackIp = parts.length >= 4 ? parts.slice(-4).join('.') : null;
    const ip = arpIpBySuffix.get(suffix) || fallbackIp;
    if (ip && !ipByMac.has(mac)) {
      ipByMac.set(mac, ip);
    }
  }

  const ifaceByIfIndex = new Map(interfaces.map((i) => [i.ifIndex, i]));
  const entries = [];
  const seen = new Set();

  if (qFdbRes.supported) {
    for (const vb of qFdbRes.varbinds || []) {
      const parsed = parseQBridgeMacAndVlan(vb.oid, OIDS.dot1qTpFdbPort);
      const bridgePort = varbindToNumber(vb);
      if (!parsed || !bridgePort) continue;
      const ifIndex = bridgePortToIfIndex.get(bridgePort) ?? bridgePort;
      const iface = ifaceByIfIndex.get(ifIndex);
      if (iface && iface.macAddress && iface.macAddress.toLowerCase() === parsed.macAddress) continue;

      const key = `${parsed.macAddress}:${parsed.vlanId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      entries.push({
        macAddress: parsed.macAddress,
        ipAddress: ipByMac.get(parsed.macAddress) || null,
        vlanId: parsed.vlanId,
        ifIndex,
        interfaceName: iface?.name || `if-${ifIndex}`,
        portNumber: iface?.portNumber ?? null,
        source: ipByMac.has(parsed.macAddress) ? 'combined' : 'mac_table',
        confidence: 'direct',
      });
    }
  } else if (bridgeFdbPortRes.supported) {
    for (const vb of bridgeFdbPortRes.varbinds || []) {
      const macAddress = parseMacFromOidSuffix(vb.oid, OIDS.dot1dTpFdbPort);
      const bridgePort = varbindToNumber(vb);
      if (!macAddress || !bridgePort) continue;
      const ifIndex = bridgePortToIfIndex.get(bridgePort) ?? bridgePort;
      const iface = ifaceByIfIndex.get(ifIndex);
      if (iface && iface.macAddress && iface.macAddress.toLowerCase() === macAddress) continue;

      const vlanId = iface?.vlanId ?? 1;
      const key = `${macAddress}:${vlanId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      entries.push({
        macAddress,
        ipAddress: ipByMac.get(macAddress) || null,
        vlanId,
        ifIndex,
        interfaceName: iface?.name || `if-${ifIndex}`,
        portNumber: iface?.portNumber ?? null,
        source: ipByMac.has(macAddress) ? 'combined' : 'mac_table',
        confidence: 'direct',
      });
    }
  }

  return {
    supported: qFdbRes.supported || bridgeFdbPortRes.supported,
    arpSupported: arpMacRes.supported,
    entries,
    ipByMac,
  };
}
