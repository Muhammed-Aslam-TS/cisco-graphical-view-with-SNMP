import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import Layout from './components/layout/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Switches from './pages/Switches';
import SwitchDetails from './pages/SwitchDetails';
import NetworkTopology from './pages/NetworkTopology';
import Ports from './pages/Ports';
import VLANs from './pages/VLANs';
import PoeMonitoring from './pages/PoeMonitoring';
import Devices from './pages/Devices';
import Traffic from './pages/Traffic';
import Alerts from './pages/Alerts';
import SnmpSettings from './pages/SnmpSettings';
import Settings from './pages/Settings';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center text-sm text-slate-400">
        Verifying session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NetworkProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="switches" element={<Switches />} />
              <Route path="switches/:id" element={<SwitchDetails />} />
              <Route path="topology" element={<NetworkTopology />} />
              <Route path="ports" element={<Ports />} />
              <Route path="vlans" element={<VLANs />} />
              <Route path="poe" element={<PoeMonitoring />} />
              <Route path="devices" element={<Devices />} />
              <Route path="traffic" element={<Traffic />} />
              <Route path="alerts" element={<Alerts />} />
              <Route path="snmp-settings" element={<SnmpSettings />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </NetworkProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
