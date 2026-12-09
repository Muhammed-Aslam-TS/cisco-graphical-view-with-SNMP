/**
 * Attach real discovered IP addresses, MAC addresses, and LLDP hostnames
 * from NetworkDevice and NetworkNeighbor records onto interface objects.
 * Never fabricates IPs for ports without learned ARP/LLDP evidence.
 */
export function enrichPortsWithDiscovery(ports = [], devices = [], neighbors = []) {
  const byKey = new Map();

  const ensure = (switchId, ifIndex) => {
    const key = `${String(switchId)}:${ifIndex}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        ips: new Set(),
        macs: new Set(),
        hostnames: new Set(),
        endpoints: [],
      });
    }
    return byKey.get(key);
  };

  for (const n of neighbors) {
    if (n.status && n.status !== 'up') continue;
    if (n.localIfIndex === null || n.localIfIndex === undefined) continue;
    const bucket = ensure(n.switchId, n.localIfIndex);
    if (n.managementIp) bucket.ips.add(n.managementIp);
    if (n.sysName) bucket.hostnames.add(n.sysName);
    bucket.endpoints.push({
      hostname: n.sysName || null,
      ipAddress: n.managementIp || null,
      macAddress: n.chassisId || null,
      source: 'lldp',
    });
  }

  for (const d of devices) {
    if (d.ifIndex === null || d.ifIndex === undefined) continue;
    const bucket = ensure(d.switchId, d.ifIndex);
    if (d.ipAddress) bucket.ips.add(d.ipAddress);
    if (d.macAddress) bucket.macs.add(d.macAddress);
    if (d.hostname) bucket.hostnames.add(d.hostname);
    if (d.ipAddress || d.macAddress) {
      bucket.endpoints.push({
        hostname: d.hostname || null,
        ipAddress: d.ipAddress || null,
        macAddress: d.macAddress || null,
        source: d.source || 'mac_table',
      });
    }
  }

  return ports.map((port) => {
    if (port.operStatus !== 'up') {
      return {
        ...port,
        connectedIps: [],
        connectedMacs: [],
        connectedHostnames: [],
        connectedIp: null,
      };
    }
    const bucket = byKey.get(`${String(port.switchId)}:${port.ifIndex}`);
    if (!bucket) {
      return {
        ...port,
        connectedIps: [],
        connectedMacs: [],
        connectedHostnames: [],
        connectedIp: null,
      };
    }
    const connectedIps = Array.from(bucket.ips);
    const connectedMacs = Array.from(bucket.macs);
    const connectedHostnames = Array.from(bucket.hostnames);
    return {
      ...port,
      connectedIps,
      connectedMacs,
      connectedHostnames,
      connectedIp: connectedIps[0] || null,
    };
  });
}
