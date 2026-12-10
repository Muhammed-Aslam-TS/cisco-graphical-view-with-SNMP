import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Settings2,
  ShieldAlert,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import api from '../../services/api';

export default function DevicePortalModal({ device, onClose }) {
  const [ipAddress, setIpAddress] = useState(device?.ipAddress || '');
  const [protocol, setProtocol] = useState('https');
  const [port, setPort] = useState('443');
  const [path, setPath] = useState('/');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [probe, setProbe] = useState(null);
  const [error, setError] = useState(null);
  const [showIframe, setShowIframe] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [copiedSsh, setCopiedSsh] = useState(false);

  useEffect(() => {
    setIpAddress(device?.ipAddress || '');
    const hintText = `${device?.sysDescr || ''} ${device?.portDesc || ''}`;
    const httpMatch = hintText.match(/HTTP:(\d{2,5})/i);
    if (httpMatch) {
      setProtocol('http');
      setPort(httpMatch[1]);
    } else {
      setProtocol('https');
      setPort('443');
    }
    setPath('/');
    setUsername('');
    setPassword('');
    setProbe(null);
    setError(null);
    setShowIframe(false);
    setMaximized(false);
  }, [device]);

  if (!device) return null;

  const cleanPort = Number.parseInt(port, 10);
  const isDefaultPort =
    (protocol === 'https' && cleanPort === 443) || (protocol === 'http' && cleanPort === 80);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const targetUrl = ipAddress.trim()
    ? `${protocol}://${ipAddress.trim()}${
        Number.isFinite(cleanPort) && !isDefaultPort ? `:${cleanPort}` : ''
      }${normalizedPath}`
    : '';

  const handleProtocolChange = (nextProto) => {
    setProtocol(nextProto);
    if (nextProto === 'https' && (port === '80' || port === '8080')) setPort('443');
    if (nextProto === 'http' && (port === '443' || port === '8443')) setPort('80');
  };

  const handleVerifyPortal = async (e) => {
    e.preventDefault();
    if (!ipAddress.trim()) {
      setError('Enter the device IPv4 address first');
      return;
    }
    try {
      setChecking(true);
      setError(null);
      setProbe(null);
      const res = await api.post('/network/devices/portal-check', {
        ipAddress: ipAddress.trim(),
        protocol,
        port: Number.isFinite(cleanPort) ? cleanPort : undefined,
        path: normalizedPath,
        username: username.trim() || undefined,
        password: password || undefined,
      });
      setProbe(res.data);
      if (res.data?.reachable && res.data?.canEmbedInIframe && res.data?.authenticated) {
        setShowIframe(true);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to check device web portal');
    } finally {
      setChecking(false);
    }
  };

  const handleOpenExternal = () => {
    if (!targetUrl) return;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const sshCmd = `ssh ${username.trim() || 'admin'}@${ipAddress.trim() || '<device-ip>'}`;

  const handleCopySsh = async () => {
    try {
      await navigator.clipboard.writeText(sshCmd);
      setCopiedSsh(true);
      setTimeout(() => setCopiedSsh(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center ${
        maximized && showIframe ? 'p-0' : 'p-3 sm:p-4'
      }`}
    >
      <div
        className={`enterprise-panel flex flex-col border-cisco-cyan/40 shadow-2xl overflow-hidden transition-all ${
          showIframe
            ? maximized
              ? 'w-screen h-screen rounded-none'
              : 'w-[96vw] max-w-6xl h-[90vh]'
            : 'w-full max-w-2xl max-h-[92vh]'
        }`}
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-navy-900/90 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cisco-cyan/15 border border-cisco-cyan/30 flex items-center justify-center text-cisco-cyan shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">
                Device Management Portal — {device.label || device.hostname || ipAddress || 'Device'}
              </h2>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                {targetUrl || String(device.deviceType || 'device').replace('_', ' ')}
                {device.macAddress ? ` • MAC: ${device.macAddress}` : ''}
                {device.portName ? ` • Port: ${device.portName}` : ''}
                {device.vlanId ? ` • VLAN ${device.vlanId}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showIframe && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowIframe(false);
                    setMaximized(false);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition"
                >
                  <Settings2 className="w-3.5 h-3.5 text-cisco-cyan" />
                  <span>Connection Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMaximized((m) => !m)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white"
                  title={maximized ? 'Restore size' : 'Maximize portal view'}
                >
                  {maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold text-xs transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Tab</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showIframe && targetUrl ? (
          <div className="flex-1 w-full bg-[#060e17] overflow-hidden">
            <iframe
              title={`Device Portal ${targetUrl}`}
              src={targetUrl}
              className="w-full h-full border-0"
              sandbox="allow-same-origin allow-scripts allow-forms"
            />
          </div>
        ) : (
        <form onSubmit={handleVerifyPortal} className="p-5 space-y-4 overflow-y-auto flex-1">
          {!device.ipAddress && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              No management IP was learned for this MAC via SNMP ARP/LLDP yet. Enter the device IP below to connect.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Device IP Address
              </label>
              <input
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="192.168.2.51"
                className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-slate-700 text-xs font-mono text-white focus:border-cisco-cyan outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Protocol
              </label>
              <select
                value={protocol}
                onChange={(e) => handleProtocolChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-slate-700 text-xs font-mono text-white focus:border-cisco-cyan outline-none"
              >
                <option value="https">HTTPS</option>
                <option value="http">HTTP</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Port
              </label>
              <input
                type="number"
                min="1"
                max="65535"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-slate-700 text-xs font-mono text-white focus:border-cisco-cyan outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Portal Path
            </label>
            <input
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/"
              className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-slate-700 text-xs font-mono text-white focus:border-cisco-cyan outline-none"
            />
          </div>

          <div className="rounded-xl bg-navy-950/70 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <KeyRound className="w-3.5 h-3.5 text-cisco-cyan" />
                <span>Device Portal Authentication (Transient — Never Stored)</span>
              </div>
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Admin Username
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-slate-700 text-xs font-mono text-white focus:border-cisco-cyan outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Admin Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Device login password"
                  className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-slate-700 text-xs font-mono text-white focus:border-cisco-cyan outline-none"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          {probe && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                probe.reachable
                  ? probe.authRequired
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-red-500/10 border-red-500/30 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {probe.reachable ? (
                  probe.authRequired ? (
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )
                ) : (
                  <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                )}
                <span>
                  {probe.reachable
                    ? `Portal Reachable • HTTP ${probe.statusCode} ${probe.statusMessage || ''}`
                    : 'Device Web Portal Unreachable'}
                </span>
              </div>

              {probe.reachable ? (
                <div className="font-mono text-[11px] space-y-0.5 text-slate-200">
                  {probe.pageTitle && <div>Title: {probe.pageTitle}</div>}
                  {probe.serverHeader && <div>Server: {probe.serverHeader}</div>}
                  {probe.authRequired && (
                    <div>
                      Authentication Required ({probe.authScheme || 'HTTP 401/403'}) — enter valid credentials above or sign in inside the opened portal tab.
                    </div>
                  )}
                  {probe.authenticated && (
                    <div className="text-emerald-300">
                      HTTP Basic Authentication accepted by device.
                    </div>
                  )}
                  {probe.selfSignedCert && (
                    <div className="text-amber-300">
                      TLS Notice: Device uses a self-signed certificate (browser may prompt once when opened in a tab).
                    </div>
                  )}
                  {!probe.canEmbedInIframe && (
                    <div className="text-slate-300">
                      Device sends X-Frame-Options/CSP blocking inline embed — use Open Device Portal Tab.
                    </div>
                  )}
                </div>
              ) : (
                <div className="font-mono text-[11px] text-red-300">
                  {probe.error || 'No HTTP/HTTPS listener responded on this device port.'}
                </div>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-charcoal-900 border border-slate-800 text-[11px] font-mono text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-slate-400" />
              <span>{sshCmd}</span>
              <button
                type="button"
                onClick={handleCopySsh}
                className="text-cisco-cyan hover:text-white ml-1"
                title="Copy SSH command"
              >
                <Copy className="w-3 h-3" />
              </button>
              {copiedSsh && <span className="text-emerald-400 text-[10px]">Copied</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={checking || !ipAddress.trim()}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-white disabled:opacity-50 transition"
              >
                {checking ? 'Verifying...' : 'Verify & Authenticate'}
              </button>

              {probe?.reachable && probe?.canEmbedInIframe && (
                <button
                  type="button"
                  onClick={() => setShowIframe((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-medium text-emerald-300 transition"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>{showIframe ? 'Hide Inline View' : 'Inline View'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenExternal}
                disabled={!targetUrl}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cisco-cyan hover:bg-cisco-teal text-navy-950 font-semibold text-xs disabled:opacity-50 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Portal Tab</span>
              </button>
            </div>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
