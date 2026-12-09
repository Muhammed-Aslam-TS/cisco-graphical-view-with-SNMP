export function formatBps(bps) {
  if (!bps || bps <= 0) return '0 bps';
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bps) / Math.log(1000)));
  const val = bps / 1000 ** i;
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[i]}`;
}

export function formatBytes(bytesStr) {
  const bytes = Number(bytesStr || 0);
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(2)} ${units[i]}`;
}

export function getPortLed(port) {
  if (port.adminStatus === 'down') return 'grey';
  if (port.poe?.fault || port.errorRatePerSec > 0) return 'amber';
  if (port.operStatus === 'up') return 'green';
  return 'red';
}
