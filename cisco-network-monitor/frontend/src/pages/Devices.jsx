import { useCallback, useEffect, useState } from 'react';
import { Cpu, Search } from 'lucide-react';
import ConnectedDeviceFlowChart from '../components/topology/ConnectedDeviceFlowChart';
import { useLiveTopology } from '../hooks/useLiveTopology';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { formatRelativeTime } from '../utils/formatters';

export default function Devices() {
  const [devices, setDevices] = useState([]);
  const [neighbors, setNeighbors] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const { topology, loading: topoLoading, lastSyncAt, refresh: refreshTopology } = useLiveTopology();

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

      <ConnectedDeviceFlowChart
        nodes={topology.nodes}
        edges={topology.edges}
        loading={topoLoading}
        lastSyncAt={lastSyncAt}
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
                {neighbors.map((n) => (
                  <tr key={n._id} className="hover:bg-slate-800/30">
                    <td className="py-2 pr-3 text-slate-300">{n.switchName}</td>
                    <td className="py-2 pr-3 font-mono text-cisco-cyan">{n.localPortName}</td>
                    <td className="py-2 pr-3 font-medium text-white">{n.sysName || n.chassisId}</td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{n.managementIp || 'Unknown'}</td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{n.portId || n.portDesc || '-'}</td>
                    <td className="py-2 capitalize text-emerald-300">{n.deviceType?.replace('_', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConnectedDeviceFlowChart
        nodes={topology.nodes}
        edges={topology.edges}
        loading={topoLoading}
        lastSyncAt={lastSyncAt}
        onRefresh={() => {
          refreshTopology();
          loadDevices();
        }}
        heightClass="h-[520px]"
      />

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
                {filteredDevices.map((d) => (
                  <tr key={d._id} className="hover:bg-slate-800/30">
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
