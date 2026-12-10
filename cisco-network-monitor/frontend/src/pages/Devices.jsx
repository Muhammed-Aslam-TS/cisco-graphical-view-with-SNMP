import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Cpu, Search } from 'lucide-react';
import Switch3DViewer from '../components/switch3d/Switch3DViewer';
import { PortDetailsInline } from '../components/ports/PortDetailsPanel';
import DevicePortalModal from '../components/devices/DevicePortalModal';
import ConnectedDeviceFlowChart from '../components/topology/ConnectedDeviceFlowChart';
import { useLiveTopology } from '../hooks/useLiveTopology';
import { useSwitchPorts } from '../hooks/useSwitchPorts';
import { useNetwork } from '../context/NetworkContext';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { formatRelativeTime } from '../utils/formatters';

export default function Devices() {
  const { switches, selectedSwitchId, setSelectedSwitchId } = useNetwork();
  const [devices, setDevices] = useState([]);
  const [neighbors, setNeighbors] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [show3DView, setShow3DView] = useState(true);
  const [portalDevice, setPortalDevice] = useState(null);

  const activeSwitch = useMemo(
    () => switches.find((s) => s._id === selectedSwitchId) || switches[0] || null,
    [switches, selectedSwitchId]
  );

  const { livePorts, currentSelectedPort, setSelectedPort, selectPortByIfIndex } =
    useSwitchPorts(activeSwitch?._id);

  const { topology, loading: topoLoading, lastSyncAt, refresh: refreshTopology } =
    useLiveTopology(activeSwitch?._id || null, true);

  const loadDevices = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/network/devices');
      setDevices(res.data.devices || []);
      setNeighbors(res.data.neighbors || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
    const sock = getSocket();
    if (sock) {
      sock.on('switch:topology', loadDevices);
      return () => sock.off('switch:topology', loadDevices);
    }
    return undefined;
  }, [loadDevices]);

  const q = search.trim().toLowerCase();
  const filteredDevices = devices.filter(
    (d) =>
      !q ||
      (d.macAddress || '').toLowerCase().includes(q) ||
      (d.ipAddress || '').toLowerCase().includes(q) ||
      (d.hostname || '').toLowerCase().includes(q) ||
      (d.vendor || '').toLowerCase().includes(q) ||
      (d.interfaceName || '').toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Connected Devices</h1>
          <p className="text-sm text-slate-400">
            Devices discovered via LLDP neighbors, BRIDGE/Q-BRIDGE MAC tables, and ARP entries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {switches.length > 0 && (
            <button
              type="button"
              onClick={() => setShow3DView((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition ${
                show3DView
                  ? 'bg-cisco-cyan/20 text-cisco-cyan border-cisco-cyan/40'
                  : 'bg-charcoal-800 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>{show3DView ? 'Hide 3D Switch View' : 'Show 3D Switch View'}</span>
            </button>
          )}

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter IP, MAC, hostname, vendor..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white focus:border-cisco-cyan outline-none"
            />
          </div>
        </div>
      </div>

      {show3DView && activeSwitch && (
        <div className="space-y-4">
          <Switch3DViewer
            switchData={activeSwitch}
            ports={livePorts}
            selectedIfIndex={currentSelectedPort?.ifIndex}
            onSelectPort={(port) => setSelectedPort(port)}
          />
          <PortDetailsInline port={currentSelectedPort} />
        </div>
      )}

      <ConnectedDeviceFlowChart
        nodes={topology.nodes}
        edges={topology.edges}
        loading={topoLoading}
        lastSyncAt={lastSyncAt}
        selectedSwitchId={activeSwitch?._id}
        selectedIfIndex={currentSelectedPort?.ifIndex}
        onSelectPortLink={({ switchId, ifIndex }) => {
          if (switchId && switchId !== activeSwitch?._id) setSelectedSwitchId(switchId);
          selectPortByIfIndex(ifIndex);
        }}
        onOpenDevicePortal={(deviceData) => setPortalDevice(deviceData)}
        onRefresh={() => {
          refreshTopology();
          loadDevices();
        }}
        heightClass="h-[520px]"
      />

      <div className="enterprise-panel p-5">
        <h2 className="text-sm font-semibold text-white mb-4">
          LLDP Directly Connected Neighbors ({neighbors.length})
        </h2>
        {neighbors.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No active LLDP neighbors discovered.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Switch</th>
                  <th className="py-2 pr-3">Local Port</th>
                  <th className="py-2 pr-3">System Name</th>
                  <th className="py-2 pr-3">Mgmt IP</th>
                  <th className="py-2 pr-3">Remote Port</th>
                  <th className="py-2">Device Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {neighbors.map((n) => {
                  const isSel =
                    currentSelectedPort?.ifIndex === n.localIfIndex &&
                    n.switchId?.toString() === activeSwitch?._id;
                  return (
                    <tr
                      key={n._id}
                      onClick={() => {
                        if (n.switchId && n.switchId !== activeSwitch?._id) {
                          setSelectedSwitchId(n.switchId);
                        }
                        selectPortByIfIndex(n.localIfIndex);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setPortalDevice({
                          label: n.sysName || n.chassisId,
                          ipAddress: n.managementIp || '',
                          macAddress: n.chassisId,
                          deviceType: n.deviceType || 'unknown',
                          portName: n.localPortName,
                        });
                      }}
                      title="Click to highlight port in 3D • Right-click to access device portal"
                      className={`cursor-pointer transition ${
                        isSel ? 'bg-cisco-cyan/15' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="py-2 pr-3 text-slate-300">{n.switchName}</td>
                      <td className="py-2 pr-3 font-mono text-cisco-cyan">{n.localPortName}</td>
                      <td className="py-2 pr-3 font-medium text-white">{n.sysName || n.chassisId}</td>
                      <td className="py-2 pr-3 font-mono text-slate-300">{n.managementIp || 'Unknown'}</td>
                      <td className="py-2 pr-3 font-mono text-slate-300">{n.portId || n.portDesc || '-'}</td>
                      <td className="py-2 capitalize text-emerald-300">{n.deviceType?.replace('_', ' ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="enterprise-panel p-5">
        <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-cisco-cyan" />
          <span>Discovered Endpoints ({filteredDevices.length})</span>
        </h2>

        {loading ? (
          <div className="py-8 text-sm text-slate-400">Loading MAC & ARP tables...</div>
        ) : filteredDevices.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No discovered MAC/ARP endpoints match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">MAC Address</th>
                  <th className="py-2 pr-3">IP Address</th>
                  <th className="py-2 pr-3">Hostname / Vendor</th>
                  <th className="py-2 pr-3">Connected Switch</th>
                  <th className="py-2 pr-3">Port</th>
                  <th className="py-2 pr-3">VLAN</th>
                  <th className="py-2 pr-3">Evidence</th>
                  <th className="py-2">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredDevices.map((d) => {
                  const isSel =
                    currentSelectedPort?.ifIndex === d.ifIndex &&
                    d.switchId?.toString() === activeSwitch?._id;
                  return (
                    <tr
                      key={d._id}
                      onClick={() => {
                        if (d.switchId && d.switchId !== activeSwitch?._id) {
                          setSelectedSwitchId(d.switchId);
                        }
                        selectPortByIfIndex(d.ifIndex);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setPortalDevice({
                          label: d.hostname || d.ipAddress || d.macAddress,
                          hostname: d.hostname,
                          ipAddress: d.ipAddress || '',
                          macAddress: d.macAddress,
                          deviceType: d.deviceType || 'workstation',
                          portName: d.interfaceName,
                          vlanId: d.vlanId,
                        });
                      }}
                      title="Click to highlight port in 3D • Right-click to access device portal"
                      className={`cursor-pointer transition ${
                        isSel ? 'bg-cisco-cyan/15' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="py-2 pr-3 font-mono text-white">{d.macAddress}</td>
                      <td className="py-2 pr-3 font-mono text-cisco-cyan">{d.ipAddress || 'Unknown'}</td>
                      <td className="py-2 pr-3">
                        <div className="text-slate-200">{d.hostname || d.vendor || 'Unknown'}</div>
                        <div className="text-[10px] text-slate-500 capitalize">
                          {d.deviceType?.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="py-2 pr-3 text-slate-300">{d.switchName}</td>
                      <td className="py-2 pr-3 font-mono text-slate-300">{d.interfaceName || '-'}</td>
                      <td className="py-2 pr-3 font-mono text-slate-300">{d.vlanId ?? '-'}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                            d.confidence === 'direct'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {d.source} ({d.confidence})
                        </span>
                      </td>
                      <td className="py-2 text-slate-400">{formatRelativeTime(d.lastSeenAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DevicePortalModal device={portalDevice} onClose={() => setPortalDevice(null)} />
    </div>
  );
}
