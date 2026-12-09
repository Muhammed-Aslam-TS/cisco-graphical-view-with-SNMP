import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../services/api';
import { getSocket } from '../../services/socket';

export default function SwitchBandwidthChart({ switchId, switchName }) {
  const [series, setSeries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!switchId) {
        setSeries([]);
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await api.get(`/switches/${switchId}/traffic?hours=24`);
        if (!active) return;

        const byMin = new Map();
        for (const row of res.data.history || []) {
          const time = new Date(row.timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          if (!byMin.has(time)) byMin.set(time, { time, inMbps: 0, outMbps: 0, totalMbps: 0 });
          const b = byMin.get(time);
          b.inMbps = Number((b.inMbps + (row.inBps || 0) / 1e6).toFixed(2));
          b.outMbps = Number((b.outMbps + (row.outBps || 0) / 1e6).toFixed(2));
          b.totalMbps = Number((b.inMbps + b.outMbps).toFixed(2));
        }
        setSeries(Array.from(byMin.values()).slice(-60));
      } catch {
        if (active) setSeries([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [switchId]);

  useEffect(() => {
    if (!switchId) return undefined;
    const sock = getSocket();
    if (!sock) return undefined;

    const onPorts = ({ switchId: evId, timestamp, interfaces }) => {
      if (evId !== switchId || !Array.isArray(interfaces)) return;
      let inBps = 0;
      let outBps = 0;
      for (const p of interfaces) {
        if (!p.isPhysical) continue;
        inBps += p.inBps || 0;
        outBps += p.outBps || 0;
      }
      const inMbps = Number((inBps / 1e6).toFixed(2));
      const outMbps = Number((outBps / 1e6).toFixed(2));
      const totalMbps = Number((inMbps + outMbps).toFixed(2));
      const time = new Date(timestamp || Date.now()).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      setSeries((prev) => [...prev, { time, inMbps, outMbps, totalMbps }].slice(-60));
    };

    sock.on('switch:ports', onPorts);
    return () => sock.off('switch:ports', onPorts);
  }, [switchId]);

  if (!switchId) return null;

  return (
    <div className="enterprise-panel p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>
            Live Switch Traffic Bandwidth (Mbps)
            {switchName ? <span className="text-cisco-cyan ml-2 font-mono text-xs">({switchName})</span> : null}
          </span>
        </h2>
        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Outbound
          </span>
          <span className="flex items-center gap-1.5 text-cisco-cyan">
            <span className="w-2 h-2 rounded-full bg-cisco-cyan" /> Inbound
          </span>
        </div>
      </div>

      {loading && series.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400">
          Loading switch bandwidth telemetry...
        </div>
      ) : series.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-500">
          Live traffic points appear as SNMP counter deltas arrive (5s intervals).
        </div>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series}>
              <defs>
                <linearGradient id="greenBandwidthFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="cyanBandwidthFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00bceb" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#00bceb" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
              <YAxis stroke="#64748b" fontSize={11} unit=" Mbps" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0a101f',
                  borderColor: '#1e293b',
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="outMbps"
                name="Outbound Mbps"
                stroke="#10b981"
                strokeWidth={2}
                fill="url(#greenBandwidthFill)"
              />
              <Area
                type="monotone"
                dataKey="inMbps"
                name="Inbound Mbps"
                stroke="#00bceb"
                strokeWidth={2}
                fill="url(#cyanBandwidthFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
