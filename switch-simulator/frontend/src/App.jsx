import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  KeyRound,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Square,
  Zap,
} from 'lucide-react';
import api from './services/api';
import SwitchPanel28 from './components/SwitchPanel28';
import PortEditorModal from './components/PortEditorModal';
import { formatBps } from './utils/formatters';

export default function App() {
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem('sim_api_key') || '');
  const [keyInput, setKeyInput] = useState('change_this_simulator_control_api_key');
  const [authorized, setAuthorized] = useState(false);
  const [authError, setAuthError] = useState(null);

  const [status, setStatus] = useState(null);
  const [interfaces, setInterfaces] = useState([]);
  const [vlans, setVlans] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [selectedPortNumber, setSelectedPortNumber] = useState(null);
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!sessionStorage.getItem('sim_api_key')) return;
    try {
      const [stRes, ifRes, vlRes, scRes] = await Promise.all([
        api.get('/status'),
        api.get('/interfaces'),
        api.get('/vlans'),
        api.get('/scenarios'),
      ]);
      setStatus(stRes.data);
      setInterfaces(ifRes.data.interfaces || []);
      setVlans(vlRes.data.vlans || []);
      setScenarios(scRes.data.scenarios || []);
      setAuthorized(true);
      setAuthError(null);
    } catch (err) {
      if (err.response?.status === 401) {
        setAuthorized(false);
        setAuthError('Invalid Simulator API Key');
      }
    }
  }, []);

  useEffect(() => {
    if (apiKey) {
      fetchAll();
      const timer = setInterval(fetchAll, 2000);
      return () => clearInterval(timer);
    }
    return undefined;
  }, [apiKey, fetchAll]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    sessionStorage.setItem('sim_api_key', keyInput.trim());
    setApiKey(keyInput.trim());
  };

  const runCmd = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await fetchAll();
    } finally {
      setBusy(false);
    }
  };

  if (!authorized) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center p-4">
        <form onSubmit={handleUnlock} className="sim-panel w-full max-w-md p-7 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cisco-cyan/15 border border-cisco-cyan/40 flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-cisco-cyan" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Virtual Switch Simulator</h1>
              <p className="text-xs text-slate-400">Enter SIMULATOR_API_KEY from switch-simulator/.env</p>
            </div>
          </div>

          <input
            type="password"
            required
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Simulator Control API Key"
            className="w-full px-3 py-2.5 rounded-lg bg-[#050811] border border-slate-700 text-sm text-white focus:border-cisco-cyan outline-none"
          />

          {authError && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
              {authError}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold text-sm"
          >
            Unlock Simulator Control Panel
          </button>
        </form>
      </div>
    );
  }

  const selectedPort = interfaces.find((p) => p.portNumber === selectedPortNumber) || null;
  const totalTrafficBps = (status?.traffic?.totalInBps || 0) + (status?.traffic?.totalOutBps || 0);

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <header className="sim-panel p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-white">
              Virtual Cisco Catalyst 1300 Simulator
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
              VIRTUAL TEST AGENT — NOT PHYSICAL HARDWARE
            </span>
          </div>
          <p className="text-xs font-mono text-slate-400 mt-1">
            SNMP UDP Endpoint: {status?.snmpHost}:{status?.snmpPort} • Hostname: {status?.hostname} • Uptime:{' '}
            {status?.uptimeSeconds}s
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || status?.agentRunning}
            onClick={() => runCmd(() => api.post('/start'))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" /> Start Simulator
          </button>
          <button
            type="button"
            disabled={busy || !status?.agentRunning}
            onClick={() => runCmd(() => api.post('/stop'))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-semibold disabled:opacity-40"
          >
            <Square className="w-3.5 h-3.5" /> Stop Simulator
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runCmd(() => api.post('/restart'))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-cisco-cyan border border-cisco-cyan/30 text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restart
          </button>
        </div>
      </header>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <Card
          label="Virtual Switch"
          value={status?.agentRunning ? 'ONLINE' : 'UNREACHABLE'}
          accent={status?.agentRunning ? 'text-emerald-400' : 'text-red-400'}
        />
        <Card
          label="SNMP Agent"
          value={status?.agentRunning ? `UDP ${status?.snmpPort}` : 'STOPPED'}
          accent={status?.agentRunning ? 'text-cisco-cyan' : 'text-red-400'}
        />
        <Card label="Total Ports" value={status?.portCounts?.total ?? 28} />
        <Card label="Active Ports" value={status?.portCounts?.up ?? 0} accent="text-emerald-400" />
        <Card
          label="Disconnected"
          value={(status?.portCounts?.disconnected ?? 0) + (status?.portCounts?.disabled ?? 0)}
          accent="text-rose-400"
        />
        <Card label="Sim Traffic" value={formatBps(totalTrafficBps)} accent="text-cisco-cyan" />
        <Card
          label="PoE Load"
          value={`${status?.poe?.consumedWatts ?? 0} / ${status?.poe?.budgetWatts ?? 195} W`}
          accent="text-amber-300"
        />
      </div>

      {/* Global Controls Bar */}
      <div className="sim-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            disabled={busy}
            onClick={() => runCmd(() => api.post('/ports/enable-all'))}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300"
          >
            Enable All Ports
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runCmd(() => api.post('/ports/disable-all'))}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
          >
            Disable All Ports
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runCmd(() => api.post(status?.trafficRunning ? '/traffic/stop' : '/traffic/start'))
            }
            className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${status?.trafficRunning
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{status?.trafficRunning ? 'Stop Traffic Generation' : 'Generate Traffic'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runCmd(() => api.post('/random-failures'))}
            className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Simulate Random Failures
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runCmd(() => api.post('/counters/reset'))}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reset Counters
          </button>
        </div>

        <div className="text-[11px] font-mono text-slate-400">
          Connect existing monitor to: <span className="text-cisco-cyan">127.0.0.1:{status?.snmpPort}</span>
        </div>
      </div>

      {/* 28-Port Switch Panel */}
      <SwitchPanel28
        interfaces={interfaces}
        selectedPortId={selectedPortNumber}
        onSelectPort={(port) => setSelectedPortNumber(port.portNumber)}
      />

      {/* Failure & Test Scenarios */}
      <div className="sim-panel p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Prebuilt Failure & Test Scenarios</h2>
            <p className="text-xs text-slate-400">
              Activate scenarios to verify live SNMP polling, alerts, 3D LEDs, PoE budgets, and LLDP topology in your monitoring dashboard
            </p>
          </div>
          {status?.activeScenario && (
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-cisco-cyan/15 text-cisco-cyan border border-cisco-cyan/30">
              Active: Scenario {status.activeScenario}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {scenarios.map((sc) => (
            <button
              key={sc.id}
              type="button"
              disabled={busy}
              onClick={() => runCmd(() => api.post(`/scenarios/${sc.id}`))}
              className={`p-3.5 rounded-xl border text-left transition ${status?.activeScenario === sc.id
                  ? 'bg-cisco-cyan/15 border-cisco-cyan/50'
                  : 'bg-[#080d1a] border-slate-800 hover:border-cisco-cyan/40'
                }`}
            >
              <div className="text-xs font-semibold text-cisco-cyan">Scenario {sc.id}</div>
              <div className="text-xs font-semibold text-white mt-0.5">{sc.name}</div>
              <div className="text-[11px] text-slate-400 mt-1 leading-snug">{sc.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* VLANs & Monitoring Connection Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="sim-panel p-5">
          <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cisco-cyan" />
            <span>Simulated VLAN Database (Q-BRIDGE-MIB)</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">VLAN ID</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Untagged Ports</th>
                  <th className="py-2">Tagged Ports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {vlans.map((v) => (
                  <tr key={v.vlanId}>
                    <td className="py-2 pr-3 font-mono font-bold text-cisco-cyan">{v.vlanId}</td>
                    <td className="py-2 pr-3 text-white">{v.name}</td>
                    <td className="py-2 pr-3 font-mono text-emerald-300">
                      {v.untaggedPorts?.join(', ') || '-'}
                    </td>
                    <td className="py-2 font-mono text-slate-400">{v.taggedPorts?.join(', ') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sim-panel p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Monitoring App Connection Profile</span>
          </h2>
          <p className="text-slate-400">
            In your <strong>Cisco Network Monitor</strong> dashboard, open{' '}
            <strong>Switch Management → Add Switch</strong> with these settings:
          </p>
          <div className="p-3.5 rounded-lg bg-[#050811] border border-slate-800 font-mono space-y-1 text-slate-300">
            <div>SWITCH_NAME: Virtual-Catalyst-1300</div>
            <div>SWITCH_IP: 192.168.1.9</div>
            <div>SNMP_PORT: {status?.snmpPort || 1161}</div>
            <div>SNMP_VERSION: v3 (authPriv) or v2c</div>
            <div>SNMPv3_USERNAME: simulator</div>
            <div>AUTH / PRIV: SHA / AES (credentials from switch-simulator/.env)</div>
          </div>
          <div className="flex items-center gap-2 text-slate-400 pt-1">
            <Power className="w-4 h-4 text-emerald-400" />
            <span>All telemetry travels strictly over UDP SNMP — no shared backend shortcuts.</span>
          </div>
        </div>
      </div>

      <PortEditorModal
        port={selectedPort}
        vlans={vlans}
        onClose={() => setSelectedPortNumber(null)}
        onUpdated={fetchAll}
      />
    </div>
  );
}

function Card({ label, value, accent = 'text-white' }) {
  return (
    <div className="sim-panel p-3.5">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`text-base font-bold font-mono mt-1 truncate ${accent}`}>{value}</div>
    </div>
  );
}
