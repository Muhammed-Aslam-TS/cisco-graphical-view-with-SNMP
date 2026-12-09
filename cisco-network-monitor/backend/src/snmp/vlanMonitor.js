import { OIDS } from './oids.js';
import {
  decodePortListBitmask,
  decodeVarbindValue,
  varbindToNumber,
  varbindToString,
} from './snmpClient.js';

function getLastSubId(oid, baseOid) {
  const prefix = `${baseOid}.`;
  if (!oid.startsWith(prefix)) return null;
  const parts = oid.slice(prefix.length).split('.');
  const last = Number.parseInt(parts[parts.length - 1], 10);
  return Number.isFinite(last) ? last : null;
}

const VLAN_ROW_STATUS = {
  1: 'active',
  2: 'notInService',
  3: 'notReady',
};

export async function pollVlans(client, interfaces = []) {
  const [
    bridgePortMapRes,
    vlanNameRes,
    staticEgressRes,
    staticUntaggedRes,
    currentEgressRes,
    currentUntaggedRes,
    rowStatusRes,
    pvidRes,
  ] = await Promise.all([
    client.safeSubtree(OIDS.dot1dBasePortIfIndex),
    client.safeSubtree(OIDS.dot1qVlanStaticName),
    client.safeSubtree(OIDS.dot1qVlanStaticEgressPorts),
    client.safeSubtree(OIDS.dot1qVlanStaticUntaggedPorts),
    client.safeSubtree(OIDS.dot1qVlanCurrentEgressPorts),
    client.safeSubtree(OIDS.dot1qVlanCurrentUntaggedPorts),
    client.safeSubtree(OIDS.dot1qVlanStaticRowStatus),
    client.safeSubtree(OIDS.dot1qPvid),
  ]);

  if (!vlanNameRes.supported && !currentEgressRes.supported && !pvidRes.supported) {
    return { supported: false, vlans: [], pvidByIfIndex: new Map() };
  }

  // Map bridge port number -> ifIndex
  const bridgePortToIfIndex = new Map();
  for (const vb of bridgePortMapRes.varbinds || []) {
    const bridgePort = getLastSubId(vb.oid, OIDS.dot1dBasePortIfIndex);
    const ifIndex = varbindToNumber(vb);
    if (bridgePort !== null && ifIndex !== null) {
      bridgePortToIfIndex.set(bridgePort, ifIndex);
    }
  }

  const ifaceByIfIndex = new Map(interfaces.map((i) => [i.ifIndex, i]));
  const pvidByIfIndex = new Map();
  for (const vb of pvidRes.varbinds || []) {
    const bridgePort = getLastSubId(vb.oid, OIDS.dot1qPvid);
    const vlanId = varbindToNumber(vb);
    if (bridgePort !== null && vlanId !== null) {
      const ifIndex = bridgePortToIfIndex.get(bridgePort) ?? bridgePort;
      pvidByIfIndex.set(ifIndex, vlanId);
    }
  }

  const vlansMap = new Map();
  const ensureVlan = (vlanId) => {
    if (!vlansMap.has(vlanId)) {
      vlansMap.set(vlanId, {
        vlanId,
        name: `VLAN ${vlanId}`,
        status: 'active',
        sourceMib: 'Q-BRIDGE-MIB',
        untaggedIfIndices: [],
        taggedIfIndices: [],
        untaggedPorts: [],
        taggedPorts: [],
      });
    }
    return vlansMap.get(vlanId);
  };

  for (const vb of vlanNameRes.varbinds || []) {
    const vlanId = getLastSubId(vb.oid, OIDS.dot1qVlanStaticName);
    if (vlanId === null) continue;
    const name = varbindToString(vb);
    if (name) ensureVlan(vlanId).name = name;
  }

  for (const vb of rowStatusRes.varbinds || []) {
    const vlanId = getLastSubId(vb.oid, OIDS.dot1qVlanStaticRowStatus);
    if (vlanId === null) continue;
    const code = varbindToNumber(vb);
    ensureVlan(vlanId).status = VLAN_ROW_STATUS[code] === 'active' ? 'active' : 'other';
  }

  const egressRes = staticEgressRes.supported ? staticEgressRes : currentEgressRes;
  const untaggedRes = staticUntaggedRes.supported ? staticUntaggedRes : currentUntaggedRes;
  const egressBase = staticEgressRes.supported
    ? OIDS.dot1qVlanStaticEgressPorts
    : OIDS.dot1qVlanCurrentEgressPorts;
  const untaggedBase = staticUntaggedRes.supported
    ? OIDS.dot1qVlanStaticUntaggedPorts
    : OIDS.dot1qVlanCurrentUntaggedPorts;

  const egressMap = new Map();
  for (const vb of egressRes.varbinds || []) {
    const vlanId = getLastSubId(vb.oid, egressBase);
    if (vlanId === null) continue;
    const val = decodeVarbindValue(vb);
    egressMap.set(vlanId, decodePortListBitmask(val));
  }

  const untaggedMap = new Map();
  for (const vb of untaggedRes.varbinds || []) {
    const vlanId = getLastSubId(vb.oid, untaggedBase);
    if (vlanId === null) continue;
    const val = decodeVarbindValue(vb);
    untaggedMap.set(vlanId, decodePortListBitmask(val));
  }

  for (const [vlanId, egressBridgePorts] of egressMap.entries()) {
    const vlan = ensureVlan(vlanId);
    const untaggedSet = new Set(untaggedMap.get(vlanId) || []);

    for (const bp of egressBridgePorts) {
      const ifIndex = bridgePortToIfIndex.get(bp) ?? bp;
      const iface = ifaceByIfIndex.get(ifIndex);
      if (untaggedSet.has(bp)) {
        vlan.untaggedIfIndices.push(ifIndex);
        if (iface?.portNumber) vlan.untaggedPorts.push(iface.portNumber);
      } else {
        vlan.taggedIfIndices.push(ifIndex);
        if (iface?.portNumber) vlan.taggedPorts.push(iface.portNumber);
      }
    }

    vlan.untaggedPorts.sort((a, b) => a - b);
    vlan.taggedPorts.sort((a, b) => a - b);
  }

  const vlans = Array.from(vlansMap.values()).sort((a, b) => a.vlanId - b.vlanId);
  return { supported: true, vlans, pvidByIfIndex };
}
