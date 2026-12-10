import { useEffect, useMemo, useRef, useState } from 'react';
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
  ReactFlowProvider,
  getSmoothStepPath,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  ArrowDownUp,
  ArrowLeftRight,
  Copy,
  ExternalLink,
  Globe,
  RefreshCw,
  X,
} from 'lucide-react';
import DevicePortalModal from '../devices/DevicePortalModal';
import { formatBps, formatSpeed } from '../../utils/formatters';

function HardwareShapeSvg({ type, status, hasTraffic }) {
  const led =
    status === 'online'
      ? hasTraffic
        ? '#10b981'
        : '#00bceb'
      : status === 'offline'
      ? '#ef4444'
      : '#64748b';

  if (type === 'switch') {
    // 1U Rack-mount Cisco Switch chassis shape
    return (
      <svg viewBox="0 0 180 42" className="w-full h-11 drop-shadow">
        {/* Rack ears */}
        <rect x="2" y="9" width="7" height="24" rx="1.5" fill="#334155" stroke="#475569" strokeWidth="1" />
        <rect x="171" y="9" width="7" height="24" rx="1.5" fill="#334155" stroke="#475569" strokeWidth="1" />
        {/* Main 1U chassis */}
        <rect x="9" y="6" width="162" height="30" rx="3" fill="#0f172a" stroke="#00bceb" strokeWidth="1.2" />
        <line x1="11" y1="9" x2="169" y2="9" stroke="#00bceb" strokeWidth="1.5" opacity="0.8" />
        {/* Status LED */}
        <circle cx="17" cy="17" r="2.2" fill={led} />
        <circle cx="17" cy="24" r="2" fill="#475569" />
        {/* Console RJ-45 */}
        <rect x="24" y="15" width="7" height="11" rx="1" fill="#0284c7" stroke="#38bdf8" strokeWidth="0.6" />
        {/* 2x12 RJ-45 copper port matrix (structural silhouette) */}
        {Array.from({ length: 12 }).map((_, c) => (
          <g key={c}>
            <rect
              x={36 + c * 8.2}
              y="13"
              width="6"
              height="6"
              rx="0.8"
              fill="#020617"
              stroke="#475569"
              strokeWidth="0.7"
            />
            <rect
              x={36 + c * 8.2}
              y="22"
              width="6"
              height="6"
              rx="0.8"
              fill="#020617"
              stroke="#475569"
              strokeWidth="0.7"
            />
          </g>
        ))}
        {/* 4x SFP uplinks */}
        {Array.from({ length: 4 }).map((_, s) => (
          <rect
            key={s}
            x={138 + s * 7.5}
            y="17"
            width="5.5"
            height="8"
            rx="0.8"
            fill="#1e293b"
            stroke="#64748b"
            strokeWidth="0.8"
          />
        ))}
      </svg>
    );
  }

  if (type === 'access_point') {
    // Circular Ceiling Wireless Access Point with glowing status LED ring
    return (
      <svg viewBox="0 0 120 46" className="w-full h-11 drop-shadow">
        {/* RF wave arcs */}
        <path d="M26 16 Q21 23 26 30" fill="none" stroke={led} strokeWidth="1.2" opacity="0.55" />
        <path d="M20 11 Q13 23 20 35" fill="none" stroke={led} strokeWidth="1.1" opacity="0.3" />
        <path d="M94 16 Q99 23 94 30" fill="none" stroke={led} strokeWidth="1.2" opacity="0.55" />
        <path d="M100 11 Q107 23 100 35" fill="none" stroke={led} strokeWidth="1.1" opacity="0.3" />
        {/* Disc chassis */}
        <ellipse cx="60" cy="24" rx="26" ry="17" fill="#1e293b" stroke="#64748b" strokeWidth="1.2" />
        <ellipse cx="60" cy="22" rx="22" ry="13.5" fill="#0f172a" stroke="#334155" strokeWidth="1" />
        {/* Glowing center ring */}
        <circle cx="60" cy="22" r="7" fill="#020617" stroke={led} strokeWidth="2" />
        <circle cx="60" cy="22" r="2.3" fill={led} />
      </svg>
    );
  }

  if (type === 'router') {
    // Enterprise Router with dual antennas and WAN/LAN ports
    return (
      <svg viewBox="0 0 140 46" className="w-full h-11 drop-shadow">
        {/* Dual antennas */}
        <rect x="28" y="3" width="4" height="17" rx="1.5" fill="#475569" />
        <rect x="108" y="3" width="4" height="17" rx="1.5" fill="#475569" />
        <circle cx="30" cy="4" r="2" fill={led} />
        <circle cx="110" cy="4" r="2" fill={led} />
        {/* Router chassis */}
        <rect x="18" y="18" width="104" height="22" rx="3" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
        <circle cx="28" cy="29" r="2.2" fill={led} />
        <rect x="37" y="25" width="12" height="8" rx="1" fill="#0284c7" />
        {[0, 1, 2, 3].map((p) => (
          <rect
            key={p}
            x={56 + p * 14}
            y="25"
            width="10"
            height="8"
            rx="1"
            fill="#020617"
            stroke="#10b981"
            strokeWidth="0.9"
          />
        ))}
      </svg>
    );
  }

  if (type === 'server') {
    // Rack-Mount Server with 4 hot-swap drive bays + status LEDs
    return (
      <svg viewBox="0 0 150 46" className="w-full h-11 drop-shadow">
        <rect x="8" y="8" width="134" height="30" rx="2.5" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
        {/* 4 Hot-swap HDD/NVMe bays */}
        {[0, 1, 2, 3].map((bay) => (
          <g key={bay}>
            <rect
              x={14 + bay * 26}
              y="13"
              width="22"
              height="20"
              rx="1.5"
              fill="#1e293b"
              stroke="#334155"
              strokeWidth="0.9"
            />
            <line x1={17 + bay * 26} y1="18" x2={33 + bay * 26} y2="18" stroke="#020617" strokeWidth="1.5" />
            <line x1={17 + bay * 26} y1="22" x2={33 + bay * 26} y2="22" stroke="#020617" strokeWidth="1.5" />
            <circle cx={32 + bay * 26} cy="28" r="1.6" fill={bay < 3 ? led : '#38bdf8'} />
          </g>
        ))}
        {/* Power switch & vent panel */}
        <rect x="120" y="13" width="16" height="20" rx="1.5" fill="#020617" />
        <circle cx="128" cy="23" r="3.2" fill="#0f172a" stroke={led} strokeWidth="1.4" />
      </svg>
    );
  }

  // Workstation / Desktop PC monitor + tower shape
  return (
    <svg viewBox="0 0 130 46" className="w-full h-11 drop-shadow">
      {/* Widescreen Display */}
      <rect x="26" y="4" width="54" height="30" rx="2.5" fill="#1e293b" stroke="#64748b" strokeWidth="1.2" />
      <rect x="30" y="7" width="46" height="22" rx="1" fill="#09152b" />
      {/* Active screen trace */}
      <polyline
        points="34,23 43,19 51,21 60,13 72,16"
        fill="none"
        stroke={led}
        strokeWidth="1.5"
        opacity="0.85"
      />
      {/* Stand + base */}
      <rect x="50" y="34" width="6" height="5" fill="#475569" />
      <rect x="40" y="39" width="26" height="3" rx="1" fill="#64748b" />
      {/* Side PC Mini-Tower */}
      <rect x="88" y="8" width="18" height="34" rx="2" fill="#0f172a" stroke="#475569" strokeWidth="1.1" />
      <circle cx="97" cy="14" r="2" fill={led} />
      <line x1="92" y1="22" x2="102" y2="22" stroke="#334155" strokeWidth="1.5" />
      <line x1="92" y1="26" x2="102" y2="26" stroke="#334155" strokeWidth="1.5" />
    </svg>
  );
}

function FlowDeviceNode({ data }) {
  const isSwitch = Boolean(data.isMonitoredSwitch);
  const online = data.status === 'online';
  const offline = data.status === 'offline';
  const horizontal = data.direction === 'LR';

  const targetPos = horizontal ? Position.Left : Position.Top;
  const sourcePos = horizontal ? Position.Right : Position.Bottom;

  return (
    <div
      className={`rounded-xl border shadow-xl transition min-w-[215px] max-w-[245px] px-3 py-2.5 cursor-pointer ${
        data.isSelected
          ? 'bg-navy-900 border-cisco-cyan ring-2 ring-cisco-cyan/40 shadow-cisco-cyan/25'
          : isSwitch
          ? 'bg-gradient-to-br from-navy-900 via-navy-900 to-charcoal-900 border-cisco-cyan/70 shadow-cisco-cyan/15'
          : offline
          ? 'bg-charcoal-900/95 border-red-500/40'
          : data.hasTraffic
          ? 'bg-charcoal-800 border-emerald-500/50 shadow-emerald-500/10'
          : 'bg-charcoal-800 border-slate-700 hover:border-slate-500'
      }`}
    >
      <Handle type="target" position={targetPos} className="!bg-cisco-cyan !w-2.5 !h-2.5" />

      {/* Physical Component Shape Illustration */}
      <div className="mb-2 rounded-lg bg-navy-950/75 border border-slate-800/90 px-2 py-1">
        <HardwareShapeSvg
          type={data.deviceType}
          status={data.status}
          hasTraffic={Boolean(data.hasTraffic)}
        />
      </div>

      <div className="min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-semibold text-white truncate">{data.label}</span>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              online ? 'bg-emerald-400' : offline ? 'bg-red-500' : 'bg-slate-500'
            }`}
            title={data.status || 'unknown'}
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono mt-0.5">
          <span className="text-sky-300 truncate">{data.ipAddress || 'IP unlearned'}</span>
          {data.macAddress && (
            <span className="text-slate-400 truncate">{data.macAddress}</span>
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
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  // Anchor label near each target device stem so parallel bus lines never overlap labels
  const isHorizontal = targetPosition === Position.Left;
  const lx = isHorizontal ? targetX - 68 : targetX;
  const ly = isHorizontal ? targetY : targetY - 22;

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
            transform: `translate(-50%, -50%) translate(${lx}px,${ly}px)`,
            pointerEvents: 'all',
          }}
          className={`px-2 py-0.5 rounded border text-[10px] font-mono shadow cursor-pointer transition whitespace-nowrap ${
            data?.isSelected
              ? 'bg-cisco-cyan/25 border-cisco-cyan text-white ring-1 ring-cisco-cyan/50'
              : !isUp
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
  selectedSwitchId = null,
  selectedIfIndex = null,
  onSelectPortLink,
  onOpenDevicePortal,
  title = 'Live SNMP Connected Device Flow Chart',
  subtitle = 'Right-click any device to access its portal & authentication • Click to inspect live SNMP',
  heightClass = 'h-[540px]',
}) {
  const [direction, setDirection] = useState('TB'); // 'TB' or 'LR'
  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'lldp' | 'down'
  const [selectedItem, setSelectedItem] = useState(null); // { kind: 'edge' | 'node', data }
  const [contextMenu, setContextMenu] = useState(null); // { x, y, node }
  const [internalPortalDevice, setInternalPortalDevice] = useState(null);
  const canvasWrapRef = useRef(null);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const closeMenu = () => setContextMenu(null);
    const onKey = (e) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const openPortal = (deviceData) => {
    setContextMenu(null);
    if (onOpenDevicePortal) {
      onOpenDevicePortal(deviceData);
    } else {
      setInternalPortalDevice(deviceData);
    }
  };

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
    // Only locally monitored root switches go in Row 0; LLDP remote neighbor switches sit with devices below
    const switchNodes = keptNodes.filter((n) => Boolean(n.switchId));
    const deviceNodes = keptNodes.filter((n) => !n.switchId);

    const isEdgeSelected = (e) =>
      selectedIfIndex !== null &&
      selectedIfIndex !== undefined &&
      e?.ifIndex === selectedIfIndex &&
      (!selectedSwitchId || e.switchId === selectedSwitchId);

    const positionedNodes = [];
    const horizontal = direction === 'LR';

    if (horizontal) {
      switchNodes.forEach((sw, idx) => {
        positionedNodes.push({
          id: sw.id,
          type: 'flowDevice',
          position: { x: 40, y: 140 + idx * 240 },
          data: { ...sw, deviceType: 'switch', isMonitoredSwitch: true, direction },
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
          position: { x: 420 + col * 345, y: 30 + row * 195 },
          data: {
            ...dev,
            deviceType: dev.type,
            direction,
            switchId: link?.switchId || null,
            ifIndex: link?.ifIndex ?? null,
            portName: link?.sourceInterface,
            vlanId: link?.vlanId,
            inBps: link?.inBps || 0,
            outBps: link?.outBps || 0,
            hasTraffic: link?.hasTraffic,
            poeWatts: link?.poeWatts ?? null,
            isSelected: isEdgeSelected(link),
          },
        });
      });
    } else {
      const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(deviceNodes.length || 1))));
      const totalWidth = Math.max(1, cols - 1) * 280;
      switchNodes.forEach((sw, idx) => {
        const rootX =
          switchNodes.length === 1
            ? Math.round(totalWidth / 2)
            : 140 + idx * 360;
        positionedNodes.push({
          id: sw.id,
          type: 'flowDevice',
          position: { x: rootX, y: 20 },
          data: { ...sw, deviceType: 'switch', isMonitoredSwitch: true, direction },
        });
      });

      deviceNodes.forEach((dev, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const link = edgeByTarget.get(dev.id);
        positionedNodes.push({
          id: dev.id,
          type: 'flowDevice',
          position: { x: 30 + col * 280, y: 265 + row * 215 },
          data: {
            ...dev,
            deviceType: dev.type,
            direction,
            switchId: link?.switchId || null,
            ifIndex: link?.ifIndex ?? null,
            portName: link?.sourceInterface,
            vlanId: link?.vlanId,
            inBps: link?.inBps || 0,
            outBps: link?.outBps || 0,
            hasTraffic: link?.hasTraffic,
            poeWatts: link?.poeWatts ?? null,
            isSelected: isEdgeSelected(link),
          },
        });
      });
    }

    const builtEdges = filteredEdges.map((e) => {
      const isUp = e.status === 'up';
      const activeTraffic = isUp && (e.hasTraffic || (e.inBps || 0) + (e.outBps || 0) > 0);
      const hasErrors = (e.inErrors || 0) + (e.outErrors || 0) > 0;
      const selected = isEdgeSelected(e);
      const stroke = selected
        ? '#38bdf8'
        : !isUp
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
          strokeWidth: selected ? 3.2 : e.protocol === 'lldp' ? 2.4 : activeTraffic ? 2.0 : 1.4,
          strokeDasharray: !isUp ? '5 4' : undefined,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
        },
        data: { ...e, isSelected: selected },
      };
    });

    return { flowNodes: positionedNodes, flowEdges: builtEdges };
  }, [nodes, visibleNodeIds, filteredEdges, direction, edgeByTarget, selectedIfIndex, selectedSwitchId]);

  const activeTrafficCount = useMemo(
    () => edges.filter((e) => e.status === 'up' && (e.hasTraffic || (e.inBps || 0) + (e.outBps || 0) > 0)).length,
    [edges]
  );

  const connectedDeviceCount = useMemo(() => nodes.filter((n) => !n.switchId).length, [nodes]);

  return (
    <div className="enterprise-panel overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-800/80 bg-navy-900/70 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cisco-cyan" />
            <span>{title}</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {connectedDeviceCount} devices • {activeTrafficCount} active links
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

      <div ref={canvasWrapRef} className={`relative ${heightClass} w-full bg-[#060b16]`}>
        {flowNodes.length === 0 && !loading ? (
          <div className="h-full flex items-center justify-center p-6 text-center text-xs text-slate-400">
            No connected devices discovered via SNMP LLDP, BRIDGE/Q-BRIDGE MAC tables, or ARP yet.
          </div>
        ) : (
          <ReactFlowProvider>
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              onEdgeClick={(_evt, edge) => {
                setSelectedItem({ kind: 'edge', data: edge.data });
                if (edge.data?.ifIndex !== undefined && edge.data?.ifIndex !== null) {
                  onSelectPortLink?.({
                    switchId: edge.data.switchId,
                    ifIndex: edge.data.ifIndex,
                    portName: edge.data.sourceInterface,
                  });
                }
              }}
              onNodeClick={(_evt, node) => {
                setContextMenu(null);
                setSelectedItem({ kind: 'node', data: node.data });
                if (node.data?.ifIndex !== undefined && node.data?.ifIndex !== null) {
                  onSelectPortLink?.({
                    switchId: node.data.switchId,
                    ifIndex: node.data.ifIndex,
                    portName: node.data.portName,
                  });
                }
              }}
              onNodeContextMenu={(evt, node) => {
                evt.preventDefault();
                evt.stopPropagation();
                const rect = canvasWrapRef.current?.getBoundingClientRect();
                const x = rect
                  ? Math.min(Math.max(8, evt.clientX - rect.left), Math.max(8, rect.width - 252))
                  : 16;
                const y = rect
                  ? Math.min(Math.max(8, evt.clientY - rect.top), Math.max(8, rect.height - 225))
                  : 16;
                setContextMenu({ x, y, node: node.data });
              }}
              onPaneClick={() => setContextMenu(null)}
              colorMode="dark"
            >
              <Background color="#1e293b" gap={22} />
              <Controls />
              <MiniMap
                nodeColor={(n) => (n.data?.deviceType === 'switch' ? '#00bceb' : '#334155')}
                maskColor="rgba(6,10,20,0.75)"
              />
            </ReactFlow>
          </ReactFlowProvider>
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
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => openPortal(selectedItem.data)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cisco-cyan/20 hover:bg-cisco-cyan/30 border border-cisco-cyan/40 text-cisco-cyan font-medium text-[11px] transition"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Access Device Portal & Auth...</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {/* Right-click context menu anchored directly at the clicked device inside the flow canvas */}
        {contextMenu && (
          <div
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className="absolute z-50 w-60 rounded-xl bg-navy-950/95 border border-cisco-cyan/50 shadow-2xl backdrop-blur-md py-1.5 text-xs"
          >
            <div className="px-3 py-1.5 border-b border-slate-800/80">
              <div className="font-semibold text-white truncate">{contextMenu.node.label}</div>
              <div className="text-[10px] font-mono text-sky-300 truncate">
                {contextMenu.node.ipAddress || contextMenu.node.macAddress || contextMenu.node.deviceType}
              </div>
            </div>

            <button
              type="button"
              onClick={() => openPortal(contextMenu.node)}
              className="w-full px-3 py-2 text-left flex items-center gap-2 text-cisco-cyan hover:bg-slate-800/70 transition font-medium"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>Access Device Portal (Auth)...</span>
            </button>

            {contextMenu.node.ipAddress && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    window.open(`https://${contextMenu.node.ipAddress}`, '_blank', 'noopener,noreferrer');
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-200 hover:bg-slate-800/70 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Open https://{contextMenu.node.ipAddress}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.open(`http://${contextMenu.node.ipAddress}`, '_blank', 'noopener,noreferrer');
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-200 hover:bg-slate-800/70 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">Open http://{contextMenu.node.ipAddress}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(contextMenu.node.ipAddress).catch(() => {});
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-300 hover:bg-slate-800/70 transition"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Copy IP Address</span>
                </button>
              </>
            )}

            {contextMenu.node.ifIndex !== null && contextMenu.node.ifIndex !== undefined && (
              <button
                type="button"
                onClick={() => {
                  onSelectPortLink?.({
                    switchId: contextMenu.node.switchId,
                    ifIndex: contextMenu.node.ifIndex,
                    portName: contextMenu.node.portName,
                  });
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-200 hover:bg-slate-800/70 border-t border-slate-800/80 mt-1 pt-2 transition"
              >
                <Activity className="w-3.5 h-3.5 text-cisco-cyan shrink-0" />
                <span>Highlight Port {contextMenu.node.portName || ''} in 3D</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!onOpenDevicePortal && (
        <DevicePortalModal
          device={internalPortalDevice}
          onClose={() => setInternalPortalDevice(null)}
        />
      )}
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
