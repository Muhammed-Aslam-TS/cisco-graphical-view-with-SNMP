import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { getSocket } from '../services/socket';

/**
 * Fetches /api/network/topology and streams real-time SNMP updates
 * (switch:ports, switch:update, switch:topology) onto nodes & edges.
 */
export function useLiveTopology(switchId = null, enabled = true) {
  const [topology, setTopology] = useState({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(enabled);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setTopology({ nodes: [], edges: [] });
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const url = switchId ? `/network/topology?switchId=${switchId}` : '/network/topology';
      const res = await api.get(url);
      setTopology({
        nodes: res.data.nodes || [],
        edges: res.data.edges || [],
      });
      setLastSyncAt(new Date().toISOString());
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load SNMP topology');
    } finally {
      setLoading(false);
    }
  }, [switchId, enabled]);

  useEffect(() => {
    if (!enabled) {
      setTopology({ nodes: [], edges: [] });
      setLoading(false);
      return undefined;
    }
    refresh();
    const sock = getSocket();
    if (!sock) return undefined;

    const onTopologyChange = (payload) => {
      if (switchId && payload?.switchId && payload.switchId !== switchId) return;
      refresh();
    };

    const onPortsUpdate = ({ switchId: evSwId, timestamp, portSummary, interfaces }) => {
      if (!evSwId || (switchId && evSwId !== switchId)) return;
      if (!Array.isArray(interfaces)) return;

      const byIfIndex = new Map();
      let switchInBps = 0;
      let switchOutBps = 0;
      for (const iface of interfaces) {
        byIfIndex.set(iface.ifIndex, iface);
        if (iface.isPhysical) {
          switchInBps += iface.inBps || 0;
          switchOutBps += iface.outBps || 0;
        }
      }

      setLastSyncAt(timestamp || new Date().toISOString());
      setTopology((prev) => {
        if (!prev.edges.length && !prev.nodes.length) return prev;

        const targetStatusByNodeId = new Map();
        const nextEdges = prev.edges.map((edge) => {
          if (edge.switchId !== evSwId) return edge;
          const iface = byIfIndex.get(edge.ifIndex);
          if (!iface) return edge;

          const status = iface.operStatus || 'unknown';
          targetStatusByNodeId.set(edge.target, status === 'up' ? 'online' : 'offline');

          return {
            ...edge,
            sourceInterface: iface.name || edge.sourceInterface,
            status,
            speedBps: iface.speedBps ?? edge.speedBps ?? 0,
            vlanId: iface.vlanId ?? edge.vlanId ?? null,
            hasTraffic: Boolean(iface.hasTrafficActivity),
            inBps: iface.inBps || 0,
            outBps: iface.outBps || 0,
            inErrors: iface.inErrors ?? edge.inErrors ?? 0,
            outErrors: iface.outErrors ?? edge.outErrors ?? 0,
            poeWatts: iface.poe?.supported ? iface.poe.consumedWatts ?? null : null,
          };
        });

        const nextNodes = prev.nodes.map((node) => {
          if (node.id === `switch:${evSwId}`) {
            return {
              ...node,
              status: 'online',
              portSummary: portSummary || node.portSummary,
              totalInBps: switchInBps,
              totalOutBps: switchOutBps,
            };
          }
          if (targetStatusByNodeId.has(node.id) && node.type !== 'switch') {
            return {
              ...node,
              status: targetStatusByNodeId.get(node.id),
            };
          }
          return node;
        });

        return { nodes: nextNodes, edges: nextEdges };
      });
    };

    const onSwitchUpdate = (sw) => {
      if (!sw?._id || (switchId && sw._id !== switchId)) return;
      const isOffline = sw.status === 'offline';

      setTopology((prev) => {
        if (!prev.nodes.length) return prev;
        const swNodeId = `switch:${sw._id}`;
        const nextNodes = prev.nodes.map((n) =>
          n.id === swNodeId
            ? {
                ...n,
                label: sw.name || n.label,
                status: sw.status || n.status,
                portSummary: sw.portSummary || n.portSummary,
              }
            : n
        );
        const nextEdges = isOffline
          ? prev.edges.map((e) =>
              e.switchId === sw._id
                ? { ...e, status: 'offline', hasTraffic: false, inBps: 0, outBps: 0 }
                : e
            )
          : prev.edges;

        return { nodes: nextNodes, edges: nextEdges };
      });
    };

    sock.on('switch:topology', onTopologyChange);
    sock.on('switch:ports', onPortsUpdate);
    sock.on('switch:update', onSwitchUpdate);
    return () => {
      sock.off('switch:topology', onTopologyChange);
      sock.off('switch:ports', onPortsUpdate);
      sock.off('switch:update', onSwitchUpdate);
    };
  }, [refresh, switchId]);

  return { topology, loading, lastSyncAt, error, refresh };
}
