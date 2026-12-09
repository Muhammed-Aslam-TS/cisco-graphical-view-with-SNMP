import { useEffect, useState } from 'react';
import { AlertTriangle, Zap } from 'lucide-react';
import api from '../services/api';

export default function PoeMonitoring() {
  const [data, setData] = useState({ switches: [], ports: [] });
  const [selectedSwitchId, setSelectedSwitchId] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const query = selectedSwitchId !== 'all' ? `?switchId=${selectedSwitchId}` : '';
        const res = await api.get(`/network/poe${query}`);
        if (active) setData(res.data);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedSwitchId]);

  const poePorts = data.ports.filter((p) => p.poe?.supported);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">PoE Monitoring</h1>
          <p className="text-sm text-slate-400">
            Power over Ethernet budget, consumption, and per-port delivery via POWER-ETHERNET-MIB
          </p>
        </div>

        <select
          value={selectedSwitchId}
          onChange={(e) => setSelectedSwitchId(e.target.value)}
          className="px-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white"
        >
          <option value="all">All Switches</option>
          {data.switches.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="p-8 text-sm text-slate-400">Loading PoE telemetry...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.switches.map((sw) => {
              const h = sw.health || {};
              const supported = sw.capabilities?.hasPoeMib;
              const pct =
                h.poeBudgetWatts && h.poeConsumedWatts !== null
                  ? Math.min(100, Math.round((h.poeConsumedWatts / h.poeBudgetWatts) * 100))
                  : null;
              return (
                <div key={sw._id} className="enterprise-panel p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-white">{sw.name}</h2>
                      <p className="text-xs font-mono text-slate-400">{sw.model}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                        supported ? 'bg-amber-500/15 text-amber-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {supported ? 'POE MIB ACTIVE' : 'POE MIB UNSUPPORTED'}
                    </span>
                  </div>

                  {!supported ? (
                    <div className="text-xs text-slate-400 py-2">
                      Power Ethernet MIB OIDs were not reported by this switch. No fabricated power values are shown.
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <Metric label="Budget" value={h.poeBudgetWatts !== null ? `${h.poeBudgetWatts} W` : 'N/A'} />
                        <Metric label="Allocated" value={h.poeAllocatedWatts !== null ? `${h.poeAllocatedWatts} W` : 'N/A'} />
                        <Metric label="Consumed" value={h.poeConsumedWatts !== null ? `${h.poeConsumedWatts} W` : 'N/A'} />
                        <Metric label="Available" value={h.poeAvailableWatts !== null ? `${h.poeAvailableWatts} W` : 'N/A'} />
                      </div>
                      {pct !== null && (
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                            <span>Power Utilization</span>
                            <span className="font-mono">{pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-navy-950 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="enterprise-panel p-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>PoE-Enabled Ports ({poePorts.length})</span>
            </h2>
            {poePorts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No per-port PoE telemetry available.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Switch</th>
                      <th className="py-2 pr-3">Port</th>
                      <th className="py-2 pr-3">Detection Status</th>
                      <th className="py-2 pr-3">Class</th>
                      <th className="py-2 pr-3">Allocated</th>
                      <th className="py-2 pr-3">Consumed</th>
                      <th className="py-2">Fault</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {poePorts.map((p) => (
                      <tr key={`${p.switchId}-${p.ifIndex}`} className="hover:bg-slate-800/30">
                        <td className="py-2 pr-3 text-slate-300">{p.switchName}</td>
                        <td className="py-2 pr-3 font-mono text-white">{p.name}</td>
                        <td className="py-2 pr-3 font-mono text-cisco-cyan">{p.poe.detectionStatus}</td>
                        <td className="py-2 pr-3 font-mono text-slate-300">{p.poe.powerClass || '-'}</td>
                        <td className="py-2 pr-3 font-mono text-slate-300">
                          {p.poe.allocatedWatts !== null ? `${p.poe.allocatedWatts} W` : 'Unavailable'}
                        </td>
                        <td className="py-2 pr-3 font-mono text-amber-300">
                          {p.poe.consumedWatts !== null ? `${p.poe.consumedWatts} W` : 'Unavailable'}
                        </td>
                        <td className="py-2">
                          {p.poe.faultDescription ? (
                            <span className="inline-flex items-center gap-1 text-red-300">
                              <AlertTriangle className="w-3.5 h-3.5" /> {p.poe.faultDescription}
                            </span>
                          ) : (
                            <span className="text-slate-500">None</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="enterprise-panel-subtle p-2.5">
      <div className="text-[10px] text-slate-400 uppercase">{label}</div>
      <div className="text-xs font-mono font-semibold text-white mt-0.5">{value}</div>
    </div>
  );
}
