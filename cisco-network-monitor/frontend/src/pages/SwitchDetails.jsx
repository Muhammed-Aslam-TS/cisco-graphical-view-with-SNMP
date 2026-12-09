import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Switch3DViewer from '../components/switch3d/Switch3DViewer';
import SwitchHealthAnalytics from '../components/charts/SwitchHealthAnalytics';
import PortDetailsPanel from '../components/ports/PortDetailsPanel';
import { useNetwork } from '../context/NetworkContext';
import api from '../services/api';
import { formatBps, formatSpeed, ledColorMeta } from '../utils/formatters';

export default function SwitchDetails() {
  const { id } = useParams();
  const { portsBySwitch } = useNetwork();
  const [data, setData] = useState(null);
  const [traffic, setTraffic] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPort, setSelectedPort] = useState(null);
  const [error, setError] = useState(null);

  const fetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      const [detRes, trafRes] = await Promise.all([
        api.get(`/switches/${id}`),
        api.get(`/switches/${id}/traffic?hours=24`),
      ]);
      setData(detRes.data);
      setTraffic(trafRes.data.history || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load switch details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  const sw = data?.switch;
  const livePorts = useMemo(
    () => portsBySwitch[id] || data?.interfaces || [],
    [portsBySwitch, id, data?.interfaces]
  );

  const physicalPorts = useMemo(
    () => livePorts.filter((p) => p.isPhysical),
    [livePorts]
  );

  const chartData = useMemo(() => {
    const byMin = new Map();
    for (const row of traffic) {
      const label = new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (!byMin.has(label)) byMin.set(label, { time: label, inMbps: 0, outMbps: 0 });
      const b = byMin.get(label);
      b.inMbps += Number(((row.inBps || 0) / 1e6).toFixed(3));
      b.outMbps += Number(((row.outBps || 0) / 1e6).toFixed(3));
    }
    return Array.from(byMin.values()).slice(-60);
  }, [traffic]);

  if (loading && !data) {
    return <div className="p-8 text-sm text-slate-400">Loading switch telemetry...</div>;
  }

  if (error || !sw) {
    return (
      <div className="p-6 enterprise-panel text-sm text-red-300">
        {error || 'Switch not found'}
      </div>
    );
  }

  const currentPort = selectedPort
    ? livePorts.find((p) => p.ifIndex === selectedPort.ifIndex) || selectedPort
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/switches" className="p-2 rounded-lg bg-slate-800/70 text-slate-300 hover:text-white">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white">{sw.name}</h1>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-cisco-cyan/15 text-cisco-cyan border border-cisco-cyan/30">
                {sw.model}
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-semibold uppercase ${
                  sw.status === 'online' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                }`}
              >
                {sw.status}
              </span>
            </div>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              {sw.managementIp} • Uptime: {sw.systemInfo?.sysUpTimeFormatted || 'Unavailable'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await api.post(`/switches/${id}/poll`);
            await fetchDetails();
          }}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white border border-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Force SNMP Poll</span>
        </button>
      </div>

      <Switch3DViewer
        switchData={sw}
        ports={livePorts}
        selectedIfIndex={currentPort?.ifIndex}
        onSelectPort={setSelectedPort}
      />

      <SwitchHealthAnalytics switchId={sw._id} switchName={sw.name} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="enterprise-panel p-5 space-y-2.5 text-xs">
          <h2 className="text-sm font-semibold text-white mb-2">System & SNMP Capabilities</h2>
          <Meta label="sysName" value={sw.systemInfo?.sysName || 'Unavailable'} mono />
          <Meta label="sysDescr" value={sw.systemInfo?.sysDescr || 'Unavailable'} />
          <Meta label="Serial Number" value={sw.systemInfo?.serialNumber || 'Unsupported'} mono />
          <Meta label="Firmware" value={sw.systemInfo?.firmwareVersion || 'Unsupported'} mono />
          <Meta
            label="CPU / Temp"
            value={`${sw.health?.cpuPercent !== null ? `${sw.health.cpuPercent}%` : 'N/A'} / ${
              sw.health?.temperatureC !== null ? `${sw.health.temperatureC}°C` : 'N/A'
            }`}
            mono
          />
          <Meta
            label="PoE Consumed"
            value={
              sw.health?.poeConsumedWatts !== null
                ? `${sw.health.poeConsumedWatts} W / ${sw.health?.poeBudgetWatts ?? '?'} W`
                : 'Unsupported'
            }
            mono
          />
          <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
            {[
              ['IF-X (64-bit)', sw.capabilities?.hasIfXTable],
              ['Q-BRIDGE VLAN', sw.capabilities?.hasQBridgeMib],
              ['LLDP-MIB', sw.capabilities?.hasLldpMib],
              ['PoE MIB', sw.capabilities?.hasPoeMib],
              ['BRIDGE MAC', sw.capabilities?.hasBridgeMib],
            ].map(([lbl, ok]) => (
              <span
                key={lbl}
                className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                  ok
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-500 border-slate-700'
                }`}
              >
                {lbl}: {ok ? 'YES' : 'NO'}
              </span>
            ))}
          </div>
        </div>

        <div className="enterprise-panel p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-white mb-4">Aggregate Switch Bandwidth (Mbps)</h2>
          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Historical traffic samples accumulate after polling intervals complete.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a101f',
                      borderColor: '#1e293b',
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="inMbps" name="Inbound Mbps" stroke="#00bceb" fill="#00bceb22" />
                  <Area type="monotone" dataKey="outMbps" name="Outbound Mbps" stroke="#10b981" fill="#10b98122" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="enterprise-panel p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Physical Interfaces ({physicalPorts.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Port</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Connected IP</th>
                <th className="py-2 pr-3">LED / State</th>
                <th className="py-2 pr-3">Speed</th>
                <th className="py-2 pr-3">VLAN</th>
                <th className="py-2 pr-3">In Rate</th>
                <th className="py-2 pr-3">Out Rate</th>
                <th className="py-2">PoE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {physicalPorts.map((p) => {
                const meta = ledColorMeta(p.ledState, p.hasTrafficActivity);
                return (
                  <tr
                    key={p.ifIndex}
                    onClick={() => setSelectedPort(p)}
                    className="hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-2 pr-3 font-mono text-slate-300">{p.portNumber ?? '-'}</td>
                    <td className="py-2 pr-3 font-mono text-white">{p.name}</td>
                    <td className="py-2 pr-3 font-mono text-sky-300">
                      {p.interfaceIp || (p.connectedIps?.length ? p.connectedIps.join(', ') : '-')}
                    </td>
                    <td className="py-2 pr-3">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] ${meta.badgeClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{formatSpeed(p.speedBps)}</td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{p.vlanId ?? '-'}</td>
                    <td className="py-2 pr-3 font-mono text-cisco-cyan">{formatBps(p.inBps)}</td>
                    <td className="py-2 pr-3 font-mono text-emerald-400">{formatBps(p.outBps)}</td>
                    <td className="py-2 font-mono text-slate-300">
                      {p.poe?.supported
                        ? p.poe.consumedWatts !== null
                          ? `${p.poe.consumedWatts} W`
                          : p.poe.detectionStatus
                        : 'N/A'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <PortDetailsPanel port={currentPort} onClose={() => setSelectedPort(null)} />
    </div>
  );
}

function Meta({ label, value, mono }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-400 shrink-0">{label}</span>
      <span className={`text-right text-slate-200 truncate max-w-[240px] ${mono ? 'font-mono' : ''}`}>
        {value}
      </span>
    </div>
  );
}
