import { useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCheck } from 'lucide-react';
import api from '../services/api';
import { formatRelativeTime } from '../utils/formatters';

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const q = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/network/alerts${q}`);
      setAlerts(res.data.alerts || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [statusFilter]);

  const handleAck = async (id) => {
    await api.post(`/network/alerts/${id}/acknowledge`);
    loadAlerts();
  };

  const handleResolve = async (id) => {
    await api.post(`/network/alerts/${id}/resolve`);
    loadAlerts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Alerts & Events</h1>
          <p className="text-sm text-slate-400">
            Real-time switch reachability, port state, error, PoE fault, and LLDP neighbor alerts
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      <div className="enterprise-panel p-5">
        {loading ? (
          <div className="py-8 text-sm text-slate-400">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">No alerts found.</div>
        ) : (
          <div className="space-y-3">
            {alerts.map((a) => (
              <div
                key={a._id}
                className="p-4 rounded-xl bg-navy-900/75 border border-slate-800 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      a.severity === 'critical'
                        ? 'text-red-400'
                        : a.severity === 'warning'
                        ? 'text-amber-400'
                        : 'text-cisco-cyan'
                    }`}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">{a.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-800 text-slate-300">
                        {a.type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          a.status === 'active'
                            ? 'bg-red-500/15 text-red-300'
                            : a.status === 'acknowledged'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{a.message}</p>
                    <div className="text-[11px] font-mono text-slate-500 mt-1">
                      {a.switchName} {a.interfaceName ? `• ${a.interfaceName}` : ''} •{' '}
                      {formatRelativeTime(a.createdAt)}
                    </div>
                  </div>
                </div>

                {a.status !== 'resolved' && (
                  <div className="flex items-center gap-2">
                    {a.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleAck(a._id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 border border-slate-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Acknowledge</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleResolve(a._id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-xs text-emerald-300 border border-emerald-500/30"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Resolve</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
