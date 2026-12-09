import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Cpu, Database, Fan, HardDrive, Plug, Thermometer, Zap } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../services/api';
import { getSocket } from '../../services/socket';
import { formatBps } from '../../utils/formatters';

function tempStatusMeta(tempC) {
  if (tempC === null || tempC === undefined) {
    return { label: 'Unsupported', color: 'text-slate-400', bar: 'bg-slate-600' };
  }
  if (tempC >= 65) return { label: 'Critical', color: 'text-red-400', bar: 'bg-red-500' };
  if (tempC >= 50) return { label: 'Elevated', color: 'text-amber-400', bar: 'bg-amber-400' };
  return { label: 'Optimal', color: 'text-emerald-400', bar: 'bg-emerald-400' };
}

function loadStatusMeta(pct) {
  if (pct === null || pct === undefined) {
    return { label: 'Unsupported', color: 'text-slate-400', bar: 'bg-slate-600' };
  }
  if (pct >= 85) return { label: 'High Load', color: 'text-red-400', bar: 'bg-red-500' };
  if (pct >= 60) return { label: 'Moderate', color: 'text-amber-400', bar: 'bg-amber-400' };
  return { label: 'Normal', color: 'text-cisco-cyan', bar: 'bg-cisco-cyan' };
}

export default function SwitchHealthAnalytics({
  switchId,
  switchName,
  hours = 24,
  defaultShowCharts = false,
}) {
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCharts, setShowCharts] = useState(defaultShowCharts);

  const loadHealth = useCallback(async () => {
    if (!switchId) {
      setCurrent(null);
      setHistory([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await api.get(`/switches/${switchId}/health?hours=${hours}`);
      setCurrent(res.data.current || null);
      setHistory(res.data.history || []);
    } catch {
      setCurrent(null);
    } finally {
      setLoading(false);
    }
  }, [switchId, hours]);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  useEffect(() => {
    if (!switchId) return undefined;
    const sock = getSocket();
    if (!sock) return undefined;

    const onHealth = ({ switchId: evSwId, sample }) => {
      if (evSwId !== switchId || !sample) return;
      setCurrent((prev) => ({
        ...(prev || {}),
        cpuPercent: sample.cpuPercent,
        memoryPercent: sample.memoryPercent,
        temperatureC: sample.temperatureC,
        poeConsumedWatts: sample.poeConsumedWatts,
        poeLoadPct: sample.poeLoadPct,
        totalInBps: sample.totalInBps,
        totalOutBps: sample.totalOutBps,
        networkLoadPct: sample.networkLoadPct,
      }));
      setHistory((prev) => [...prev, sample].slice(-300));
    };

    const onPorts = ({ switchId: evSwId, interfaces }) => {
      if (evSwId !== switchId || !Array.isArray(interfaces)) return;
      let totalInBps = 0;
      let totalOutBps = 0;
      let totalCap = 0;
      for (const p of interfaces) {
        if (!p.isPhysical) continue;
        totalInBps += p.inBps || 0;
        totalOutBps += p.outBps || 0;
        if (p.operStatus === 'up' && p.speedBps > 0) totalCap += p.speedBps;
      }
      const networkLoadPct =
        totalCap > 0
          ? Number(Math.min(100, ((totalInBps + totalOutBps) / (totalCap * 2)) * 100).toFixed(2))
          : 0;
      setCurrent((prev) => ({
        ...(prev || {}),
        totalInBps,
        totalOutBps,
        networkLoadPct,
      }));
    };

    const onSwitchUpdate = (sw) => {
      if (!sw || sw._id !== switchId || !sw.health) return;
      setCurrent((prev) => ({
        ...(prev || {}),
        cpuPercent: sw.health.cpuPercent ?? prev?.cpuPercent ?? null,
        memoryPercent: sw.health.memoryPercent ?? prev?.memoryPercent ?? null,
        memoryUsedMb: sw.health.memoryUsedMb ?? prev?.memoryUsedMb ?? null,
        memoryTotalMb: sw.health.memoryTotalMb ?? prev?.memoryTotalMb ?? null,
        storagePercent: sw.health.storagePercent ?? prev?.storagePercent ?? null,
        storageUsedMb: sw.health.storageUsedMb ?? prev?.storageUsedMb ?? null,
        storageTotalMb: sw.health.storageTotalMb ?? prev?.storageTotalMb ?? null,
        storageDescr: sw.health.storageDescr ?? prev?.storageDescr ?? null,
        temperatureC: sw.health.temperatureC ?? prev?.temperatureC ?? null,
        poeConsumedWatts: sw.health.poeConsumedWatts ?? prev?.poeConsumedWatts ?? null,
        poeBudgetWatts: sw.health.poeBudgetWatts ?? prev?.poeBudgetWatts ?? null,
        fans: Array.isArray(sw.health.fans) ? sw.health.fans : prev?.fans || [],
        powerSupplies: Array.isArray(sw.health.powerSupplies)
          ? sw.health.powerSupplies
          : prev?.powerSupplies || [],
      }));
    };

    sock.on('switch:health', onHealth);
    sock.on('switch:ports', onPorts);
    sock.on('switch:update', onSwitchUpdate);
    return () => {
      sock.off('switch:health', onHealth);
      sock.off('switch:ports', onPorts);
      sock.off('switch:update', onSwitchUpdate);
    };
  }, [switchId]);

  const chartSeries = useMemo(
    () =>
      history.map((row) => ({
        time: new Date(row.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        temperatureC: row.temperatureC,
        cpuPercent: row.cpuPercent,
        memoryPercent: row.memoryPercent,
        networkLoadPct: row.networkLoadPct ?? 0,
        poeLoadPct: row.poeLoadPct,
        throughputMbps: Number((((row.totalInBps || 0) + (row.totalOutBps || 0)) / 1e6).toFixed(2)),
      })),
    [history]
  );

  if (!switchId) return null;

  const tempMeta = tempStatusMeta(current?.temperatureC);
  const cpuMeta = loadStatusMeta(current?.cpuPercent);
  const memMeta = loadStatusMeta(current?.memoryPercent);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white">
            Live Temperature &amp; Load Analytics
            {switchName ? <span className="text-cisco-cyan ml-2 font-mono text-sm">({switchName})</span> : null}
          </h2>
          <p className="text-xs text-slate-400">
            Real-time SNMP thermal sensor, CPU utilization, PoE draw, and aggregate link load
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCharts((v) => !v)}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/70 hover:bg-slate-800 text-slate-300 border border-slate-700 transition"
        >
          {showCharts ? 'Hide Trend Graphs' : 'Show Trend Graphs'}
        </button>
      </div>

      {/* Live Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Switch Temperature</span>
            <Thermometer className={`w-4 h-4 ${tempMeta.color}`} />
          </div>
          <div className="flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${tempMeta.color}`}>
              {current?.temperatureC !== null && current?.temperatureC !== undefined
                ? `${current.temperatureC} °C`
                : 'Unsupported'}
            </span>
            <span className="text-[11px] font-mono text-slate-400">{tempMeta.label}</span>
          </div>
          <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
            <div
              className={`h-full transition-all ${tempMeta.bar}`}
              style={{
                width:
                  current?.temperatureC !== null && current?.temperatureC !== undefined
                    ? `${Math.min(100, Math.max(5, Math.round((current.temperatureC / 85) * 100)))}%`
                    : '0%',
              }}
            />
          </div>
        </div>

        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">CPU Load</span>
            <Cpu className={`w-4 h-4 ${cpuMeta.color}`} />
          </div>
          <div className="flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${cpuMeta.color}`}>
              {current?.cpuPercent !== null && current?.cpuPercent !== undefined
                ? `${current.cpuPercent}%`
                : 'Unsupported'}
            </span>
            <span className="text-[11px] font-mono text-slate-400">{cpuMeta.label}</span>
          </div>
          <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
            <div
              className={`h-full transition-all ${cpuMeta.bar}`}
              style={{ width: `${Math.min(100, current?.cpuPercent ?? 0)}%` }}
            />
          </div>
        </div>

        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Aggregate Network Load</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span
              className={`text-2xl font-bold font-mono ${
                current?.networkLoadPct !== null && current?.networkLoadPct !== undefined
                  ? 'text-emerald-400'
                  : 'text-slate-400'
              }`}
            >
              {current?.networkLoadPct !== null && current?.networkLoadPct !== undefined
                ? `${current.networkLoadPct}%`
                : 'Unavailable'}
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              {current?.totalInBps !== undefined && current?.totalOutBps !== undefined
                ? formatBps((current.totalInBps || 0) + (current.totalOutBps || 0))
                : 'No counter delta'}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{
                width:
                  current?.networkLoadPct !== null && current?.networkLoadPct !== undefined
                    ? `${Math.min(100, Math.max(2, current.networkLoadPct))}%`
                    : '0%',
              }}
            />
          </div>
        </div>

        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {current?.memoryPercent !== null && current?.memoryPercent !== undefined
                ? 'Memory Load'
                : 'PoE Power Load'}
            </span>
            {current?.memoryPercent !== null && current?.memoryPercent !== undefined ? (
              <HardDrive className={`w-4 h-4 ${memMeta.color}`} />
            ) : (
              <Zap className="w-4 h-4 text-amber-400" />
            )}
          </div>
          {current?.memoryPercent !== null && current?.memoryPercent !== undefined ? (
            <>
              <div className="flex items-baseline justify-between">
                <span className={`text-2xl font-bold font-mono ${memMeta.color}`}>
                  {current.memoryPercent}%
                </span>
                <span className="text-[11px] font-mono text-slate-400">{memMeta.label}</span>
              </div>
              <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
                <div
                  className={`h-full ${memMeta.bar}`}
                  style={{ width: `${Math.min(100, current.memoryPercent)}%` }}
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-amber-400">
                  {current?.poeLoadPct !== null && current?.poeLoadPct !== undefined
                    ? `${current.poeLoadPct}%`
                    : 'Unsupported'}
                </span>
                <span className="text-[11px] font-mono text-slate-300">
                  {current?.poeConsumedWatts !== null && current?.poeConsumedWatts !== undefined
                    ? `${current.poeConsumedWatts} / ${current.poeBudgetWatts ?? '?'} W`
                    : 'No PoE MIB'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{ width: `${Math.min(100, current?.poeLoadPct ?? 0)}%` }}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Internal Hardware Status: Power Socket / PSU, Cooling Fans, RAM, Flash Storage */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Power Socket / PSU</span>
            <Plug className="w-4 h-4 text-cisco-cyan" />
          </div>
          {current?.powerSupplies?.length > 0 ? (
            <div className="space-y-1.5">
              {current.powerSupplies.map((psu, idx) => {
                const ok = psu.status === 'normal' || psu.status === 'ok';
                const warn = psu.status === 'warning';
                return (
                  <div key={`${psu.name}-${idx}`} className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 truncate mr-2" title={psu.name}>
                      {psu.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono uppercase text-[10px] border ${
                        ok
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : warn
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-red-500/15 text-red-400 border-red-500/30'
                      }`}
                    >
                      {psu.status}
                    </span>
                  </div>
                );
              })}
              {current?.poeConsumedWatts !== null && current?.poeConsumedWatts !== undefined && (
                <div className="text-[11px] font-mono text-slate-400 pt-0.5">
                  PoE Output: {current.poeConsumedWatts} W / {current.poeBudgetWatts ?? '?'} W
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm font-mono text-slate-400">Unsupported</div>
          )}
        </div>

        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Cooling Fans</span>
            <Fan className="w-4 h-4 text-emerald-400" />
          </div>
          {current?.fans?.length > 0 ? (
            <div className="space-y-1.5">
              {current.fans.map((fan, idx) => {
                const ok = fan.status === 'normal' || fan.status === 'ok';
                const warn = fan.status === 'warning';
                return (
                  <div key={`${fan.name}-${idx}`} className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 truncate mr-2">{fan.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono uppercase text-[10px] border ${
                        ok
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : warn
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-red-500/15 text-red-400 border-red-500/30'
                      }`}
                    >
                      {fan.status}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm font-mono text-slate-400">Unsupported</div>
          )}
        </div>

        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">RAM Memory</span>
            <HardDrive className={`w-4 h-4 ${memMeta.color}`} />
          </div>
          <div className="flex items-baseline justify-between">
            <span className={`text-xl font-bold font-mono ${memMeta.color}`}>
              {current?.memoryPercent !== null && current?.memoryPercent !== undefined
                ? `${current.memoryPercent}%`
                : 'Unsupported'}
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              {current?.memoryUsedMb !== null && current?.memoryTotalMb !== null && current?.memoryTotalMb !== undefined
                ? `${current.memoryUsedMb} / ${current.memoryTotalMb} MB`
                : memMeta.label}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
            <div
              className={`h-full transition-all ${memMeta.bar}`}
              style={{ width: `${Math.min(100, current?.memoryPercent ?? 0)}%` }}
            />
          </div>
        </div>

        <div className="enterprise-panel p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {current?.storageDescr ? `Storage (${current.storageDescr})` : 'Flash Storage'}
            </span>
            <Database className="w-4 h-4 text-sky-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span
              className={`text-xl font-bold font-mono ${
                current?.storagePercent !== null && current?.storagePercent !== undefined
                  ? current.storagePercent >= 90
                    ? 'text-red-400'
                    : current.storagePercent >= 80
                    ? 'text-amber-400'
                    : 'text-sky-400'
                  : 'text-slate-400'
              }`}
            >
              {current?.storagePercent !== null && current?.storagePercent !== undefined
                ? `${current.storagePercent}%`
                : 'Unsupported'}
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              {current?.storageUsedMb !== null &&
              current?.storageTotalMb !== null &&
              current?.storageTotalMb !== undefined
                ? `${current.storageUsedMb} / ${current.storageTotalMb} MB`
                : 'Unavailable'}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-navy-950 overflow-hidden">
            <div
              className={`h-full transition-all ${
                current?.storagePercent >= 90
                  ? 'bg-red-500'
                  : current?.storagePercent >= 80
                  ? 'bg-amber-400'
                  : 'bg-sky-400'
              }`}
              style={{ width: `${Math.min(100, current?.storagePercent ?? 0)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Historical Temperature & Load Charts (hidden by default) */}
      {showCharts && (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="enterprise-panel p-5">
          <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-amber-400" />
            <span>Switch Temperature Trend (°C)</span>
          </h3>
          {loading && chartSeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              Loading thermal telemetry...
            </div>
          ) : chartSeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Temperature trend points appear after the first health poll interval (30s).
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} domain={[0, 'auto']} unit="°C" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a101f',
                      borderColor: '#1e293b',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="temperatureC"
                    name="Temperature (°C)"
                    stroke="#f59e0b"
                    fill="#f59e0b22"
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="enterprise-panel p-5">
          <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cisco-cyan" />
            <span>CPU, Network &amp; PoE Load Analytics (%)</span>
          </h3>
          {loading && chartSeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              Loading load telemetry...
            </div>
          ) : chartSeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Load analytics points appear after the first health poll interval (30s).
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a101f',
                      borderColor: '#1e293b',
                      fontSize: 12,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cpuPercent"
                    name="CPU Load %"
                    stroke="#00bceb"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="networkLoadPct"
                    name="Network Load %"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="poeLoadPct"
                    name="PoE Load %"
                    stroke="#f59e0b"
                    strokeWidth={1.8}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
