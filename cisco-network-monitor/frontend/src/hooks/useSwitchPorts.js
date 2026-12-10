import { useEffect, useMemo, useState } from 'react';
import { useNetwork } from '../context/NetworkContext';
import api from '../services/api';

export function useSwitchPorts(switchId) {
  const { portsBySwitch } = useNetwork();
  const [fetchedPorts, setFetchedPorts] = useState([]);
  const [selectedPort, setSelectedPort] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadPorts() {
      if (!switchId) {
        setFetchedPorts([]);
        return;
      }
      try {
        const res = await api.get(`/switches/${switchId}/ports`);
        if (active) setFetchedPorts(res.data.ports || []);
      } catch {
        if (active) setFetchedPorts([]);
      }
    }
    loadPorts();
    return () => {
      active = false;
    };
  }, [switchId]);

  const livePorts = useMemo(() => {
    if (!switchId) return [];
    return portsBySwitch[switchId] || fetchedPorts;
  }, [switchId, portsBySwitch, fetchedPorts]);

  const physicalPorts = useMemo(
    () =>
      livePorts
        .filter((p) => p.isPhysical)
        .sort((a, b) => (a.portNumber ?? a.ifIndex) - (b.portNumber ?? b.ifIndex)),
    [livePorts]
  );

  const currentSelectedPort = useMemo(() => {
    if (!selectedPort) return physicalPorts[0] || null;
    return livePorts.find((p) => p.ifIndex === selectedPort.ifIndex) || physicalPorts[0] || selectedPort;
  }, [selectedPort, livePorts, physicalPorts]);

  const selectPortByIfIndex = (ifIndex) => {
    if (ifIndex === null || ifIndex === undefined) return;
    const match = livePorts.find((p) => p.ifIndex === ifIndex);
    if (match) setSelectedPort(match);
  };

  return {
    livePorts,
    physicalPorts,
    currentSelectedPort,
    setSelectedPort,
    selectPortByIfIndex,
  };
}
