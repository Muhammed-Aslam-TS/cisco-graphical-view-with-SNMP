import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, ShieldAlert, Wifi, X } from 'lucide-react';
import api from '../../services/api';

const INITIAL_FORM = {
  name: '',
  managementIp: '',
  model: 'C1300-24P-4G',
  series: 'Catalyst 1300',
  version: 'v3',
  port: 161,
  v3Username: '',
  v3SecurityLevel: 'authPriv',
  v3AuthProtocol: 'sha',
  v3AuthPassword: '',
  v3PrivProtocol: 'aes',
  v3PrivPassword: '',
  community: '',
  pollingIntervalMs: 5000,
  saveOfflineConfig: false,
};

export default function AddSwitchModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [error, setError] = useState(null);
  const [showAuthPwd, setShowAuthPwd] = useState(false);
  const [showPrivPwd, setShowPrivPwd] = useState(false);

  if (!open) return null;

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (['managementIp', 'version', 'v3Username', 'v3AuthProtocol', 'v3AuthPassword', 'v3PrivProtocol', 'v3PrivPassword', 'community'].includes(key)) {
      setTestResult(null);
    }
  };

  const buildPayload = () => ({
    name: form.name.trim(),
    managementIp: form.managementIp.trim(),
    model: form.model.trim(),
    series: form.series.trim(),
    version: form.version,
    port: Number(form.port) || 161,
    pollingIntervalMs: Number(form.pollingIntervalMs) || 5000,
    saveOfflineConfig: form.saveOfflineConfig,
    ...(form.version === 'v3'
      ? {
          v3Username: form.v3Username.trim(),
          v3SecurityLevel: form.v3SecurityLevel,
          v3AuthProtocol: form.v3AuthProtocol,
          v3AuthPassword: form.v3AuthPassword,
          v3PrivProtocol: form.v3PrivProtocol,
          v3PrivPassword: form.v3PrivPassword,
        }
      : {
          community: form.community,
        }),
  });

  const handleTest = async () => {
    setError(null);
    setTestResult(null);
    setTesting(true);
    try {
      const res = await api.post('/switches/test-connection', buildPayload());
      setTestResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'SNMP connection test failed');
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!testResult?.success && !form.saveOfflineConfig) {
      setError('Run "Test SNMP Connection" successfully before saving, or explicitly check "Save as offline configuration".');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/switches', buildPayload());
      onCreated?.(res.data.switch);
      setForm(INITIAL_FORM);
      setTestResult(null);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save switch');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="enterprise-panel w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-navy-900/90">
          <div>
            <h2 className="text-lg font-semibold text-white">Add Cisco Catalyst Switch</h2>
            <p className="text-xs text-slate-400">
              SNMP credentials are encrypted with AES-256-GCM on the backend and never exposed to the browser.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Switch Name *">
              <input
                required
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder="CORE-C1300-01"
                className="input-field"
              />
            </Field>
            <Field label="Management IP *">
              <input
                required
                value={form.managementIp}
                onChange={(e) => setField('managementIp', e.target.value)}
                placeholder="192.168.1.10"
                className="input-field font-mono"
              />
            </Field>
            <Field label="Hardware Model">
              <input
                required
                value={form.model}
                onChange={(e) => setField('model', e.target.value)}
                className="input-field font-mono"
              />
            </Field>
            <Field label="Polling Interval (ms)">
              <select
                value={form.pollingIntervalMs}
                onChange={(e) => setField('pollingIntervalMs', Number(e.target.value))}
                className="input-field"
              >
                <option value={5000}>5 seconds (Recommended)</option>
                <option value={10000}>10 seconds</option>
                <option value={15000}>15 seconds</option>
                <option value={30000}>30 seconds</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
            <Field label="SNMP Version">
              <select
                value={form.version}
                onChange={(e) => setField('version', e.target.value)}
                className="input-field"
              >
                <option value="v3">SNMPv3 (Preferred — Encrypted)</option>
                <option value="v2c">SNMPv2c (Read-Only Community)</option>
              </select>
            </Field>
            <Field label="SNMP UDP Port">
              <input
                type="number"
                value={form.port}
                onChange={(e) => setField('port', e.target.value)}
                className="input-field font-mono"
              />
            </Field>
          </div>

          {form.version === 'v3' ? (
            <div className="enterprise-panel-subtle p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="SNMPv3 Username *">
                  <input
                    required
                    value={form.v3Username}
                    onChange={(e) => setField('v3Username', e.target.value)}
                    placeholder="netmon_ro"
                    className="input-field font-mono"
                  />
                </Field>
                <Field label="Security Level">
                  <select
                    value={form.v3SecurityLevel}
                    onChange={(e) => setField('v3SecurityLevel', e.target.value)}
                    className="input-field"
                  >
                    <option value="authPriv">authPriv (Auth + Privacy)</option>
                    <option value="authNoPriv">authNoPriv (Auth Only)</option>
                    <option value="noAuthNoPriv">noAuthNoPriv</option>
                  </select>
                </Field>
                <Field label="Authentication Protocol">
                  <select
                    value={form.v3AuthProtocol}
                    onChange={(e) => setField('v3AuthProtocol', e.target.value)}
                    className="input-field"
                  >
                    <option value="sha">SHA (HMAC-SHA-96)</option>
                    <option value="sha256">SHA-256</option>
                    <option value="md5">MD5</option>
                  </select>
                </Field>
                <Field label="Authentication Password">
                  <div className="relative">
                    <input
                      type={showAuthPwd ? 'text' : 'password'}
                      required={form.v3SecurityLevel !== 'noAuthNoPriv'}
                      value={form.v3AuthPassword}
                      onChange={(e) => setField('v3AuthPassword', e.target.value)}
                      className="input-field pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPwd((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                      title={showAuthPwd ? 'Hide password' : 'Show password'}
                    >
                      {showAuthPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>
                <Field label="Privacy Protocol">
                  <select
                    value={form.v3PrivProtocol}
                    onChange={(e) => setField('v3PrivProtocol', e.target.value)}
                    className="input-field"
                  >
                    <option value="aes">AES-128</option>
                    <option value="aes256r">AES-256</option>
                    <option value="des">DES</option>
                  </select>
                </Field>
                <Field label="Privacy Password">
                  <div className="relative">
                    <input
                      type={showPrivPwd ? 'text' : 'password'}
                      required={form.v3SecurityLevel === 'authPriv'}
                      value={form.v3PrivPassword}
                      onChange={(e) => setField('v3PrivPassword', e.target.value)}
                      className="input-field pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPrivPwd((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                      title={showPrivPwd ? 'Hide password' : 'Show password'}
                    >
                      {showPrivPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>
              </div>
            </div>
          ) : (
            <div className="enterprise-panel-subtle p-4">
              <Field label="SNMPv2c Read-Only Community String *">
                <input
                  type="password"
                  required
                  value={form.community}
                  onChange={(e) => setField('community', e.target.value)}
                  placeholder="Enter RO community string"
                  className="input-field"
                />
              </Field>
            </div>
          )}

          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.saveOfflineConfig}
              onChange={(e) => setField('saveOfflineConfig', e.target.checked)}
              className="rounded border-slate-700 bg-navy-950 text-cisco-cyan"
            />
            <span>Save as offline configuration (allow saving if switch is currently unreachable)</span>
          </label>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {testResult?.success && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>SNMP Connection Verified!</span>
              </div>
              <div className="font-mono text-[11px] text-emerald-300/90">
                sysName: {testResult.systemInfo?.sysName || 'N/A'} • Ports: {testResult.physicalPortCount} physical /{' '}
                {testResult.interfaceCount} total
              </div>
              {testResult.systemInfo?.sysDescr && (
                <div className="text-[11px] text-slate-300 truncate">{testResult.systemInfo.sysDescr}</div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || !form.managementIp}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cisco-cyan border border-cisco-cyan/30 text-xs font-semibold disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
              <span>Test SNMP Connection</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold text-xs disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Switch</span>
              </button>
            </div>
          </div>
        </form>
      </div>
      <style>{`
        .input-field {
          width: 100%;
          padding: 0.5rem 0.75rem;
          border-radius: 0.5rem;
          background: #060a14;
          border: 1px solid #263248;
          color: #f1f5f9;
          font-size: 0.8125rem;
          outline: none;
        }
        .input-field:focus {
          border-color: #00bceb;
        }
      `}</style>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-300 mb-1.5">{label}</label>
      {children}
    </div>
  );
}
