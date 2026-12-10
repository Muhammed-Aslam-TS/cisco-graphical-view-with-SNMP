import { useState } from 'react';
import { Box, Network, RefreshCw } from 'lucide-react';
import ConnectedDeviceFlowChart from '../components/topology/ConnectedDeviceFlowChart';
import Topology3D from '../components/topology/Topology3D';
import { useLiveTopology } from '../hooks/useLiveTopology';
import { formatBps } from '../utils/formatters';

export default function NetworkTopology() {
  const [mode, setMode] = useState('2d');
  const { topology, loading, lastSyncAt, refresh: loadTopology } = useLiveTopology();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Network Topology</h1>
          <p className="text-sm text-slate-400">
            Live LLDP neighbor links and MAC-table device associations
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-charcoal-800 border border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => setMode('2d')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                mode === '2d' ? 'bg-cisco-cyan/20 text-cisco-cyan' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>2D Topology</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('3d')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                mode === '3d' ? 'bg-cisco-cyan/20 text-cisco-cyan' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D Mode</span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadTopology}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {topology.nodes.length === 0 && !loading ? (
        <div className="enterprise-panel p-10 text-center text-sm text-slate-400">
          No topology nodes discovered yet. Add a switch and ensure LLDP or BRIDGE-MIB MAC tables are active.
        </div>
      ) : mode === '2d' ? (
        <ConnectedDeviceFlowChart
          nodes={topology.nodes}
          edges={topology.edges}
          loading={loading}
          lastSyncAt={lastSyncAt}
          onRefresh={loadTopology}
          heightClass="h-[580px]"
        />
      ) : (
        <Topology3D nodes={topology.nodes} edges={topology.edges} />
      )}

      <div className="enterprise-panel p-5">
        <h2 className="text-sm font-semibold text-white mb-4">
          Discovered Connection Relationships ({topology.edges.length})
        </h2>
        {topology.edges.length === 0 ? (
          <p className="text-xs text-slate-500">No LLDP or MAC port associations discovered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Source Switch</th>
                  <th className="py-2 pr-3">Source Interface</th>
                  <th className="py-2 pr-3">Destination Device</th>
                  <th className="py-2 pr-3">Dest Interface</th>
                  <th className="py-2 pr-3">VLAN</th>
                  <th className="py-2 pr-3">Protocol / Evidence</th>
                  <th className="py-2">Live Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {topology.edges.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-800/30">
                    <td className="py-2 pr-3 text-white font-medium">{e.sourceSwitch}</td>
                    <td className="py-2 pr-3 font-mono text-cisco-cyan">{e.sourceInterface}</td>
                    <td className="py-2 pr-3 text-slate-200">{e.destinationDevice}</td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{e.destinationInterface}</td>
                    <td className="py-2 pr-3 font-mono text-slate-300">{e.vlanId ?? '-'}</td>
                    <td className="py-2 pr-3">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                        {e.protocol?.toUpperCase()} ({e.confidence})
                      </span>
                    </td>
                    <td className="py-2 font-mono text-emerald-400">
                      ↓{formatBps(e.inBps)} ↑{formatBps(e.outBps)}
                    </td>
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
