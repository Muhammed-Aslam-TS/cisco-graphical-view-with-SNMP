import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  Lock,
  LogOut,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Trash2,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';

function formatBps(bps) {
  if (!bps || bps <= 0) return '0 bps';
  if (bps >= 1_000_000_000) return `${(bps / 1_000_000_000).toFixed(2)} Gbps`;
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(1)} Kbps`;
  return `${Math.round(bps)} bps`;
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n >= 1_073_741_824) return `${(n / 1_073_741_824).toFixed(2)} GB`;
  if (n >= 1_048_576) return `${(n / 1_048_576).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function formatUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${d}d ${h}h ${m}m ${s}s`;
}

export default function App() {
  const [info, setInfo] = useState(null);
  const [token, setToken] = useState(() => sessionStorage.getItem('tplink_ap_token') || '');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [status, setStatus] = useState(null);
  const [tab, setTab] = useState('status');
  const [busy, setBusy] = useState(false);
  const [rebooting, setRebooting] = useState(false);

  const [newSsid, setNewSsid] = useState({
    name: '',
    band: '2.4GHz + 5GHz',
    security: 'WPA2-PSK',
    vlanId: 10,
  });
  const [newClient, setNewClient] = useState({
    hostname: '',
    radioKey: '5g',
    ssid: 'Corporate-WiFi',
  });

  useEffect(() => {
    fetch('/api/ap/info')
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => {});
  }, []);

  const apiFetch = useCallback(
    async (path, options = {}) => {
      const res = await fetch(path, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers || {}),
        },
      });
      if (res.status === 401) {
        sessionStorage.removeItem('tplink_ap_token');
        setToken('');
        setStatus(null);
        throw new Error('Session expired — please sign in');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    },
    [token]
  );

  const loadStatus = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiFetch('/api/ap/status');
      setStatus(data);
    } catch {
      // handled in apiFetch
    }
  }, [token, apiFetch]);

  useEffect(() => {
    if (!token) return undefined;
    loadStatus();
    const timer = setInterval(loadStatus, 1500);
    return () => clearInterval(timer);
  }, [token, loadStatus]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setBusy(true);
    try {
      const res = await fetch('/api/ap/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid credentials');
      sessionStorage.setItem('tplink_ap_token', data.token);
      setToken(data.token);
      setPassword('');
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('tplink_ap_token');
    setToken('');
    setStatus(null);
  };

  const updateRadio = async (band, patch) => {
    await apiFetch(`/api/ap/radios/${band}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await loadStatus();
  };

  const toggleSsid = async (ssid) => {
    await apiFetch(`/api/ap/ssids/${ssid.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !ssid.enabled }),
    });
    await loadStatus();
  };

  const createSsid = async (e) => {
    e.preventDefault();
    if (!newSsid.name.trim()) return;
    await apiFetch('/api/ap/ssids', {
      method: 'POST',
      body: JSON.stringify({
        ...newSsid,
        vlanId: Number(newSsid.vlanId) || 1,
      }),
    });
    setNewSsid({ name: '', band: '2.4GHz + 5GHz', security: 'WPA2-PSK', vlanId: 10 });
    await loadStatus();
  };

  const deleteSsid = async (id) => {
    await apiFetch(`/api/ap/ssids/${id}`, { method: 'DELETE' });
    await loadStatus();
  };

  const addClient = async (e) => {
    e.preventDefault();
    if (!newClient.hostname.trim()) return;
    await apiFetch('/api/ap/clients', {
      method: 'POST',
      body: JSON.stringify(newClient),
    });
    setNewClient({ ...newClient, hostname: '' });
    await loadStatus();
  };

  const kickClient = async (id) => {
    await apiFetch(`/api/ap/clients/${id}`, { method: 'DELETE' });
    await loadStatus();
  };

  const triggerScenario = async (name) => {
    await apiFetch(`/api/ap/scenarios/${name}`, { method: 'POST' });
    await loadStatus();
  };

  const rebootAp = async () => {
    try {
      setRebooting(true);
      await apiFetch('/api/ap/reboot', { method: 'POST' });
      await loadStatus();
    } finally {
      setRebooting(false);
    }
  };

  const updateSwitchUplink = async (patch) => {
    await apiFetch('/api/ap/uplink', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    await loadStatus();
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-[#071923] to-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-slate-900/90 border border-teal-500/30 shadow-2xl overflow-hidden">
          <div className="px-6 py-5 bg-gradient-to-r from-teal-600/20 via-emerald-600/10 to-transparent border-b border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center text-teal-300">
                  <Wifi className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-base font-bold text-white tracking-tight">TP-Link Omada EAP</h1>
                  <p className="text-xs text-teal-300 font-mono">
                    {info?.name || 'AP-FLOOR1-01'} • {info?.model || 'EAP660 HD (Virtual)'}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
                VIRTUAL AP
              </span>
            </div>
          </div>

          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <div className="text-xs text-slate-400 font-mono flex items-center justify-between bg-slate-950/70 px-3 py-2 rounded-lg border border-slate-800">
              <span>IP: {info?.ipAddress || '192.168.2.51'}</span>
              <span>MAC: {info?.macAddress || 'e8:e8:29:11:22:05'}</span>
            </div>

            {loginError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {loginError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-teal-400 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter AP administrator password"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-teal-400 outline-none"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">Default simulator login: admin / admin</p>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              <Lock className="w-4 h-4" />
              <span>{busy ? 'Authenticating...' : 'Log In to AP Portal'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060e17] text-slate-100">
      <header className="sticky top-0 z-20 bg-slate-900/95 border-b border-slate-800 px-5 py-3 backdrop-blur flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center text-teal-300">
            <Wifi className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white text-sm">{status?.name || 'TP-Link AP'}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-teal-500/15 text-teal-300 border border-teal-500/30">
                {status?.model || 'EAP660 HD'}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
                SIMULATED DEVICE
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400">
              {status?.ipAddress} • MAC {status?.macAddress} • Uptime {formatUptime(status?.uptimeSec || 0)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-xs">
            {[
              { id: 'status', label: 'Status' },
              { id: 'ssids', label: `SSIDs (${status?.ssids?.length || 0})` },
              { id: 'radios', label: 'Radios' },
              { id: 'clients', label: `Clients (${status?.clients?.length || 0})` },
              { id: 'tools', label: 'Scenarios & Logs' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition ${
                  tab === t.id ? 'bg-teal-500/20 text-teal-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadStatus}
            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white shrink-0"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={rebootAp}
            disabled={rebooting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50 transition"
            title="Reboot Virtual AP (Reset Uptime)"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${rebooting ? 'animate-spin' : ''}`} />
            <span>{rebooting ? 'Rebooting...' : 'Reboot'}</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-300 text-xs whitespace-nowrap shrink-0 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-5 space-y-6">
        {status?.rebooting && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-3 text-xs text-amber-200 flex items-center justify-between">
            <span className="font-semibold">
              Rebooting Virtual AP — Ethernet uplink ({status?.switchLink?.remotePortName || 'gi5'}) and PoE draw cycled down for ~4.5s...
            </span>
            <span className="font-mono">REBOOTING</span>
          </div>
        )}

        {tab === 'status' && status && (
          <>
            {/* Virtual Cisco Switch Uplink Bridge Panel */}
            {status.switchLink && (
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      status.rebooting
                        ? 'bg-amber-400 animate-ping'
                        : status.switchLink.syncOk && status.uplink.connected
                        ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
                        : 'bg-red-500'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Virtual Cisco Switch Uplink Bridge ({status.switchLink.remotePortName})
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {status.switchLink.syncOk
                        ? `Connected to ${status.switchLink.switchUrl} • Switch Port: ${
                            status.switchLink.remoteOperStatus || 'up'
                          } • PoE: ${status.switchLink.remotePoeStatus || 'deliveringPower'}`
                        : `Switch unreachable (${status.switchLink.lastError || 'check :5100'})`}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="text-slate-400">Switch Port:</label>
                  <select
                    value={status.switchLink.switchPort}
                    onChange={(e) => updateSwitchUplink({ switchPort: Number(e.target.value) })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-white"
                  >
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((p) => (
                      <option key={p} value={p}>
                        gi{p}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => updateSwitchUplink({ connected: !status.uplink.connected })}
                    className={`px-3 py-1.5 rounded-lg font-medium border transition ${
                      status.uplink.connected
                        ? 'bg-red-500/15 hover:bg-red-500/25 text-red-300 border-red-500/35'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
                    }`}
                  >
                    {status.uplink.connected ? 'Unplug Switch Cable' : 'Plug Switch Cable In'}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                icon={<Users className="w-4 h-4 text-teal-400" />}
                label="Wireless Clients"
                value={status.clients.length}
                sub={`${status.clients.filter((c) => c.radioKey === '5g').length} on 5GHz • ${
                  status.clients.filter((c) => c.radioKey === '2.4g').length
                } on 2.4GHz`}
              />
              <MetricCard
                icon={<Activity className="w-4 h-4 text-emerald-400" />}
                label="2.5G Uplink Traffic"
                value={formatBps(status.uplink.inBps + status.uplink.outBps)}
                sub={`↓${formatBps(status.uplink.inBps)} ↑${formatBps(status.uplink.outBps)}`}
              />
              <MetricCard
                icon={<Zap className="w-4 h-4 text-amber-400" />}
                label="PoE+ Consumption"
                value={`${status.uplink.poeDrawWatts} W`}
                sub={`${status.uplink.poeStandard} • ${status.uplink.speedMbps} Mbps`}
              />
              <MetricCard
                icon={<Cpu className="w-4 h-4 text-sky-400" />}
                label="CPU / Memory / Temp"
                value={`${status.cpuPercent}% CPU`}
                sub={`RAM ${status.memoryUsedMb}/${status.memoryTotalMb} MB (${status.memoryPercent}%) • ${status.temperatureC}°C`}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {(['2.4g', '5g']).map((bandKey) => {
                const r = status.radios[bandKey];
                return (
                  <div key={bandKey} className="rounded-xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Radio className={`w-4 h-4 ${r.enabled ? 'text-teal-400' : 'text-slate-500'}`} />
                        <h3 className="text-sm font-semibold text-white">{r.band} Radio</h3>
                        <span className="text-[11px] font-mono text-slate-400">{r.mode}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                          r.enabled
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-red-500/15 text-red-300 border border-red-500/30'
                        }`}
                      >
                        {r.enabled ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs font-mono bg-slate-950/70 p-3 rounded-lg border border-slate-800/80">
                      <div>
                        <div className="text-slate-500 text-[10px]">Channel / Width</div>
                        <div className="text-white mt-0.5">
                          Ch {r.channel} ({r.width})
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500 text-[10px]">Tx Power / Noise</div>
                        <div className="text-white mt-0.5">
                          {r.txPowerDbm} dBm • {r.noiseDbm} dBm
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500 text-[10px]">Utilization</div>
                        <div className="text-teal-300 mt-0.5">{r.utilizationPct}%</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                      <span>TX: {formatBps(r.txBps)}</span>
                      <span>RX: {formatBps(r.rxBps)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'ssids' && status && (
          <div className="space-y-5">
            <form
              onSubmit={createSsid}
              className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">SSID Name</label>
                <input
                  value={newSsid.name}
                  onChange={(e) => setNewSsid({ ...newSsid, name: e.target.value })}
                  placeholder="Office-WiFi"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Band</label>
                <select
                  value={newSsid.band}
                  onChange={(e) => setNewSsid({ ...newSsid, band: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none"
                >
                  <option value="2.4GHz + 5GHz">2.4GHz + 5GHz</option>
                  <option value="5GHz">5GHz Only</option>
                  <option value="2.4GHz">2.4GHz Only</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Security</label>
                <select
                  value={newSsid.security}
                  onChange={(e) => setNewSsid({ ...newSsid, security: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none"
                >
                  <option value="WPA2-PSK">WPA2-PSK</option>
                  <option value="WPA2/WPA3-Enterprise">WPA2/WPA3-Enterprise</option>
                  <option value="Open (Captive Portal)">Open (Captive Portal)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">VLAN ID</label>
                <input
                  type="number"
                  min="1"
                  max="4094"
                  value={newSsid.vlanId}
                  onChange={(e) => setNewSsid({ ...newSsid, vlanId: e.target.value })}
                  className="w-24 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white outline-none"
                />
              </div>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add SSID</span>
              </button>
            </form>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">SSID Name</th>
                    <th className="py-3 px-4">Band</th>
                    <th className="py-3 px-4">Security</th>
                    <th className="py-3 px-4">VLAN</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {status.ssids.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-semibold text-white">{s.name}</td>
                      <td className="py-3 px-4 font-mono text-slate-300">{s.band}</td>
                      <td className="py-3 px-4 text-slate-300">{s.security}</td>
                      <td className="py-3 px-4 font-mono text-teal-300">VLAN {s.vlanId}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                            s.enabled
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-700 text-slate-400'
                          }`}
                        >
                          {s.enabled ? 'ENABLED' : 'DISABLED'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => toggleSsid(s)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          {s.enabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSsid(s.id)}
                          className="p-1.5 rounded bg-red-500/15 hover:bg-red-500/25 text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'radios' && status && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(['2.4g', '5g']).map((bandKey) => {
              const r = status.radios[bandKey];
              const channels = bandKey === '2.4g' ? [1, 6, 11] : [36, 40, 44, 48, 149, 153, 157, 161];
              const widths = bandKey === '2.4g' ? ['20 MHz', '40 MHz'] : ['20 MHz', '40 MHz', '80 MHz', '160 MHz'];
              return (
                <div key={bandKey} className="rounded-xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">{r.band} RF Radio Settings</h3>
                    <button
                      type="button"
                      onClick={() => updateRadio(bandKey, { enabled: !r.enabled })}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        r.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-red-500/20 text-red-300 border-red-500/40'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{r.enabled ? 'Radio ON' : 'Radio OFF'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Channel</label>
                      <select
                        value={r.channel}
                        onChange={(e) => updateRadio(bandKey, { channel: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                      >
                        {channels.map((ch) => (
                          <option key={ch} value={ch}>
                            Ch {ch}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Channel Width</label>
                      <select
                        value={r.width}
                        onChange={(e) => updateRadio(bandKey, { width: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                      >
                        {widths.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Tx Power (dBm)</label>
                      <input
                        type="number"
                        min="6"
                        max="30"
                        value={r.txPowerDbm}
                        onChange={(e) => updateRadio(bandKey, { txPowerDbm: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'clients' && status && (
          <div className="space-y-5">
            <form
              onSubmit={addClient}
              className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Client Hostname</label>
                <input
                  value={newClient.hostname}
                  onChange={(e) => setNewClient({ ...newClient, hostname: e.target.value })}
                  placeholder="QA-Laptop-07"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">SSID</label>
                <select
                  value={newClient.ssid}
                  onChange={(e) => setNewClient({ ...newClient, ssid: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none"
                >
                  {status.ssids.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Band</label>
                <select
                  value={newClient.radioKey}
                  onChange={(e) => setNewClient({ ...newClient, radioKey: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none"
                >
                  <option value="5g">5GHz</option>
                  <option value="2.4g">2.4GHz</option>
                </select>
              </div>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Associate Wi-Fi Client</span>
              </button>
            </form>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Hostname</th>
                    <th className="py-3 px-4">IP / MAC</th>
                    <th className="py-3 px-4">SSID</th>
                    <th className="py-3 px-4">Band / Signal</th>
                    <th className="py-3 px-4">PHY Rate</th>
                    <th className="py-3 px-4">Traffic (TX / RX)</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {status.clients.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-medium text-white">{c.hostname}</td>
                      <td className="py-3 px-4 font-mono">
                        <div className="text-teal-300">{c.ipAddress}</div>
                        <div className="text-[10px] text-slate-500">{c.macAddress}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-200">{c.ssid}</td>
                      <td className="py-3 px-4 font-mono">
                        <span className="text-white">{c.band}</span>{' '}
                        <span className="text-emerald-400">({c.rssiDbm} dBm)</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {c.txRateMbps} / {c.rxRateMbps} Mbps
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {formatBytes(c.txBytes)} / {formatBytes(c.rxBytes)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => kickClient(c.id)}
                          className="px-2.5 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-300"
                        >
                          Disconnect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'tools' && status && (
          <div className="space-y-5">
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-400" />
                <span>AP Test Scenarios & System Controls</span>
              </h3>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerScenario('high-load')}
                  className="px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-medium text-amber-300 hover:bg-amber-500/30"
                >
                  Simulate 10+ High-Density Clients
                </button>
                <button
                  type="button"
                  onClick={() => triggerScenario('radio-off')}
                  className="px-3.5 py-2 rounded-lg bg-red-500/20 border border-red-500/40 text-xs font-medium text-red-300 hover:bg-red-500/30"
                >
                  Shut Down All Radios
                </button>
                <button
                  type="button"
                  onClick={() => triggerScenario('reset')}
                  className="px-3.5 py-2 rounded-lg bg-teal-500/20 border border-teal-500/40 text-xs font-medium text-teal-300 hover:bg-teal-500/30"
                >
                  Restore Default State
                </button>
                <button
                  type="button"
                  onClick={rebootAp}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reboot AP (Reset Uptime)</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-5">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                <Terminal className="w-4 h-4 text-teal-400" />
                <span>AP Event & Auth Log ({status.logs.length})</span>
              </h3>
              <div className="space-y-1.5 max-h-72 overflow-y-auto font-mono text-xs">
                {status.logs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center gap-3 px-3 py-1.5 rounded bg-slate-950/70 border border-slate-800/80"
                  >
                    <span className="text-slate-500 shrink-0">
                      {new Date(l.timestamp).toLocaleTimeString()}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] shrink-0 ${
                        l.level === 'WARN'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-teal-500/15 text-teal-300'
                      }`}
                    >
                      {l.level}
                    </span>
                    <span className="text-slate-200">{l.message}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function MetricCard({ icon, label, value, sub }) {
  return (
    <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-xl font-bold font-mono text-white">{value}</div>
      <div className="text-[11px] font-mono text-slate-400">{sub}</div>
    </div>
  );
}
