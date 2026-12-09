import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  EthernetPort,
  PlugZap,
  Server,
  WifiOff,
  XCircle,
  Zap,
} from 'lucide-react';

export default function SummaryCards({ summary }) {
  const s = summary || {};
  const cards = [
    {
      label: 'Total Switches',
      value: s.totalSwitches ?? 0,
      icon: Server,
      accent: 'text-cisco-cyan border-cisco-cyan/25 bg-cisco-cyan/10',
    },
    {
      label: 'Online Switches',
      value: s.onlineSwitches ?? 0,
      icon: CheckCircle2,
      accent: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10',
    },
    {
      label: 'Offline Switches',
      value: s.offlineSwitches ?? 0,
      icon: WifiOff,
      accent: 'text-red-400 border-red-500/25 bg-red-500/10',
    },
    {
      label: 'Total Ports',
      value: s.totalPorts ?? 0,
      icon: EthernetPort,
      accent: 'text-sky-300 border-sky-500/25 bg-sky-500/10',
    },
    {
      label: 'Active Ports',
      value: s.activePorts ?? 0,
      icon: PlugZap,
      accent: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10',
    },
    {
      label: 'Disconnected Ports',
      value: s.disconnectedPorts ?? 0,
      icon: XCircle,
      accent: 'text-rose-400 border-rose-500/25 bg-rose-500/10',
    },
    {
      label: 'Total PoE Consumption',
      value:
        s.totalPoeConsumedWatts !== null && s.totalPoeConsumedWatts !== undefined
          ? `${s.totalPoeConsumedWatts} W`
          : 'Unavailable',
      sub:
        s.totalPoeBudgetWatts !== null && s.totalPoeBudgetWatts !== undefined
          ? `of ${s.totalPoeBudgetWatts} W budget`
          : 'No PoE telemetry',
      icon: Zap,
      accent: 'text-amber-400 border-amber-500/25 bg-amber-500/10',
    },
    {
      label: 'Network Alerts',
      value: s.activeAlertsCount ?? 0,
      sub: s.criticalAlertsCount ? `${s.criticalAlertsCount} critical` : 'No critical alerts',
      icon: AlertTriangle,
      accent:
        (s.activeAlertsCount ?? 0) > 0
          ? 'text-amber-400 border-amber-500/30 bg-amber-500/10'
          : 'text-slate-300 border-slate-700 bg-slate-800/40',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.03 }}
            className="enterprise-panel p-4 flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-xs font-medium text-slate-400">{card.label}</div>
              <div className="text-2xl font-bold text-white mt-1 font-mono">{card.value}</div>
              {card.sub && <div className="text-[11px] text-slate-500 mt-0.5">{card.sub}</div>}
            </div>
            <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${card.accent}`}>
              <Icon className="w-5 h-5" />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
