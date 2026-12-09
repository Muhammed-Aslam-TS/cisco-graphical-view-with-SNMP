import { NetworkDevice } from '../models/NetworkDevice.js';
import { NetworkNeighbor } from '../models/NetworkNeighbor.js';

const OUI_VENDOR_MAP = {
  '00:00:0c': 'Cisco Systems',
  '00:1a:a1': 'Cisco Systems',
  '00:26:cb': 'Cisco Systems',
  '2c:31:24': 'Cisco Systems',
  '38:20:56': 'Cisco Systems',
  '70:69:5a': 'Cisco Systems',
  'bc:16:65': 'Cisco Systems',
  'f4:cf:e2': 'Cisco Systems',
  '18:e8:29': 'Ubiquiti',
  '24:5a:4c': 'Ubiquiti',
  '74:83:c2': 'Ubiquiti',
  'f0:9f:c2': 'Ubiquiti',
  '00:0b:86': 'Aruba / HPE',
  '20:4c:03': 'Aruba / HPE',
  '94:b4:0f': 'Aruba / HPE',
  '00:50:56': 'VMware',
  '00:0c:29': 'VMware',
  '08:00:27': 'Oracle VirtualBox',
  'b8:27:eb': 'Raspberry Pi',
  'dc:a6:32': 'Raspberry Pi',
  '00:15:5d': 'Microsoft Hyper-V',
  '3c:fd:fe': 'Intel',
  'a4:bf:01': 'Intel',
  'd4:3d:7e': 'Micro-Star',
  'f8:bc:12': 'Dell',
  '14:18:77': 'Dell',
  '3c:d9:2b': 'HP',
  '98:e7:f4': 'HP',
};

export function lookupVendorByMac(macAddress) {
  if (!macAddress) return null;
  const prefix = macAddress.toLowerCase().slice(0, 8);
  return OUI_VENDOR_MAP[prefix] || null;
}

export function inferDeviceTypeFromMacEntry({ vendor, neighbor }) {
  if (neighbor?.deviceType && neighbor.deviceType !== 'unknown') {
    return { deviceType: neighbor.deviceType, confidence: 'direct' };
  }
  const v = (vendor || '').toLowerCase();
  if (v.includes('vmware') || v.includes('hyper-v')) {
    return { deviceType: 'server', confidence: 'inferred' };
  }
  if (v.includes('ubiquiti') || v.includes('aruba')) {
    return { deviceType: 'access_point', confidence: 'inferred' };
  }
  return { deviceType: 'unknown', confidence: 'direct' };
}

export async function reconcileDiscoveredDevices(switchId, macEntries = [], ipByMac = new Map()) {
  const neighbors = await NetworkNeighbor.find({ switchId, status: 'up' }).lean();
  const neighborByPort = new Map(neighbors.map((n) => [n.localIfIndex, n]));
  const neighborByMac = new Map(
    neighbors
      .filter((n) => /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(n.chassisId || ''))
      .map((n) => [n.chassisId.toLowerCase(), n])
  );

  const now = new Date();
  const bulkOps = [];

  for (const entry of macEntries) {
    const mac = entry.macAddress.toLowerCase();
    const vendor = lookupVendorByMac(mac);
    const neighbor = neighborByMac.get(mac) || neighborByPort.get(entry.ifIndex);
    const { deviceType, confidence } = inferDeviceTypeFromMacEntry({ vendor, neighbor });
    const ipAddress = entry.ipAddress || neighbor?.managementIp || ipByMac.get(mac) || null;
    const hostname = neighbor?.sysName || null;

    bulkOps.push({
      updateOne: {
        filter: { switchId, macAddress: mac, vlanId: entry.vlanId ?? null },
        update: {
          $set: {
            ipAddress,
            hostname,
            vendor,
            deviceType,
            source: neighbor ? 'combined' : entry.source,
            confidence,
            ifIndex: entry.ifIndex ?? null,
            interfaceName: entry.interfaceName || null,
            portNumber: entry.portNumber ?? null,
            lastSeenAt: now,
          },
          $setOnInsert: {
            firstSeenAt: now,
          },
        },
        upsert: true,
      },
    });
  }

  if (bulkOps.length > 0) {
    await NetworkDevice.bulkWrite(bulkOps, { ordered: false });
  }
}
