export const SCENARIOS = [
  {
    id: 1,
    name: 'All 24 Ethernet Ports Connected',
    description: 'Connects all 24 GE ports with low/normal traffic and clears error injection.',
  },
  {
    id: 2,
    name: 'Five Ports Disconnected',
    description: 'Disconnects ports 5, 10, 14, 18, and 22 (admin up, link down -> red LEDs).',
  },
  {
    id: 3,
    name: 'Heavy Traffic on Ports 1, 2 & 3',
    description: 'Connects ports 1, 2, and 3 and switches them to heavy traffic profile (180-750 Mbps).',
  },
  {
    id: 4,
    name: 'Port 8 Packet Errors',
    description: 'Connects port 8 and injects continuous inbound/outbound packet errors.',
  },
  {
    id: 5,
    name: 'Switch Unreachable (SNMP Down)',
    description: 'Stops the virtual SNMP UDP agent so the monitoring system detects an unreachable switch.',
  },
  {
    id: 6,
    name: 'PoE Approaching Budget',
    description: 'Raises PoE draw across ports 1-12 so total PoE approaches the 195 W budget.',
  },
  {
    id: 7,
    name: 'LLDP Neighbor Disappears',
    description: 'Removes DIST-SW-02 from the LLDP neighbor table on SFP port 25.',
  },
  {
    id: 8,
    name: 'Switch Restart & Uptime Reset',
    description: 'Resets sysUpTime, clears interface counters, and briefly restarts the SNMP agent.',
  },
];

export async function runScenario(scenarioId, { state, snmpController }) {
  const id = Number(scenarioId);
  state.activeScenario = id;

  switch (id) {
    case 1: {
      if (!state.agentRunning) await snmpController.start();
      for (const p of state.ports) {
        if (p.portType === 'ethernet') {
          p.adminStatus = 'up';
          p.linkConnected = true;
          p.errorRatePerSec = 0;
          if (p.trafficProfile === 'idle') p.trafficProfile = 'low';
          state._recomputeOper(p);
        }
      }
      break;
    }

    case 2: {
      if (!state.agentRunning) await snmpController.start();
      for (const portNum of [5, 10, 14, 18, 22]) {
        state.disconnectPort(portNum);
      }
      break;
    }

    case 3: {
      if (!state.agentRunning) await snmpController.start();
      for (const portNum of [1, 2, 3]) {
        state.connectPort(portNum);
        state.setPortTraffic(portNum, 'heavy');
      }
      break;
    }

    case 4: {
      if (!state.agentRunning) await snmpController.start();
      state.connectPort(8);
      state.setPortTraffic(8, 'normal');
      state.injectErrors(8, { inErrors: 15, outErrors: 5, errorRatePerSec: 6 });
      break;
    }

    case 5: {
      await snmpController.stop();
      break;
    }

    case 6: {
      if (!state.agentRunning) await snmpController.start();
      const targetPerPort = Number(((state.poeTotalBudgetWatts * 0.94) / 12).toFixed(2));
      for (let portNum = 1; portNum <= 12; portNum += 1) {
        state.connectPort(portNum);
        state.setPortPoe(portNum, {
          adminEnabled: true,
          fault: false,
          allocatedWatts: Math.min(30, Number((targetPerPort + 2).toFixed(2))),
          consumedWatts: targetPerPort,
        });
      }
      break;
    }

    case 7: {
      if (!state.agentRunning) await snmpController.start();
      const peer = state.neighbors.find((n) => n.sysName === 'DIST-SW-02') || state.neighbors[0];
      if (peer) peer.active = false;
      break;
    }

    case 8: {
      state.startedAt = Date.now();
      state.resetAllCounters();
      for (const n of state.neighbors) n.active = true;
      await snmpController.restart();
      break;
    }

    default: {
      const err = new Error(`Unknown scenario ID: ${scenarioId}`);
      err.statusCode = 400;
      throw err;
    }
  }

  state.onChange?.();
  return { scenario: SCENARIOS.find((s) => s.id === id), status: state.getStatusSnapshot() };
}
