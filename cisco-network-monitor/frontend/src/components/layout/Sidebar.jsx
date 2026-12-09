import { NavLink } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Cpu,
  EthernetPort,
  KeyRound,
  Layers,
  LayoutDashboard,
  Network,
  Server,
  Settings,
  Zap,
} from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/switches', label: 'Switch Management', icon: Server },
  { to: '/topology', label: 'Network Topology', icon: Network },
  { to: '/ports', label: 'Port Monitoring', icon: EthernetPort },
  { to: '/vlans', label: 'VLAN Management', icon: Layers },
  { to: '/poe', label: 'PoE Monitoring', icon: Zap },
  { to: '/devices', label: 'Connected Devices', icon: Cpu },
  { to: '/traffic', label: 'Traffic Analytics', icon: Activity },
  { to: '/alerts', label: 'Alerts & Events', icon: AlertTriangle, showAlerts: true },
  { to: '/snmp-settings', label: 'SNMP Settings', icon: KeyRound },
  { to: '/settings', label: 'System Settings', icon: Settings },
];

export default function Sidebar({ mobileOpen, onClose }) {
  const { summary } = useNetwork();
  const activeAlerts = summary?.activeAlertsCount || 0;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-charcoal-900/95 border-r border-slate-800/80 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cisco-cyan/25 to-emerald-500/20 border border-cisco-cyan/40 flex items-center justify-center">
            <Network className="w-5 h-5 text-cisco-cyan" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-wide text-white">CISCO NETMON</div>
            <div className="text-[11px] text-cisco-cyan/80 font-mono">Catalyst 1300 SNMP</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-cisco-cyan/15 to-emerald-500/10 text-cisco-cyan border border-cisco-cyan/30 shadow-sm'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.showAlerts && activeAlerts > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                    {activeAlerts}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 text-xs text-slate-500">
          <div className="flex items-center justify-between">
            <span>SNMP Engine</span>
            <span className="text-emerald-400 font-mono">v3 / v2c</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600">Live Telemetry Only • Zero Mock</div>
        </div>
      </aside>
    </>
  );
}
