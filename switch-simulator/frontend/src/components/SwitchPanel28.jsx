import { formatBps, getPortLed } from '../utils/formatters';

const LED_STYLE = {
  green: 'bg-emerald-400 shadow-[0_0_8px_#10b981]',
  red: 'bg-red-500 shadow-[0_0_8px_#ef4444]',
  amber: 'bg-amber-400 shadow-[0_0_8px_#f59e0b]',
  grey: 'bg-slate-600',
};

export default function SwitchPanel28({ interfaces = [], selectedPortId, onSelectPort }) {
  const ethPorts = interfaces.filter((p) => p.portType === 'ethernet');
  const sfpPorts = interfaces.filter((p) => p.portType === 'sfp');

  // Dual-row Cisco Catalyst arrangement: odd ports top row, even ports bottom row
  const topRow = ethPorts.filter((p) => p.portNumber % 2 === 1);
  const bottomRow = ethPorts.filter((p) => p.portNumber % 2 === 0);

  return (
    <div className="sim-panel p-5 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-cisco-cyan">
              Virtual Catalyst 1300 • C1300-24P-4G
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono">
              SIMULATED HARDWARE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Click any Ethernet (1–24) or SFP uplink (25–28) port to modify state, traffic, VLAN, errors, or PoE
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Up
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" /> Disconnected
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> Error / PoE Fault
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-600" /> Disabled
          </span>
        </div>
      </div>

      <div className="min-w-[880px] rounded-xl bg-[#070b15] border-2 border-slate-700/80 p-4 flex items-center gap-6">
        <div className="w-32 shrink-0 border-r border-slate-800 pr-4 space-y-1">
          <div className="text-sm font-bold text-white tracking-wide">CISCO</div>
          <div className="text-[11px] text-cisco-cyan font-semibold">Catalyst 1300</div>
          <div className="text-[10px] font-mono text-slate-400">C1300-24P-4G</div>
          <div className="text-[10px] font-mono text-amber-300/80">VIRTUAL SIM</div>
        </div>

        {/* 24 RJ45 Ports */}
        <div className="space-y-2 flex-1">
          {[topRow, bottomRow].map((row, rowIdx) => (
            <div key={rowIdx} className="grid grid-cols-12 gap-1.5">
              {row.map((port) => {
                const led = getPortLed(port);
                const selected = selectedPortId === port.portNumber;
                const activeTraffic = port.operStatus === 'up' && (port.currentInBps > 0 || port.currentOutBps > 0);
                return (
                  <button
                    key={port.portNumber}
                    type="button"
                    onClick={() => onSelectPort(port)}
                    title={`${port.name} | ${port.operStatus} | IP: ${
                      port.interfaceIp || port.connectedIp || 'None'
                    } | ${formatBps(port.currentInBps)}`}
                    className={`p-1.5 rounded-lg border text-center transition ${
                      selected
                        ? 'bg-cisco-cyan/15 border-cisco-cyan shadow-md'
                        : 'bg-[#11192c] border-slate-700/80 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between px-0.5 mb-1">
                      <span className="text-[10px] font-mono text-slate-300">{port.portNumber}</span>
                      <span
                        className={`w-2 h-2 rounded-full ${LED_STYLE[led]} ${
                          activeTraffic && led === 'green' ? 'animate-pulse' : ''
                        }`}
                      />
                    </div>
                    <div className="h-5 rounded bg-[#050811] border border-slate-700/90 flex items-center justify-center text-[9px] font-mono text-slate-400">
                      V{port.vlanId}
                    </div>
                    <div
                      className="text-[8px] font-mono text-sky-300/90 mt-1 truncate"
                      title={port.interfaceIp || port.connectedIp || 'No IP'}
                    >
                      {port.interfaceIp || port.connectedIp || '—'}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* 4 SFP Uplink Ports */}
        <div className="border-l border-slate-800 pl-5 shrink-0">
          <div className="text-[10px] font-mono text-cisco-cyan mb-2 text-center">SFP UPLINKS</div>
          <div className="grid grid-cols-4 gap-2">
            {sfpPorts.map((port) => {
              const led = getPortLed(port);
              const selected = selectedPortId === port.portNumber;
              return (
                <button
                  key={port.portNumber}
                  type="button"
                  onClick={() => onSelectPort(port)}
                  className={`w-12 p-1.5 rounded-lg border text-center transition ${
                    selected
                      ? 'bg-cisco-cyan/15 border-cisco-cyan'
                      : 'bg-[#141e33] border-slate-600/80 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono text-white">{port.portNumber}</span>
                    <span className={`w-2 h-2 rounded-full ${LED_STYLE[led]}`} />
                  </div>
                  <div className="h-6 rounded bg-[#050811] border border-slate-600 flex items-center justify-center text-[9px] font-mono text-cisco-cyan">
                    SFP
                  </div>
                  <div
                    className="text-[8px] font-mono text-sky-300/90 mt-1 truncate"
                    title={port.interfaceIp || port.connectedIp || 'No IP'}
                  >
                    {port.interfaceIp || port.connectedIp || '—'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
