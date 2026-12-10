import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Plus, ServerCrash } from 'lucide-react';
import Switch3DViewer from '../components/switch3d/Switch3DViewer';
import SwitchHealthAnalytics from '../components/charts/SwitchHealthAnalytics';
import SwitchBandwidthChart from '../components/charts/SwitchBandwidthChart';
import ConnectedDeviceFlowChart from '../components/topology/ConnectedDeviceFlowChart';
import { PortDetailsInline } from '../components/ports/PortDetailsPanel';
import AddSwitchModal from '../components/switch/AddSwitchModal';
import { useLiveTopology } from '../hooks/useLiveTopology';
import { useNetwork } from '../context/NetworkContext';
import api from '../services/api';
import { formatBps, formatRelativeTime, formatSpeed, ledColorMeta } from '../utils/formatters';

export default function Dashboard() {
  const {
    switches,
    selectedSwitchId,
    setSelectedSwitchId,
    recentAlerts,
    portsBySwitch,
    refreshSummary,
    error,
  } = useNetwork();
  const [fetchedPorts, setFetchedPorts] = useState([]);
  const [selectedPort, setSelectedPort] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const activeSwitch = useMemo(
    () => switches.find((s) => s._id === selectedSwitchId) || switches[0] || null,
    [switches, selectedSwitchId]
  );

  const {
    topology,
    loading: topoLoading,
    lastSyncAt: topoSyncAt,
    refresh: refreshTopology,
  } = useLiveTopology(activeSwitch?._id || null, Boolean(activeSwitch?._id));

  useEffect(() => {
    let active = true;
    async function loadPorts() {
      if (!activeSwitch?._id) {
        setFetchedPorts([]);
        return;
      }
      try {
        const res = await api.get(`/switches/${activeSwitch._id}/ports`);
        if (active) setFetchedPorts(res.data.ports || []);
      } catch {
        if (active) setFetchedPorts([]);
      }
    }
    loadPorts();
    return () => {
      active = false;
    };
  }, [activeSwitch?._id]);

  const livePorts = useMemo(() => {
    if (!activeSwitch) return [];
    return portsBySwitch[activeSwitch._id] || fetchedPorts;
  }, [activeSwitch, portsBySwitch, fetchedPorts]);

  const physicalPorts = useMemo(
    () =>
      livePorts
        .filter((p) => p.isPhysical)
        .sort((a, b) => (a.portNumber ?? a.ifIndex) - (b.portNumber ?? b.ifIndex)),
    [livePorts]
  );

  const currentSelectedPort = useMemo(() => {
    if (!selectedPort) return physicalPorts[0] || null;
    return livePorts.find((p) => p.ifIndex === selectedPort.ifIndex) || physicalPorts[0] || selectedPort;
  }, [selectedPort, livePorts, physicalPorts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Network Operations Overview</h1>
          <p className="text-sm text-slate-400">
            Real-time SNMPv3/v2c telemetry across physical Cisco Catalyst switches
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold text-xs transition"
        >
          <Plus className="w-4 h-4" />
          <span>Add Cisco Switch</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {error}
        </div>
      )}

      {switches.length === 0 ? (
        <div className="enterprise-panel p-12 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center">
            <ServerCrash className="w-7 h-7 text-cisco-cyan" />
          </div>
          <h2 className="text-lg font-semibold text-white">No Physical Switches Configured</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Add your Cisco Catalyst 1300 (C1300-24P-4G) switch with SNMPv3 credentials to start live 3D port visualization, traffic telemetry, and LLDP topology discovery.
          </p>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cisco-cyan text-navy-950 font-semibold text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Switch</span>
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {switches.map((sw) => (
                <button
                  key={sw._id}
                  type="button"
                  onClick={() => setSelectedSwitchId(sw._id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition shrink-0 ${
                    activeSwitch?._id === sw._id
                      ? 'bg-cisco-cyan/15 text-cisco-cyan border-cisco-cyan/40'
                      : 'bg-charcoal-800 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sw.status === 'online'
                        ? 'bg-emerald-400'
                        : sw.status === 'offline'
                        ? 'bg-red-500'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span>{sw.name}</span>
                  <span className="font-mono text-[11px] text-slate-400">{sw.managementIp}</span>
                </button>
              ))}
            </div>

            {activeSwitch && (
              <Link
                to={`/switches/${activeSwitch._id}`}
                className="text-xs text-cisco-cyan hover:underline flex items-center gap-1"
              >
                <span>Open Full Switch Telemetry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

          {activeSwitch?.status === 'offline' && activeSwitch?.lastError && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-center justify-between gap-4">
              <div>
                <span className="font-semibold">SNMP Connection Error ({activeSwitch.name}): </span>
                <span className="font-mono">{activeSwitch.lastError}</span>
              </div>
              <span className="text-slate-400 shrink-0">
                Last attempt: {formatRelativeTime(activeSwitch.lastPolledAt)}
              </span>
            </div>
          )}

          <Switch3DViewer
            switchData={activeSwitch}
            ports={livePorts}
            selectedIfIndex={currentSelectedPort?.ifIndex}
            onSelectPort={(port) => setSelectedPort(port)}
          />

          <PortDetailsInline port={currentSelectedPort} />

          <SwitchHealthAnalytics switchId={activeSwitch?._id} switchName={activeSwitch?.name} />

          <SwitchBandwidthChart switchId={activeSwitch?._id} switchName={activeSwitch?.name} />

          <ConnectedDeviceFlowChart
            nodes={topology.nodes}
            edges={topology.edges}
            loading={topoLoading}
            lastSyncAt={topoSyncAt}
            onRefresh={refreshTopology}
            title={`Connected Device Flow (${activeSwitch?.name || 'Switch'})`}
            heightClass="h-[460px]"
          />

          <div className="enterprise-panel p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white">
                Physical Interfaces ({physicalPorts.length})
              </h2>
              <span className="text-xs text-slate-400">Click any row to inspect &amp; highlight in 3D</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Port</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">IP Address</th>
                    <th className="py-2 pr-3">Status</th>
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
                    const isSel = currentSelectedPort?.ifIndex === p.ifIndex;
                    return (
                      <tr
                        key={p.ifIndex}
                        onClick={() => setSelectedPort(p)}
                        className={`cursor-pointer transition ${
                          isSel ? 'bg-cisco-cyan/10' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 pr-3 font-mono text-slate-300">{p.portNumber ?? '-'}</td>
                        <td className="py-2 pr-3 font-mono text-white">{p.name}</td>
                        <td className="py-2 pr-3 font-mono text-sky-300">
                          {p.interfaceIp || (p.connectedIps?.length ? p.connectedIps.join(', ') : '-')}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] ${meta.badgeClass}`}
                          >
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
        </>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="enterprise-panel p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white">Monitored Switch Fleet</h2>
            <Link to="/switches" className="text-xs text-cisco-cyan hover:underline">
              Manage Switches
            </Link>
          </div>
          {switches.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No switches registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Switch</th>
                    <th className="py-2 pr-3">IP</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Ports Up</th>
                    <th className="py-2">Last Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {switches.map((sw) => (
                    <tr key={sw._id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-medium text-white">
                        <Link to={`/switches/${sw._id}`} className="hover:text-cisco-cyan">
                          {sw.name}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">{sw.managementIp}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            sw.status === 'online'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : sw.status === 'offline'
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {sw.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">
                        {sw.portSummary?.up ?? 0} / {sw.portSummary?.total ?? 0}
                      </td>
                      <td className="py-2.5 text-slate-400">{formatRelativeTime(sw.lastSuccessAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="enterprise-panel p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white">Recent Network Alerts</h2>
            <Link to="/alerts" className="text-xs text-cisco-cyan hover:underline">
              View All
            </Link>
          </div>
          {recentAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No alerts recorded.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {recentAlerts.map((a) => (
                <div
                  key={a._id}
                  className="p-3 rounded-lg bg-navy-900/70 border border-slate-800/80 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        a.severity === 'critical'
                          ? 'text-red-400'
                          : a.severity === 'warning'
                          ? 'text-amber-400'
                          : 'text-cisco-cyan'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-semibold text-white">{a.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{a.message}</div>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0 font-mono">
                    {formatRelativeTime(a.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AddSwitchModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={() => refreshSummary()}
      />
    </div>
  );
}
