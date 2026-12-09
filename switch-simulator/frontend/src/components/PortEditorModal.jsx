import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import api from '../services/api';
import { formatBps, formatBytes } from '../utils/formatters';

export default function PortEditorModal({ port, vlans = [], onClose, onUpdated }) {
  const [speedMbps, setSpeedMbps] = useState(1000);
  const [duplex, setDuplex] = useState('full');
  const [vlanId, setVlanId] = useState(1);
  const [trafficProfile, setTrafficProfile] = useState('low');
  const [customInMbps, setCustomInMbps] = useState(10);
  const [customOutMbps, setCustomOutMbps] = useState(10);
  const [errorRatePerSec, setErrorRatePerSec] = useState(0);
  const [poeConsumed, setPoeConsumed] = useState(0);
  const [poeFault, setPoeFault] = useState(false);
  const [interfaceIp, setInterfaceIp] = useState('');
  const [connectedIp, setConnectedIp] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!port) return;
    setSpeedMbps(port.highSpeedMbps || 1000);
    setDuplex(port.duplex || 'full');
    setVlanId(port.vlanId || 1);
    setTrafficProfile(port.trafficProfile || 'idle');
    setCustomInMbps(Math.round((port.customRateBps?.inBps || 5_000_000) / 1e6));
    setCustomOutMbps(Math.round((port.customRateBps?.outBps || 5_000_000) / 1e6));
    setErrorRatePerSec(port.errorRatePerSec || 0);
    setPoeConsumed(port.poe?.consumedWatts || 0);
    setPoeFault(Boolean(port.poe?.fault));
    setInterfaceIp(port.interfaceIp || '');
    setConnectedIp(port.connectedIp || '');
  }, [port]);

  if (!port) return null;

  const runAction = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await onUpdated?.();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = () =>
    runAction(() =>
      api.put(`/interfaces/${port.portNumber}`, {
        speedMbps: Number(speedMbps),
        duplex,
        vlanId: Number(vlanId),
        trafficProfile,
        customRateBps:
          trafficProfile === 'custom'
            ? { inBps: Number(customInMbps) * 1e6, outBps: Number(customOutMbps) * 1e6 }
            : undefined,
        injectErrors: { errorRatePerSec: Number(errorRatePerSec) },
        interfaceIp: interfaceIp.trim() || null,
        connectedIp: connectedIp.trim() || null,
        ...(port.poe?.supported
          ? {
              poe: {
                consumedWatts: Number(poeConsumed),
                allocatedWatts: Number(poeConsumed) > 0 ? Math.max(15.4, Number(poeConsumed)) : 0,
                fault: poeFault,
              },
            }
          : {}),
      })
    );

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="sim-panel w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-navy-900">
          <div>
            <h3 className="text-base font-semibold text-white">
              {port.name} — Port #{port.portNumber} ({port.portType.toUpperCase()})
            </h3>
            <p className="text-xs font-mono text-slate-400">
              Admin: {port.adminStatus} • Oper: {port.operStatus} • Live ↓{formatBps(port.currentInBps)} ↑
              {formatBps(port.currentOutBps)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Quick State Controls */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(() => api.post(`/interfaces/${port.portNumber}/up`))}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold"
            >
              Connect / Enable
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(() => api.post(`/interfaces/${port.portNumber}/down`, { mode: 'disconnect' }))
              }
              className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 font-semibold"
            >
              Disconnect Link
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(() => api.post(`/interfaces/${port.portNumber}/down`, { mode: 'disable' }))
              }
              className="px-3 py-1.5 rounded-lg bg-slate-700/60 text-slate-300 border border-slate-600 font-semibold"
            >
              Admin Disable
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(() =>
                  api.put(`/interfaces/${port.portNumber}`, {
                    injectErrors: { inErrors: 25, outErrors: 10 },
                  })
                )
              }
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold"
            >
              Inject +35 Errors
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(() => api.post(`/interfaces/${port.portNumber}/reset`))}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Reset Counters
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-navy-950 border border-slate-800 font-mono">
            <div>In Octets: {formatBytes(port.inOctets)}</div>
            <div>Out Octets: {formatBytes(port.outOctets)}</div>
            <div>In Errors: {port.inErrors}</div>
            <div>Out Errors: {port.outErrors}</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-400 mb-1">Port Speed (Mbps)</label>
              <select
                value={speedMbps}
                onChange={(e) => setSpeedMbps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              >
                <option value={10}>10 Mbps</option>
                <option value={100}>100 Mbps</option>
                <option value={1000}>1000 Mbps (1G)</option>
                {port.portType === 'sfp' && <option value={10000}>10000 Mbps (10G)</option>}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Duplex Mode</label>
              <select
                value={duplex}
                onChange={(e) => setDuplex(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              >
                <option value="full">Full Duplex</option>
                <option value="half">Half Duplex</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Switch Port IP (L3 IP-MIB)</label>
              <input
                type="text"
                value={interfaceIp}
                onChange={(e) => setInterfaceIp(e.target.value)}
                placeholder="e.g. 192.168.10.1 (optional)"
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Connected Device IP (ARP / LLDP)</label>
              <input
                type="text"
                value={connectedIp}
                onChange={(e) => setConnectedIp(e.target.value)}
                placeholder="e.g. 192.168.10.20"
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">VLAN Assignment</label>
              <select
                value={vlanId}
                onChange={(e) => setVlanId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              >
                {vlans.map((v) => (
                  <option key={v.vlanId} value={v.vlanId}>
                    VLAN {v.vlanId} — {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Traffic Profile</label>
              <select
                value={trafficProfile}
                onChange={(e) => setTrafficProfile(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              >
                <option value="idle">Idle (0 bps)</option>
                <option value="low">Low (40-250 Kbps)</option>
                <option value="normal">Normal (2-24 Mbps)</option>
                <option value="heavy">Heavy (180-750 Mbps)</option>
                <option value="custom">Custom Mbps</option>
              </select>
            </div>

            {trafficProfile === 'custom' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">Custom Inbound (Mbps)</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={customInMbps}
                    onChange={(e) => setCustomInMbps(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Custom Outbound (Mbps)</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={customOutMbps}
                    onChange={(e) => setCustomOutMbps(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-slate-400 mb-1">Continuous Error Rate (errors/sec)</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={errorRatePerSec}
                onChange={(e) => setErrorRatePerSec(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
              />
            </div>

            {port.poe?.supported && (
              <div>
                <label className="block text-slate-400 mb-1">Simulated PoE Load (Watts)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step="0.5"
                    value={poeConsumed}
                    onChange={(e) => setPoeConsumed(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
                  />
                  <label className="flex items-center gap-1.5 text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={poeFault}
                      onChange={(e) => setPoeFault(e.target.checked)}
                    />
                    <span>PoE Fault</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={onClose} className="px-4 py-2 text-slate-400 hover:text-white">
              Close
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveConfig}
              className="px-5 py-2 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold"
            >
              Apply Port Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
