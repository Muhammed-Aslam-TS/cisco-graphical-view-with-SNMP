import { useEffect, useMemo, useState } from 'react';
import PortDetailsPanel from '../components/ports/PortDetailsPanel';
import { useNetwork } from '../context/NetworkContext';
import api from '../services/api';
import { formatBps, formatSpeed, ledColorMeta } from '../utils/formatters';

const FILTERS = [
  { id: 'all', label: 'All Ports' },
  { id: 'connected', label: 'Connected' },
  { id: 'disconnected', label: 'Disconnected' },
  { id: 'disabled', label: 'Disabled' },
  { id: 'warning', label: 'Warning' },
];

export default function Ports() {
  const { switches, portsBySwitch } = useNetwork();
  const [selectedSwitchId, setSelectedSwitchId] = useState('all');
  const [filter, setFilter] = useState('all');
  const [ports, setPorts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPort, setSelectedPort] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const query = selectedSwitchId !== 'all' ? `?switchId=${selectedSwitchId}` : '';
        const res = await api.get(`/network/ports${query}`);
        if (active) setPorts(res.data.ports || []);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedSwitchId]);

  // Merge live Socket.IO port updates
  const mergedPorts = useMemo(() => {
    return ports.map((p) => {
      const liveList = portsBySwitch[p.switchId];
      const live = liveList?.find((lp) => lp.ifIndex === p.ifIndex);
      return live ? { ...p, ...live } : p;
    });
  }, [ports, portsBySwitch]);

  const filtered = useMemo(() => {
    return mergedPorts.filter((p) => {
      if (filter === 'connected') return p.ledState === 'green';
      if (filter === 'disconnected') return p.ledState === 'red';
      if (filter === 'disabled') return p.ledState === 'grey';
      if (filter === 'warning') return p.ledState === 'amber';
      return true;
    });
  }, [mergedPorts, filter]);

  const activeSelected = selectedPort
    ? mergedPorts.find((p) => p.switchId === selectedPort.switchId && p.ifIndex === selectedPort.ifIndex) ||
      selectedPort
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Port Monitoring</h1>
          <p className="text-sm text-slate-400">
            Graphical RJ-45 & SFP port overview across monitored switches
          </p>
        </div>

        <select
          value={selectedSwitchId}
          onChange={(e) => setSelectedSwitchId(e.target.value)}
          className="px-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white"
        >
          <option value="all">All Switches ({switches.length})</option>
          {switches.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} ({s.managementIp})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition ${
              filter === f.id
                ? 'bg-cisco-cyan/20 text-cisco-cyan border-cisco-cyan/40'
                : 'bg-charcoal-800 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-8 text-sm text-slate-400">Loading interface telemetry...</div>
      ) : filtered.length === 0 ? (
        <div className="enterprise-panel p-10 text-center text-sm text-slate-400">
          No matching physical ports found.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {filtered.map((p) => {
            const meta = ledColorMeta(p.ledState, p.hasTrafficActivity);
            return (
              <button
                key={`${p.switchId}-${p.ifIndex}`}
                type="button"
                onClick={() => setSelectedPort(p)}
                className="enterprise-panel p-3.5 text-left hover:border-cisco-cyan/50 transition group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-white">
                    {p.portType === 'sfp' ? `SFP ${p.portNumber}` : `Port ${p.portNumber ?? p.ifIndex}`}
                  </span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${meta.dotClass} ${
                      p.hasTrafficActivity && p.ledState === 'green' ? 'animate-pulse' : ''
                    }`}
                  />
                </div>
                <div className="text-[11px] font-mono text-cisco-cyan mt-1 truncate">{p.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{p.switchName}</div>

                <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1 text-[11px] font-mono">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">IP</span>
                    <span className="text-sky-300 truncate">
                      {p.interfaceIp || p.connectedIp || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Speed</span>
                    <span className="text-slate-200">{formatSpeed(p.speedBps)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">VLAN</span>
                    <span className="text-slate-200">{p.vlanId ?? '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Traffic</span>
                    <span className="text-emerald-400">{formatBps((p.inBps || 0) + (p.outBps || 0))}</span>
                  </div>
                  {p.poe?.supported && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">PoE</span>
                      <span className="text-amber-300">
                        {p.poe.consumedWatts !== null ? `${p.poe.consumedWatts} W` : p.poe.detectionStatus}
                      </span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <PortDetailsPanel port={activeSelected} onClose={() => setSelectedPort(null)} />
    </div>
  );
}
