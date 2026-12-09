import { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Monitor, Router, Server, Wifi } from 'lucide-react';
import { formatBps } from '../../utils/formatters';

function DeviceNode({ data }) {
  const iconMap = {
    switch: Server,
    access_point: Wifi,
    router: Router,
    server: Server,
    workstation: Monitor,
  };
  const Icon = iconMap[data.deviceType] || Monitor;
  const isSwitch = data.deviceType === 'switch';
  const online = data.status === 'online';

  return (
    <div
      className={`px-3.5 py-2.5 rounded-xl border min-w-[175px] shadow-lg transition ${
        isSwitch
          ? 'bg-navy-900 border-cisco-cyan/60 shadow-cisco-cyan/10'
          : 'bg-charcoal-800 border-slate-700'
      }`}
    >
      <Handle type="target" position={Position.Top} className="!bg-cisco-cyan !w-2 !h-2" />
      <div className="flex items-center gap-2.5">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center ${
            isSwitch ? 'bg-cisco-cyan/20 text-cisco-cyan' : 'bg-slate-700/70 text-slate-200'
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate max-w-[140px]">{data.label}</div>
          <div className="text-[10px] font-mono text-slate-400 truncate">
            {data.ipAddress || data.macAddress || data.deviceType}
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1">
          <span className={`w-1.5 h-1.5 rounded-full ${online ? 'bg-emerald-400' : 'bg-red-400'}`} />
          <span className="text-slate-300 capitalize">{data.status || 'unknown'}</span>
        </span>
        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
          {data.confidence === 'inferred' ? 'Inferred' : 'Direct'}
        </span>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-emerald-400 !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = { device: DeviceNode };

export default function Topology2D({ nodes = [], edges = [] }) {
  const [selectedEdge, setSelectedEdge] = useState(null);

  const flowNodes = useMemo(() => {
    const switches = nodes.filter((n) => n.type === 'switch');
    const others = nodes.filter((n) => n.type !== 'switch');

    const positioned = [];
    switches.forEach((sw, idx) => {
      positioned.push({
        id: sw.id,
        type: 'device',
        position: { x: 180 + idx * 320, y: 80 },
        data: { ...sw, deviceType: 'switch' },
      });
    });

    const cols = Math.max(3, Math.ceil(Math.sqrt(others.length || 1)));
    others.forEach((dev, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      positioned.push({
        id: dev.id,
        type: 'device',
        position: { x: 80 + col * 240, y: 290 + row * 150 },
        data: { ...dev, deviceType: dev.type },
      });
    });

    return positioned;
  }, [nodes]);

  const flowEdges = useMemo(
    () =>
      edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: e.status === 'up' || e.hasTraffic,
        label: e.sourceInterface,
        labelStyle: { fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' },
        labelBgStyle: { fill: '#0a101f', fillOpacity: 0.85 },
        style: {
          stroke: e.status === 'up' ? (e.hasTraffic ? '#10b981' : '#00bceb') : '#64748b',
          strokeWidth: e.protocol === 'lldp' ? 2.4 : 1.5,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: e.status === 'up' ? '#00bceb' : '#64748b',
        },
        data: e,
      })),
    [edges]
  );

  return (
    <div className="relative h-[580px] enterprise-panel overflow-hidden">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        onEdgeClick={(_evt, edge) => setSelectedEdge(edge.data)}
        colorMode="dark"
      >
        <Background color="#1e293b" gap={20} />
        <Controls />
        <MiniMap
          nodeColor={(n) => (n.data?.deviceType === 'switch' ? '#00bceb' : '#334155')}
          maskColor="rgba(6,10,20,0.75)"
        />
      </ReactFlow>

      {selectedEdge && (
        <div className="absolute top-4 right-4 z-10 w-80 enterprise-panel p-4 text-xs space-y-2 border-cisco-cyan/40">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Link Telemetry</span>
            <button
              type="button"
              onClick={() => setSelectedEdge(null)}
              className="text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="space-y-1.5 text-slate-300">
            <Info label="Source Switch" value={selectedEdge.sourceSwitch} />
            <Info label="Source Interface" value={selectedEdge.sourceInterface} mono />
            <Info label="Destination" value={selectedEdge.destinationDevice} />
            <Info label="Dest Interface" value={selectedEdge.destinationInterface} mono />
            <Info label="Status" value={selectedEdge.status} />
            <Info label="VLAN" value={selectedEdge.vlanId ? `VLAN ${selectedEdge.vlanId}` : 'N/A'} mono />
            <Info label="Discovery" value={`${selectedEdge.protocol?.toUpperCase()} (${selectedEdge.confidence})`} />
            <Info
              label="Traffic"
              value={`↓ ${formatBps(selectedEdge.inBps)} / ↑ ${formatBps(selectedEdge.outBps)}`}
              mono
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Info({ label, value, mono }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-400">{label}</span>
      <span className={`text-right truncate ${mono ? 'font-mono text-cisco-cyan' : ''}`}>{value}</span>
    </div>
  );
}
