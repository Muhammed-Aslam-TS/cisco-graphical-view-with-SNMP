import { useEffect, useState } from 'react';
import { KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import api from '../services/api';

export default function SnmpSettings() {
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    version: 'v3',
    port: 161,
    username: '',
    securityLevel: 'authPriv',
    authProtocol: 'sha',
    authPassword: '',
    privProtocol: 'aes',
    privPassword: '',
    community: '',
  });
  const [error, setError] = useState(null);

  const loadConfigs = async () => {
    try {
      setLoading(true);
      const res = await api.get('/snmp-configs');
      setConfigs(res.data.configs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigs();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const payload =
        form.version === 'v3'
          ? {
              name: form.name,
              version: 'v3',
              port: Number(form.port) || 161,
              v3: {
                username: form.username,
                securityLevel: form.securityLevel,
                authProtocol: form.authProtocol,
                authPassword: form.authPassword,
                privProtocol: form.privProtocol,
                privPassword: form.privPassword,
              },
            }
          : {
              name: form.name,
              version: 'v2c',
              port: Number(form.port) || 161,
              v2c: { community: form.community },
            };

      await api.post('/snmp-configs', payload);
      setShowForm(false);
      loadConfigs();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save SNMP profile');
    }
  };

  const handleDelete = async (id) => {
    setError(null);
    try {
      await api.delete(`/snmp-configs/${id}`);
      loadConfigs();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete profile');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">SNMP Settings</h1>
          <p className="text-sm text-slate-400">
            Encrypted SNMPv3 (authPriv SHA/AES) and SNMPv2c credential profiles
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cisco-cyan text-navy-950 font-semibold text-xs"
        >
          <Plus className="w-4 h-4" />
          <span>New SNMP Profile</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="enterprise-panel p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-300 mb-1">Profile Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Version</label>
              <select
                value={form.version}
                onChange={(e) => setForm({ ...form, version: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              >
                <option value="v3">SNMPv3</option>
                <option value="v2c">SNMPv2c</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">UDP Port</label>
              <input
                type="number"
                value={form.port}
                onChange={(e) => setForm({ ...form, port: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
              />
            </div>
          </div>

          {form.version === 'v3' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-300 mb-1">Username</label>
                <input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Auth Protocol & Password</label>
                <div className="flex gap-2">
                  <select
                    value={form.authProtocol}
                    onChange={(e) => setForm({ ...form, authProtocol: e.target.value })}
                    className="px-2 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
                  >
                    <option value="sha">SHA</option>
                    <option value="sha256">SHA256</option>
                    <option value="md5">MD5</option>
                  </select>
                  <input
                    type="password"
                    required
                    value={form.authPassword}
                    onChange={(e) => setForm({ ...form, authPassword: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
                    placeholder="Auth password"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Priv Protocol & Password</label>
                <div className="flex gap-2">
                  <select
                    value={form.privProtocol}
                    onChange={(e) => setForm({ ...form, privProtocol: e.target.value })}
                    className="px-2 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
                  >
                    <option value="aes">AES</option>
                    <option value="aes256r">AES256</option>
                    <option value="des">DES</option>
                  </select>
                  <input
                    type="password"
                    required
                    value={form.privPassword}
                    onChange={(e) => setForm({ ...form, privPassword: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
                    placeholder="Privacy password"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-slate-300 mb-1">Read-Only Community</label>
              <input
                type="password"
                required
                value={form.community}
                onChange={(e) => setForm({ ...form, community: e.target.value })}
                className="w-full max-w-sm px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-slate-400">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-cisco-cyan text-navy-950 font-semibold">
              Save Encrypted Profile
            </button>
          </div>
        </form>
      )}

      <div className="enterprise-panel p-5">
        {loading ? (
          <div className="text-sm text-slate-400">Loading SNMP profiles...</div>
        ) : configs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">No SNMP profiles saved yet.</div>
        ) : (
          <div className="space-y-3">
            {configs.map((c) => (
              <div
                key={c._id}
                className="p-4 rounded-xl bg-navy-900/70 border border-slate-800 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <KeyRound className="w-5 h-5 text-cisco-cyan" />
                  <div>
                    <div className="text-sm font-semibold text-white">{c.name}</div>
                    <div className="text-xs font-mono text-slate-400">
                      {c.version === 'v3'
                        ? `SNMPv3 • ${c.v3?.username} • ${c.v3?.securityLevel} (${c.v3?.authProtocol}/${c.v3?.privProtocol})`
                        : `SNMPv2c • Port ${c.port}`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full">
                    <ShieldCheck className="w-3.5 h-3.5" /> Credentials Encrypted
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(c._id)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-300 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
