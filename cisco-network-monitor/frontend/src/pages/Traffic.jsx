import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNetwork } from '../context/NetworkContext';
import SwitchHealthAnalytics from '../components/charts/SwitchHealthAnalytics';
import api from '../services/api';
import { formatBps, formatBytes } from '../utils/formatters';

export default function Traffic() {
  const { switches, selectedSwitchId: globalSwitchId, portsBySwitch } = useNetwork();
  const [selectedSwitchId, setSelectedSwitchId] = useState('');
  const [hours, setHours] = useState(24);
  const [data, setData] = useState({ timeline: [], livePorts: [], peakInBps: 0, peakOutBps: 0 });
  const [loading, setLoading] = useState(true);

  const healthSwitch = useMemo(
    () =>
      switches.find((s) => s._id === (selectedSwitchId || globalSwitchId)) ||
      switches[0] ||
      null,
    [switches, selectedSwitchId, globalSwitchId]
  );

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const params = new URLSearchParams({ hours: String(hours) });
        if (selectedSwitchId) params.set('switchId', selectedSwitchId);
        const res = await api.get(`/network/traffic?${params.toString()}`);
        if (active) setData(res.data);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedSwitchId, hours]);

  const timelineData = useMemo(
    () =>
      (data.timeline || []).map((t) => ({
        time: new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        inMbps: Number((t.inBps / 1e6).toFixed(3)),
        outMbps: Number((t.outBps / 1e6).toFixed(3)),
      })),
    [data.timeline]
  );

  const livePorts = useMemo(() => {
    return (data.livePorts || []).map((p) => {
      const live = portsBySwitch[p.switchId]?.find((lp) => lp.ifIndex === p.ifIndex);
      return live ? { ...p, ...live } : p;
    });
  }, [data.livePorts, portsBySwitch]);

  const topPortsChart = useMemo(
    () =>
      [...livePorts]
        .sort((a, b) => b.inBps + b.outBps - (a.inBps + a.outBps))
        .slice(0, 12)
        .map((p) => ({
          name: p.name,
          inMbps: Number(((p.inBps || 0) / 1e6).toFixed(3)),
          outMbps: Number(((p.outBps || 0) / 1e6).toFixed(3)),
        })),
    [livePorts]
  );

  const totalLiveIn = livePorts.reduce((acc, p) => acc + (p.inBps || 0), 0);
  const totalLiveOut = livePorts.reduce((acc, p) => acc + (p.outBps || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Traffic Analytics</h1>
          <p className="text-sm text-slate-400">
            Real-time and historical bandwidth calculated from SNMP octet counter deltas
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedSwitchId}
            onChange={(e) => setSelectedSwitchId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white"
          >
            <option value="">All Switches</option>
            {switches.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className="px-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white"
          >
            <option value={1}>Last 1 Hour</option>
            <option value={6}>Last 6 Hours</option>
            <option value={24}>Last 24 Hours</option>
            <option value={168}>Last 7 Days</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Current Total Inbound" value={formatBps(totalLiveIn)} accent="text-cisco-cyan" />
        <StatCard label="Current Total Outbound" value={formatBps(totalLiveOut)} accent="text-emerald-400" />
        <StatCard label="Peak Inbound" value={formatBps(data.peakInBps)} accent="text-sky-300" />
        <StatCard label="Peak Outbound" value={formatBps(data.peakOutBps)} accent="text-teal-300" />
      </div>

      {healthSwitch && (
        <SwitchHealthAnalytics
          switchId={healthSwitch._id}
          switchName={healthSwitch.name}
          hours={hours}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="enterprise-panel p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Historical Bandwidth Trend (Mbps)</h2>
          {loading ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">Loading...</div>
          ) : timelineData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              No historical traffic persisted yet for this time range.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0a101f', borderColor: '#1e293b', fontSize: 12 }} />
                  <Area type="monotone" dataKey="inMbps" name="Inbound Mbps" stroke="#00bceb" fill="#00bceb22" />
                  <Area type="monotone" dataKey="outMbps" name="Outbound Mbps" stroke="#10b981" fill="#10b98122" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="enterprise-panel p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Live Per-Port Bandwidth (Top 12)</h2>
          {topPortsChart.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">No active ports.</div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topPortsChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0a101f', borderColor: '#1e293b', fontSize: 12 }} />
                  <Bar dataKey="inMbps" name="Inbound Mbps" fill="#00bceb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="outMbps" name="Outbound Mbps" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="enterprise-panel p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Live Interface Counters</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Switch</th>
                <th className="py-2 pr-3">Interface</th>
                <th className="py-2 pr-3">Inbound Rate</th>
                <th className="py-2 pr-3">Outbound Rate</th>
                <th className="py-2 pr-3">Total In Bytes</th>
                <th className="py-2 pr-3">Total Out Bytes</th>
                <th className="py-2">Errors (In/Out)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {livePorts.map((p) => (
                <tr key={`${p.switchId}-${p.ifIndex}`} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 text-slate-300">{p.switchName}</td>
                  <td className="py-2 pr-3 font-mono text-white">{p.name}</td>
                  <td className="py-2 pr-3 font-mono text-cisco-cyan">{formatBps(p.inBps)}</td>
                  <td className="py-2 pr-3 font-mono text-emerald-400">{formatBps(p.outBps)}</td>
                  <td className="py-2 pr-3 font-mono text-slate-300">{formatBytes(p.inOctets)}</td>
                  <td className="py-2 pr-3 font-mono text-slate-300">{formatBytes(p.outOctets)}</td>
                  <td className="py-2 font-mono text-slate-300">
                    {p.inErrors ?? 0} / {p.outErrors ?? 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }) {
  return (
    <div className="enterprise-panel p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`text-xl font-bold font-mono mt-1 ${accent}`}>{value}</div>
    </div>
  );
}
