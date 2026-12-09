export function formatBps(bps) {
  if (bps === null || bps === undefined || Number.isNaN(bps)) return 'Unavailable';
  if (bps === 0) return '0 bps';
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bps) / Math.log(1000)));
  const val = bps / 1000 ** i;
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[i]}`;
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return 'Unavailable';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / 1024 ** i;
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(2)} ${units[i]}`;
}

export function formatSpeed(bps) {
  if (!bps || bps <= 0) return 'N/A';
  if (bps >= 1_000_000_000) return `${(bps / 1_000_000_000).toFixed(0)} Gbps`;
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(0)} Mbps`;
  if (bps >= 1000) return `${(bps / 1000).toFixed(0)} Kbps`;
  return `${bps} bps`;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return 'Never';
  const diffSec = Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000);
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function ledColorMeta(ledState, hasTrafficActivity) {
  switch (ledState) {
    case 'green':
      return {
        label: hasTrafficActivity ? 'Active (Traffic)' : 'Connected',
        dotClass: 'bg-emerald-400 shadow-[0_0_8px_#10b981]',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        hex: '#10b981',
      };
    case 'red':
      return {
        label: 'Disconnected',
        dotClass: 'bg-red-500 shadow-[0_0_8px_#ef4444]',
        badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
        hex: '#ef4444',
      };
    case 'amber':
      return {
        label: 'Warning / Fault',
        dotClass: 'bg-amber-400 shadow-[0_0_8px_#f59e0b]',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        hex: '#f59e0b',
      };
    default:
      return {
        label: 'Disabled / Unknown',
        dotClass: 'bg-slate-500',
        badgeClass: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
        hex: '#64748b',
      };
  }
}
