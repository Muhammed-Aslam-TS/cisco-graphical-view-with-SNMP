import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Pause, Plus, RefreshCw, Trash2, ExternalLink, AlertCircle } from 'lucide-react';
import AddSwitchModal from '../components/switch/AddSwitchModal';
import { useNetwork } from '../context/NetworkContext';
import api from '../services/api';
import { formatRelativeTime } from '../utils/formatters';

export default function Switches() {
  const { switches, refreshSummary } = useNetwork();
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const handlePollNow = async (id) => {
    setBusyId(id);
    setActionError(null);
    try {
      await api.post(`/switches/${id}/poll`);
      await refreshSummary();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Immediate poll failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePolling = async (sw) => {
    setBusyId(sw._id);
    try {
      await api.put(`/switches/${sw._id}`, { pollingEnabled: !sw.pollingEnabled });
      await refreshSummary();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Failed to update polling state');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (sw) => {
    if (!window.confirm(`Delete switch "${sw.name}" (${sw.managementIp}) and its history?`)) return;
    setBusyId(sw._id);
    try {
      await api.delete(`/switches/${sw._id}`);
      await refreshSummary();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Failed to delete switch');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Switch Management</h1>
          <p className="text-sm text-slate-400">
            Configure multiple Cisco Catalyst switches with independent SNMP polling workers
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold text-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Add Switch</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {switches.map((sw) => (
          <div key={sw._id} className="enterprise-panel p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      sw.status === 'online'
                        ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
                        : sw.status === 'offline'
                        ? 'bg-red-500'
                        : 'bg-amber-400'
                    }`}
                  />
                  <h2 className="text-base font-semibold text-white">{sw.name}</h2>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-cisco-cyan">
                    {sw.model}
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  {sw.managementIp} • SNMP{sw.snmpConfigId?.version || 'v3'}
                </p>
              </div>

              <Link
                to={`/switches/${sw._id}`}
                className="flex items-center gap-1 text-xs text-cisco-cyan hover:underline"
              >
                <span>Inspect</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {sw.lastError && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300 font-mono">
                {sw.lastError}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 text-xs">
              <Stat label="Status" value={sw.status?.toUpperCase()} />
              <Stat
                label="Ports Up"
                value={`${sw.portSummary?.up ?? 0} / ${sw.portSummary?.total ?? 0}`}
                mono
              />
              <Stat label="Last Success" value={formatRelativeTime(sw.lastSuccessAt)} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <div className="text-[11px] text-slate-400 font-mono">
                Interval: {(sw.pollingIntervals?.portStatusMs || 5000) / 1000}s
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === sw._id}
                  onClick={() => handlePollNow(sw._id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyId === sw._id ? 'animate-spin' : ''}`} />
                  <span>Poll Now</span>
                </button>

                <button
                  type="button"
                  disabled={busyId === sw._id}
                  onClick={() => handleTogglePolling(sw)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
                >
                  {sw.pollingEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{sw.pollingEnabled ? 'Pause' : 'Resume'}</span>
                </button>

                <button
                  type="button"
                  disabled={busyId === sw._id}
                  onClick={() => handleDelete(sw)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10"
                  title="Delete switch"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <AddSwitchModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => refreshSummary()}
      />
    </div>
  );
}

function Stat({ label, value, mono }) {
  return (
    <div className="enterprise-panel-subtle p-2.5">
      <div className="text-[10px] text-slate-400 uppercase">{label}</div>
      <div className={`text-xs font-semibold text-white mt-0.5 ${mono ? 'font-mono' : ''}`}>{value}</div>
    </div>
  );
}
