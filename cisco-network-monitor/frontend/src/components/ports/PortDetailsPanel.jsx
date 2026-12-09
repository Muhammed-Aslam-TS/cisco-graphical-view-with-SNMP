import { X, Zap, Activity, AlertCircle, Layers } from 'lucide-react';
import { formatBps, formatBytes, formatSpeed, ledColorMeta } from '../../utils/formatters';

function PortSections({ port, grid = false }) {
  const poe = port.poe || {};

  return (
    <div className={grid ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-sm' : 'space-y-5 text-sm'}>
      <section className="enterprise-panel-subtle p-4 space-y-2.5">
        <h4 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
          Interface Status
        </h4>
        <Row label="Interface Name" value={port.name} mono />
        <Row label="Description" value={port.alias || port.descr || 'None'} />
        <Row label="Administrative Status" value={port.adminStatus} badge={port.adminStatus} />
        <Row label="Operational Status" value={port.operStatus} badge={port.operStatus} />
        <Row label="Link Speed" value={formatSpeed(port.speedBps)} mono />
        <Row
          label="Duplex"
          value={port.duplex === 'unsupported' ? 'Unsupported by MIB' : port.duplex}
          mono
        />
        <Row label="Interface MAC" value={port.macAddress || 'Unavailable'} mono />
        <Row
          label="Switch Port IP (L3)"
          value={port.interfaceIp || 'None (L2 Switchport)'}
          mono
          highlight={port.interfaceIp ? 'cyan' : undefined}
        />
        <Row
          label="Connected IP(s)"
          value={port.connectedIps?.length ? port.connectedIps.join(', ') : 'None learned'}
          mono
          highlight={port.connectedIps?.length ? 'cyan' : undefined}
        />
        <Row
          label="Connected Device"
          value={port.connectedHostnames?.length ? port.connectedHostnames.join(', ') : 'Unavailable'}
        />
        <Row
          label="Learned MAC(s)"
          value={port.connectedMacs?.length ? port.connectedMacs.join(', ') : 'None'}
          mono
        />
      </section>

      <section className="enterprise-panel-subtle p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
          <Activity className="w-3.5 h-3.5 text-cisco-cyan" />
          <span>Traffic &amp; Counters ({port.is64BitCounter ? '64-bit HC' : '32-bit'})</span>
        </div>
        <Row label="Live Inbound Rate" value={formatBps(port.inBps)} mono highlight="cyan" />
        <Row label="Live Outbound Rate" value={formatBps(port.outBps)} mono highlight="green" />
        <Row label="Total Inbound Bytes" value={formatBytes(port.inOctets)} mono />
        <Row label="Total Outbound Bytes" value={formatBytes(port.outOctets)} mono />
        <Row
          label="Activity Detected"
          value={port.hasTrafficActivity ? 'Yes (counter delta > 0)' : 'Idle (no delta)'}
        />
      </section>

      <section className="enterprise-panel-subtle p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
          <span>Errors &amp; VLAN</span>
        </div>
        <Row label="Inbound Errors" value={String(port.inErrors ?? 0)} mono />
        <Row label="Outbound Errors" value={String(port.outErrors ?? 0)} mono />
        <Row label="Inbound Discards" value={String(port.inDiscards ?? 0)} mono />
        <Row label="Outbound Discards" value={String(port.outDiscards ?? 0)} mono />
        <div className="pt-2 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            <Layers className="w-3 h-3 text-cisco-cyan" />
            <span>VLAN Assignment</span>
          </div>
          <Row
            label="Native / Access VLAN"
            value={port.vlanId ? `VLAN ${port.vlanId}` : 'Unavailable / Trunk'}
            mono
          />
          <Row
            label="Tagged VLANs"
            value={port.taggedVlans?.length ? port.taggedVlans.join(', ') : 'None'}
            mono
          />
        </div>
      </section>

      <section className="enterprise-panel-subtle p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>Power over Ethernet (PoE)</span>
        </div>
        {!poe.supported ? (
          <div className="text-xs text-slate-400 py-1">
            PoE telemetry not supported or not reported on this port (POWER-ETHERNET-MIB).
          </div>
        ) : (
          <>
            <Row label="Detection Status" value={poe.detectionStatus || 'Unknown'} mono />
            <Row label="Power Class" value={poe.powerClass || 'N/A'} mono />
            <Row
              label="Allocated Power"
              value={
                poe.allocatedWatts !== null && poe.allocatedWatts !== undefined
                  ? `${poe.allocatedWatts} W`
                  : 'Unavailable'
              }
              mono
            />
            <Row
              label="Consumed Power"
              value={
                poe.consumedWatts !== null && poe.consumedWatts !== undefined
                  ? `${poe.consumedWatts} W`
                  : 'Unavailable'
              }
              mono
            />
            {poe.faultDescription && (
              <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded p-2">
                {poe.faultDescription}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export function PortDetailsInline({ port, onClose }) {
  if (!port) return null;
  const ledMeta = ledColorMeta(port.ledState, port.hasTrafficActivity);

  return (
    <div className="enterprise-panel overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between bg-navy-900/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`w-2.5 h-2.5 rounded-full ${ledMeta.dotClass}`} />
          <h3 className="text-sm font-semibold text-white">
            Selected Port Details: <span className="font-mono text-cisco-cyan">{port.name}</span>
          </h3>
          <span className={`text-[11px] px-2 py-0.5 rounded-full border ${ledMeta.badgeClass}`}>
            {ledMeta.label}
          </span>
          <span className="text-xs text-slate-400 font-mono">
            {port.portType?.toUpperCase()} {port.portNumber ? `#${port.portNumber}` : ''} • ifIndex {port.ifIndex}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            title="Clear selection"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-5">
        <PortSections port={port} grid />
      </div>
    </div>
  );
}

export default function PortDetailsPanel({ port, onClose }) {
  if (!port) return null;

  const ledMeta = ledColorMeta(port.ledState, port.hasTrafficActivity);

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-charcoal-900 border-l border-slate-800 shadow-2xl flex flex-col">
      <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-navy-900/90">
        <div>
          <div className="flex items-center gap-2.5">
            <span className={`w-2.5 h-2.5 rounded-full ${ledMeta.dotClass}`} />
            <h3 className="text-lg font-semibold text-white">{port.name}</h3>
            <span className={`text-[11px] px-2 py-0.5 rounded-full border ${ledMeta.badgeClass}`}>
              {ledMeta.label}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {port.portType?.toUpperCase()} {port.portNumber ? `#${port.portNumber}` : ''} • ifIndex {port.ifIndex}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <PortSections port={port} />
      </div>
    </div>
  );
}

function Row({ label, value, mono = false, highlight, badge }) {
  let valueClass = 'text-slate-200';
  if (highlight === 'cyan') valueClass = 'text-cisco-cyan font-semibold';
  if (highlight === 'green') valueClass = 'text-emerald-400 font-semibold';
  if (badge === 'up') valueClass = 'text-emerald-400 font-semibold uppercase';
  if (badge === 'down') valueClass = 'text-red-400 font-semibold uppercase';

  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="text-slate-400 text-xs">{label}</span>
      <span className={`text-right truncate max-w-[210px] ${mono ? 'font-mono text-xs' : 'text-xs'} ${valueClass}`}>
        {value}
      </span>
    </div>
  );
}
