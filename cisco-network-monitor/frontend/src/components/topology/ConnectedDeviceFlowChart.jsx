import { useMemo, useState } from 'react';
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  getSmoothStepPath,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  ArrowDownUp,
  ArrowLeftRight,
  HardDrive,
  Monitor,
  RefreshCw,
  Router,
  Server,
  Wifi,
  X,
} from 'lucide-react';
import { formatBps, formatSpeed } from '../../utils/formatters';

function getDeviceIcon(type) {
  switch (type) {
    case 'switch':
      return Server;
    case 'access_point':
      return Wifi;
    case 'router':
      return Router;
    case 'server':
      return HardDrive;
    default:
      return Monitor;
  }
}

function FlowDeviceNode({ data }) {
  const Icon = getDeviceIcon(data.deviceType);
  const isSwitch = data.deviceType === 'switch';
  const online = data.status === 'online';
  const offline = data.status === 'offline';
  const horizontal = data.direction === 'LR';

  const targetPos = horizontal ? Position.Left : Position.Top;
  const sourcePos = horizontal ? Position.Right : Position.Bottom;

  return (
    <div
      className={`rounded-xl border shadow-xl transition min-w-[210px] max-w-[240px] px-3.5 py-2.5 ${
        isSwitch
          ? 'bg-gradient-to-br from-navy-900 via-navy-900 to-charcoal-900 border-cisco-cyan/70 shadow-cisco-cyan/15'
          : offline
          ? 'bg-charcoal-900/95 border-red-500/40'
          : data.hasTraffic
          ? 'bg-charcoal-800 border-emerald-500/50 shadow-emerald-500/10'
          : 'bg-charcoal-800 border-slate-700 hover:border-slate-500'
      }`}
    >
      <Handle type="target" position={targetPos} className="!bg-cisco-cyan !w-2.5 !h-2.5" />

      <div className="flex items-start gap-2.5">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            isSwitch
              ? 'bg-cisco-cyan/20 text-cisco-cyan'
              : offline
              ? 'bg-red-500/15 text-red-400'
              : 'bg-slate-700/70 text-slate-200'
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-white truncate">{data.label}</span>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                online ? 'bg-emerald-400' : offline ? 'bg-red-500' : 'bg-slate-500'
              }`}
              title={data.status || 'unknown'}
            />
          </div>
          <div className="text-[10px] font-mono text-sky-300 truncate mt-0.5">
            {data.ipAddress || 'IP unlearned'}
          </div>
          {data.macAddress && (
            <div className="text-[10px] font-mono text-slate-400 truncate">{data.macAddress}</div>
          )}
        </div>
      </div>

      {/* Live SNMP throughput or switch port summary footer */}
      {isSwitch ? (
        <div className="mt-2 pt-2 border-t border-slate-800/90 flex items-center justify-between text-[10px] font-mono">
          <span className="text-emerald-400">
            {data.portSummary ? `${data.portSummary.up ?? 0}/${data.portSummary.total ?? 0} UP` : data.status}
          </span>
          <span className="text-cisco-cyan">
            {data.totalInBps !== undefined
              ? `↓${formatBps(data.totalInBps)} ↑${formatBps(data.totalOutBps || 0)}`
              : 'SNMP Root'}
          </span>
        </div>
      ) : (
        <div className="mt-2 pt-1.5 border-t border-slate-800/80 space-y-1 text-[10px]">
          <div className="flex items-center justify-between font-mono">
            <span className="text-cisco-cyan">
              {data.portName || '-'}
              {data.vlanId ? ` • V${data.vlanId}` : ''}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded ${
                data.confidence === 'inferred'
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {data.confidence === 'inferred' ? 'Inferred' : 'Direct'}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono text-slate-300">
            <span>
              ↓{formatBps(data.inBps || 0)} ↑{formatBps(data.outBps || 0)}
            </span>
            {data.poeWatts !== null && data.poeWatts !== undefined && data.poeWatts > 0 && (
              <span className="text-amber-300">{data.poeWatts}W</span>
            )}
          </div>
        </div>
      )}

      <Handle type="source" position={sourcePos} className="!bg-emerald-400 !w-2.5 !h-2.5" />
    </div>
  );
}

function LiveSnmpEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const isUp = data?.status === 'up';
  const totalBps = (data?.inBps || 0) + (data?.outBps || 0);
  const activeTraffic = isUp && Boolean(data?.hasTraffic) && totalBps > 0;
  // Scale packet travel duration inversely with real log-throughput (1.1s fast .. 3.4s slow)
  const animDur = activeTraffic
    ? `${Math.max(1.1, Math.min(3.4, 3.6 - Math.log10(Math.max(1000, totalBps)) * 0.3)).toFixed(2)}s`
    : '2.5s';

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />

      {/* Real-SNMP animated packet indicator: only moves when counter delta > 0 */}
      {activeTraffic && (
        <circle r="3.8" fill="#10b981" className="pointer-events-none">
          <animateMotion dur={animDur} repeatCount="indefinite" path={edgePath} />
        </circle>
      )}

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className={`px-2 py-0.5 rounded border text-[10px] font-mono shadow cursor-pointer transition ${
            !isUp
              ? 'bg-red-950/90 border-red-500/40 text-red-300'
              : activeTraffic
              ? 'bg-navy-950/95 border-emerald-500/50 text-emerald-300'
              : 'bg-navy-950/90 border-slate-700 text-slate-300'
          }`}
        >
          <span>{data?.sourceInterface}</span>
          <span className="text-slate-500 mx-1">•</span>
          <span>
            {!isUp
              ? String(data?.status || 'down').toUpperCase()
              : activeTraffic
              ? `↓${formatBps(data.inBps)} ↑${formatBps(data.outBps)}`
              : 'Idle'}
          </span>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { flowDevice: FlowDeviceNode };
const edgeTypes = { snmpFlow: LiveSnmpEdge };

export default function ConnectedDeviceFlowChart({
  nodes = [],
  edges = [],
  loading = false,
  lastSyncAt = null,
  onRefresh,
  title = 'Live SNMP Connected Device Flow Chart',
  subtitle = 'Real-time switch-to-device links, protocol discovery, and live SNMP packet throughput',
  heightClass = 'h-[540px]',
}) {
  const [direction, setDirection] = useState('TB'); // 'TB' or 'LR'
  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'lldp' | 'down'
  const [selectedItem, setSelectedItem] = useState(null); // { kind: 'edge' | 'node', data }

  // Index primary edge per target device so each device node shows live link metrics directly
  const edgeByTarget = useMemo(() => {
    const map = new Map();
    for (const e of edges) {
      if (!map.has(e.target)) map.set(e.target, e);
    }
    return map;
  }, [edges]);

  const filteredEdges = useMemo(
    () =>
      edges.filter((e) => {
        if (filter === 'active') return e.status === 'up' && (e.hasTraffic || (e.inBps || 0) + (e.outBps || 0) > 0);
        if (filter === 'lldp') return e.protocol === 'lldp';
        if (filter === 'down') return e.status !== 'up';
        return true;
      }),
    [edges, filter]
  );

  const visibleNodeIds = useMemo(() => {
    if (filter === 'all') return new Set(nodes.map((n) => n.id));
    const ids = new Set();
    for (const e of filteredEdges) {
      ids.add(e.source);
      ids.add(e.target);
    }
    return ids;
  }, [nodes, filteredEdges, filter]);

  const { flowNodes, flowEdges } = useMemo(() => {
    const keptNodes = nodes.filter((n) => visibleNodeIds.has(n.id));
    const switchNodes = keptNodes.filter((n) => n.type === 'switch');
    const deviceNodes = keptNodes.filter((n) => n.type !== 'switch');

    const positionedNodes = [];
    const horizontal = direction === 'LR';

    if (horizontal) {
      switchNodes.forEach((sw, idx) => {
        positionedNodes.push({
          id: sw.id,
          type: 'flowDevice',
          position: { x: 40, y: 120 + idx * 240 },
          data: { ...sw, deviceType: 'switch', direction },
        });
      });

      const rowsPerCol = Math.max(4, Math.ceil(deviceNodes.length / 2));
      deviceNodes.forEach((dev, idx) => {
        const col = Math.floor(idx / rowsPerCol);
        const row = idx % rowsPerCol;
        const link = edgeByTarget.get(dev.id);
        positionedNodes.push({
          id: dev.id,
          type: 'flowDevice',
          position: { x: 410 + col * 300, y: 30 + row * 140 },
          data: {
            ...dev,
            deviceType: dev.type,
            direction,
            portName: link?.sourceInterface,
            vlanId: link?.vlanId,
            inBps: link?.inBps || 0,
            outBps: link?.outBps || 0,
            hasTraffic: link?.hasTraffic,
            poeWatts: link?.poeWatts ?? null,
          },
        });
      });
    } else {
      switchNodes.forEach((sw, idx) => {
        positionedNodes.push({
          id: sw.id,
          type: 'flowDevice',
          position: { x: 260 + idx * 340, y: 30 },
          data: { ...sw, deviceType: 'switch', direction },
        });
      });

      const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(deviceNodes.length || 1))));
      deviceNodes.forEach((dev, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const link = edgeByTarget.get(dev.id);
        positionedNodes.push({
          id: dev.id,
          type: 'flowDevice',
          position: { x: 30 + col * 265, y: 225 + row * 165 },
          data: {
            ...dev,
            deviceType: dev.type,
            direction,
            portName: link?.sourceInterface,
            vlanId: link?.vlanId,
            inBps: link?.inBps || 0,
            outBps: link?.outBps || 0,
            hasTraffic: link?.hasTraffic,
            poeWatts: link?.poeWatts ?? null,
          },
        });
      });
    }

    const builtEdges = filteredEdges.map((e) => {
      const isUp = e.status === 'up';
      const activeTraffic = isUp && (e.hasTraffic || (e.inBps || 0) + (e.outBps || 0) > 0);
      const hasErrors = (e.inErrors || 0) + (e.outErrors || 0) > 0;
      const stroke = !isUp
        ? '#ef4444'
        : hasErrors
        ? '#f59e0b'
        : activeTraffic
        ? '#10b981'
        : '#00bceb';

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'snmpFlow',
        style: {
          stroke,
          strokeWidth: e.protocol === 'lldp' ? 2.6 : activeTraffic ? 2.1 : 1.5,
          strokeDasharray: !isUp ? '5 4' : undefined,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
        },
        data: e,
      };
    });

    return { flowNodes: positionedNodes, flowEdges: builtEdges };
  }, [nodes, visibleNodeIds, filteredEdges, direction, edgeByTarget]);

  const activeTrafficCount = useMemo(
    () => edges.filter((e) => e.status === 'up' && (e.hasTraffic || (e.inBps || 0) + (e.outBps || 0) > 0)).length,
    [edges]
  );

  return (
    <div className="enterprise-panel overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-800/80 bg-navy-900/70 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cisco-cyan" />
            <span>{title}</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {nodes.filter((n) => n.type !== 'switch').length} devices • {activeTrafficCount} active links
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-charcoal-900 border border-slate-800 p-0.5 text-[11px]">
            {[
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Live Traffic' },
              { id: 'lldp', label: 'LLDP' },
              { id: 'down', label: 'Down' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  filter === item.id
                    ? 'bg-cisco-cyan/20 text-cisco-cyan'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDirection((d) => (d === 'TB' ? 'LR' : 'TB'))}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800"
            title="Switch flow orientation"
          >
            {direction === 'TB' ? (
              <>
                <ArrowLeftRight className="w-3.5 h-3.5 text-cisco-cyan" />
                <span>Left → Right</span>
              </>
            ) : (
              <>
                <ArrowDownUp className="w-3.5 h-3.5 text-cisco-cyan" />
                <span>Top → Down</span>
              </>
            )}
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          )}
        </div>
      </div>

      <div className={`relative ${heightClass} w-full bg-[#060b16]`}>
        {flowNodes.length === 0 && !loading ? (
          <div className="h-full flex items-center justify-center p-6 text-center text-xs text-slate-400">
            No connected devices discovered via SNMP LLDP, BRIDGE/Q-BRIDGE MAC tables, or ARP yet.
          </div>
        ) : (
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            onEdgeClick={(_evt, edge) => setSelectedItem({ kind: 'edge', data: edge.data })}
            onNodeClick={(_evt, node) => setSelectedItem({ kind: 'node', data: node.data })}
            colorMode="dark"
          >
            <Background color="#1e293b" gap={22} />
            <Controls />
            <MiniMap
              nodeColor={(n) => (n.data?.deviceType === 'switch' ? '#00bceb' : '#334155')}
              maskColor="rgba(6,10,20,0.75)"
            />
          </ReactFlow>
        )}

        {/* Top-left live SNMP legend */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-lg bg-navy-950/90 border border-slate-800 px-3 py-1.5 text-[10px] font-mono text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Live SNMP Flow
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cisco-cyan" />
            Link Up (Idle)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            Link Down / Offline
          </span>
          {lastSyncAt && (
            <span className="text-slate-400">
              • Polled {new Date(lastSyncAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        {/* Click Inspector Overlay */}
        {selectedItem && (
          <div className="absolute top-3 right-3 z-20 w-80 enterprise-panel p-4 text-xs space-y-2 border-cisco-cyan/50 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">
                {selectedItem.kind === 'edge' ? 'SNMP Link Communication' : selectedItem.data.label}
              </span>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedItem.kind === 'edge' ? (
              <div className="space-y-1.5 text-slate-300">
                <Row label="Source Switch" value={selectedItem.data.sourceSwitch} />
                <Row label="Local Port" value={selectedItem.data.sourceInterface} mono />
                <Row label="Connected Device" value={selectedItem.data.destinationDevice} />
                <Row label="Remote Port / MAC" value={selectedItem.data.destinationInterface} mono />
                <Row label="Link Status" value={selectedItem.data.status} mono />
                <Row label="Port Speed" value={formatSpeed(selectedItem.data.speedBps)} mono />
                <Row
                  label="VLAN"
                  value={selectedItem.data.vlanId ? `VLAN ${selectedItem.data.vlanId}` : 'Unavailable'}
                  mono
                />
                <Row
                  label="Inbound / Outbound"
                  value={`↓${formatBps(selectedItem.data.inBps)} / ↑${formatBps(selectedItem.data.outBps)}`}
                  mono
                />
                <Row
                  label="Errors (In / Out)"
                  value={`${selectedItem.data.inErrors ?? 0} / ${selectedItem.data.outErrors ?? 0}`}
                  mono
                />
                {selectedItem.data.poeWatts !== null && selectedItem.data.poeWatts !== undefined && (
                  <Row label="PoE Power" value={`${selectedItem.data.poeWatts} W`} mono />
                )}
                <Row
                  label="SNMP Evidence"
                  value={`${selectedItem.data.protocol?.toUpperCase()} (${selectedItem.data.confidence})`}
                />
              </div>
            ) : (
              <div className="space-y-1.5 text-slate-300">
                <Row label="Device Type" value={selectedItem.data.deviceType} />
                <Row label="Status" value={selectedItem.data.status || 'unknown'} mono />
                <Row label="IP Address" value={selectedItem.data.ipAddress || 'Unlearned'} mono />
                {selectedItem.data.macAddress && (
                  <Row label="MAC Address" value={selectedItem.data.macAddress} mono />
                )}
                {selectedItem.data.portName && (
                  <Row label="Switch Port" value={selectedItem.data.portName} mono />
                )}
                {selectedItem.data.vlanId && (
                  <Row label="VLAN" value={`VLAN ${selectedItem.data.vlanId}`} mono />
                )}
                {selectedItem.data.vendor && <Row label="Vendor" value={selectedItem.data.vendor} />}
                <Row
                  label="Live Rate"
                  value={
                    selectedItem.data.deviceType === 'switch'
                      ? `↓${formatBps(selectedItem.data.totalInBps || 0)} / ↑${formatBps(
                          selectedItem.data.totalOutBps || 0
                        )}`
                      : `↓${formatBps(selectedItem.data.inBps || 0)} / ↑${formatBps(
                          selectedItem.data.outBps || 0
                        )}`
                  }
                  mono
                />
                <Row
                  label="Discovery"
                  value={
                    selectedItem.data.confidence === 'inferred'
                      ? 'MAC/ARP (Inferred)'
                      : 'Direct SNMP / LLDP'
                  }
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, mono = false }) {
  return (
    <div className="flex justify-between gap-2 border-b border-slate-800/70 pb-1">
      <span className="text-slate-400">{label}</span>
      <span className={`text-white text-right truncate ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}
