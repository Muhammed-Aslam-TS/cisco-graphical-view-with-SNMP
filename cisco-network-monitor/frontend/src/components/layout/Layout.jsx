import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Box, LogOut, Menu, Radio, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import Sidebar from './Sidebar';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const {
    switches,
    selectedSwitchId,
    setSelectedSwitchId,
    socketConnected,
    refreshSummary,
    loading,
  } = useNetwork();
  const navigate = useNavigate();
  const location = useLocation();

  const activeSwitch = switches.find((s) => s._id === selectedSwitchId) || switches[0] || null;

  const handleSwitchSelect = (e) => {
    const id = e.target.value;
    setSelectedSwitchId(id);
    if (location.pathname.startsWith('/switches/')) {
      navigate(`/switches/${id}`);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 flex overflow-x-hidden">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-navy-900/90 border-b border-slate-800/80 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden md:flex items-center gap-2 text-xs font-mono px-2.5 py-1 rounded-full border border-slate-800 bg-charcoal-900/80">
              <Radio
                className={`w-3.5 h-3.5 ${
                  socketConnected ? 'text-emerald-400 animate-pulse' : 'text-amber-400'
                }`}
              />
              <span className={socketConnected ? 'text-emerald-300' : 'text-amber-300'}>
                {socketConnected ? 'LIVE STREAM' : 'RECONNECTING'}
              </span>
            </div>

            {/* Global Switch Chooser in Navbar */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-charcoal-900 border border-slate-700/80 focus-within:border-cisco-cyan/60">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    !activeSwitch
                      ? 'bg-slate-600'
                      : activeSwitch.status === 'online'
                      ? 'bg-emerald-400 shadow-[0_0_6px_#10b981]'
                      : activeSwitch.status === 'offline'
                      ? 'bg-red-500'
                      : 'bg-amber-400'
                  }`}
                />
                <Server className="w-3.5 h-3.5 text-cisco-cyan shrink-0 hidden sm:block" />
                <select
                  aria-label="Choose Switch"
                  value={activeSwitch?._id || ''}
                  onChange={handleSwitchSelect}
                  disabled={switches.length === 0}
                  className="bg-transparent text-xs text-white font-medium outline-none cursor-pointer max-w-[170px] sm:max-w-[240px]"
                >
                  {switches.length === 0 ? (
                    <option value="" className="bg-navy-900 text-slate-400">
                      No switches added
                    </option>
                  ) : (
                    switches.map((sw) => (
                      <option key={sw._id} value={sw._id} className="bg-navy-900 text-white">
                        {sw.name} ({sw.managementIp}) — {sw.status}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {activeSwitch && (
                <button
                  type="button"
                  onClick={() => navigate(`/switches/${activeSwitch._id}`)}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-cisco-cyan/15 hover:bg-cisco-cyan/25 text-cisco-cyan border border-cisco-cyan/30 transition"
                  title="Open 3D Switch Telemetry"
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>3D View</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={refreshSummary}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/70 hover:bg-slate-800 text-slate-200 border border-slate-700/70 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cisco-cyan' : ''}`} />
              <span>Sync</span>
            </button>

            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-charcoal-900 border border-slate-800 text-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-cisco-cyan" />
              <span className="text-slate-200 font-medium">{user?.username}</span>
              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-cisco-cyan/15 text-cisco-cyan font-mono">
                {user?.role}
              </span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
