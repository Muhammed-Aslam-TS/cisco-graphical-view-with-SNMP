import { useEffect, useState } from 'react';
import { Layers, Lock } from 'lucide-react';
import api from '../services/api';

export default function VLANs() {
  const [vlans, setVlans] = useState([]);
  const [switches, setSwitches] = useState([]);
  const [selectedSwitchId, setSelectedSwitchId] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const query = selectedSwitchId !== 'all' ? `?switchId=${selectedSwitchId}` : '';
        const res = await api.get(`/network/vlans${query}`);
        if (active) {
          setVlans(res.data.vlans || []);
          setSwitches(res.data.switches || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedSwitchId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <span>VLAN Management</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              <Lock className="w-3 h-3 text-cisco-cyan" /> Read-Only SNMP
            </span>
          </h1>
          <p className="text-sm text-slate-400">
            VLAN database and port membership retrieved via Q-BRIDGE-MIB
          </p>
        </div>

        <select
          value={selectedSwitchId}
          onChange={(e) => setSelectedSwitchId(e.target.value)}
          className="px-3 py-2 rounded-lg bg-charcoal-800 border border-slate-700 text-xs text-white"
        >
          <option value="all">All Switches</option>
          {switches.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} ({s.managementIp})
            </option>
          ))}
        </select>
      </div>

      <div className="enterprise-panel p-5">
        {loading ? (
          <div className="py-8 text-sm text-slate-400">Loading VLANs...</div>
        ) : vlans.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Layers className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm text-slate-300">No VLAN entries available</div>
            <div className="text-xs text-slate-500">
              Ensure switches are online and Q-BRIDGE-MIB (dot1qVlanStaticTable) is enabled in SNMP views.
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Switch</th>
                  <th className="py-2.5 pr-4">VLAN ID</th>
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Untagged Ports</th>
                  <th className="py-2.5">Tagged Ports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {vlans.map((v) => (
                  <tr key={`${v.switchId}-${v.vlanId}`} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-4 text-slate-300">{v.switchName}</td>
                    <td className="py-3 pr-4 font-mono font-bold text-cisco-cyan">{v.vlanId}</td>
                    <td className="py-3 pr-4 font-medium text-white">{v.name}</td>
                    <td className="py-3 pr-4">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] uppercase font-semibold">
                        {v.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <PortBadgeList ports={v.untaggedPorts} color="emerald" />
                    </td>
                    <td className="py-3">
                      <PortBadgeList ports={v.taggedPorts} color="cyan" />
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

function PortBadgeList({ ports = [], color }) {
  if (!ports.length) return <span className="text-slate-500">None</span>;
  const cls =
    color === 'emerald'
      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
      : 'bg-cisco-cyan/10 text-cisco-cyan border-cisco-cyan/30';
  return (
    <div className="flex flex-wrap gap-1">
      {ports.map((p) => (
        <span key={p} className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${cls}`}>
          {p}
        </span>
      ))}
    </div>
  );
}
