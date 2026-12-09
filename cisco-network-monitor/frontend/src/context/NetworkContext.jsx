import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import { useAuth } from './AuthContext';

const NetworkContext = createContext(null);

export function NetworkProvider({ children }) {
  const { token, user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [switches, setSwitches] = useState([]);
  const [selectedSwitchId, setSelectedSwitchId] = useState(null);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [portsBySwitch, setPortsBySwitch] = useState({});
  const [socketConnected, setSocketConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const refreshSummary = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/network/summary');
      setSummary(res.data.summary);
      setSwitches(res.data.switches || []);
      setRecentAlerts(res.data.recentAlerts || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load network telemetry');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token || !user) {
      disconnectSocket();
      setSocketConnected(false);
      return undefined;
    }

    refreshSummary();
    const sock = connectSocket(token);

    sock.on('connect', () => setSocketConnected(true));
    sock.on('disconnect', () => setSocketConnected(false));

    sock.on('switch:update', (updatedSwitch) => {
      setSwitches((prev) => {
        const idx = prev.findIndex((s) => s._id === updatedSwitch._id);
        if (idx === -1) return [...prev, updatedSwitch];
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...updatedSwitch };
        return copy;
      });
      // Recompute summary counters locally from updated switches
      setSummary((prev) => {
        if (!prev) return prev;
        return prev;
      });
      refreshSummary();
    });

    sock.on('switch:ports', ({ switchId, portSummary, interfaces }) => {
      setPortsBySwitch((prev) => ({
        ...prev,
        [switchId]: interfaces,
      }));
      setSwitches((prev) =>
        prev.map((s) => (s._id === switchId ? { ...s, portSummary } : s))
      );
    });

    sock.on('alert:new', (alert) => {
      setRecentAlerts((prev) => [alert, ...prev].slice(0, 20));
      refreshSummary();
    });

    return () => {
      disconnectSocket();
    };
  }, [token, user, refreshSummary]);

  useEffect(() => {
    if (switches.length === 0) {
      setSelectedSwitchId(null);
      return;
    }
    setSelectedSwitchId((prev) =>
      prev && switches.some((s) => s._id === prev) ? prev : switches[0]._id
    );
  }, [switches]);

  return (
    <NetworkContext.Provider
      value={{
        summary,
        switches,
        selectedSwitchId,
        setSelectedSwitchId,
        recentAlerts,
        portsBySwitch,
        socketConnected,
        loading,
        error,
        refreshSummary,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetwork() {
  return useContext(NetworkContext);
}
