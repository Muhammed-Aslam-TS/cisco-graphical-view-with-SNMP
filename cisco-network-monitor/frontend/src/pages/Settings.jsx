import { useEffect, useState } from 'react';
import { Shield, Users } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/formatters';

export default function Settings() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [form, setForm] = useState({ username: '', email: '', password: '', role: 'operator' });
  const [msg, setMsg] = useState(null);

  const loadAdminData = async () => {
    if (user?.role !== 'admin') return;
    const [uRes, lRes] = await Promise.all([api.get('/auth/users'), api.get('/network/audit-logs')]);
    setUsers(uRes.data.users || []);
    setLogs(lRes.data.logs || []);
  };

  useEffect(() => {
    loadAdminData();
  }, [user?.role]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/auth/users', form);
      setForm({ username: '', email: '', password: '', role: 'operator' });
      setMsg('User created');
      loadAdminData();
    } catch (err) {
      setMsg(err.response?.data?.error || 'Failed to create user');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">System Settings</h1>
        <p className="text-sm text-slate-400">
          Security, role-based access control, and system audit logs
        </p>
      </div>

      <div className="enterprise-panel p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <InfoBox title="SNMP Transport" value="UDP 161 Polling • Optional UDP 162 Traps" />
        <InfoBox title="Credential Storage" value="AES-256-GCM Encrypted at Rest" />
        <InfoBox title="Session Security" value={`Authenticated as ${user?.username} (${user?.role})`} />
      </div>

      {user?.role === 'admin' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="enterprise-panel p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-cisco-cyan" />
              <span>User Accounts & RBAC</span>
            </h2>

            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="Username"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              />
              <input
                required
                type="password"
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
              />
              <div className="flex gap-2">
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg bg-navy-950 border border-slate-700 text-white"
                >
                  <option value="admin">Admin</option>
                  <option value="operator">Operator</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-cisco-cyan text-navy-950 font-semibold"
                >
                  Add
                </button>
              </div>
            </form>
            {msg && <div className="text-xs text-cisco-cyan">{msg}</div>}

            <div className="divide-y divide-slate-800/60 text-xs">
              {users.map((u) => (
                <div key={u._id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-white">{u.username}</span>{' '}
                    <span className="text-slate-400">({u.email})</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-cisco-cyan font-mono uppercase text-[10px]">
                    {u.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="enterprise-panel p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Security Audit Logs</span>
            </h2>
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {logs.map((l) => (
                <div key={l._id} className="p-2.5 rounded-lg bg-navy-900/70 border border-slate-800 flex justify-between gap-2">
                  <div>
                    <span className="font-mono text-cisco-cyan">{l.action}</span>{' '}
                    <span className="text-slate-300">by {l.username}</span>
                    <div className="text-[11px] text-slate-500">
                      {l.resource} {l.resourceId}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                    {formatRelativeTime(l.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="enterprise-panel p-6 text-xs text-slate-400">
          Administrator privileges are required to manage users and view security audit logs.
        </div>
      )}
    </div>
  );
}

function InfoBox({ title, value }) {
  return (
    <div className="enterprise-panel-subtle p-3.5">
      <div className="text-slate-400 text-[11px] uppercase">{title}</div>
      <div className="text-white font-semibold mt-1">{value}</div>
    </div>
  );
}
