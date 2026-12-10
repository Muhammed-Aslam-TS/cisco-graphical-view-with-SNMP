import { z } from 'zod';
import { SCENARIOS, runScenario } from '../engine/scenarios.js';

const trafficSchema = z.object({
  profile: z.enum(['idle', 'low', 'normal', 'heavy', 'custom']),
  customRateBps: z
    .object({
      inBps: z.number().min(0).max(10_000_000_000).optional(),
      outBps: z.number().min(0).max(10_000_000_000).optional(),
    })
    .optional(),
});

const downSchema = z
  .object({
    mode: z.enum(['disconnect', 'disable']).default('disconnect'),
  })
  .optional();

const ipv4OrEmpty = z
  .union([
    z.string().regex(/^(\d{1,3}\.){3}\d{1,3}$/, 'Invalid IPv4 address'),
    z.literal(''),
    z.null(),
  ])
  .optional();

const updatePortSchema = z.object({
  adminStatus: z.enum(['up', 'down']).optional(),
  linkConnected: z.boolean().optional(),
  speedMbps: z.number().int().optional(),
  duplex: z.enum(['full', 'half', 'unknown']).optional(),
  vlanId: z.number().int().min(1).max(4094).optional(),
  interfaceIp: ipv4OrEmpty,
  connectedIp: ipv4OrEmpty,
  trafficProfile: z.enum(['idle', 'low', 'normal', 'heavy', 'custom']).optional(),
  customRateBps: z
    .object({
      inBps: z.number().min(0).max(10_000_000_000).optional(),
      outBps: z.number().min(0).max(10_000_000_000).optional(),
    })
    .optional(),
  injectErrors: z
    .object({
      inErrors: z.number().int().min(0).optional(),
      outErrors: z.number().int().min(0).optional(),
      errorRatePerSec: z.number().min(0).max(10000).optional(),
    })
    .optional(),
  poe: z
    .object({
      adminEnabled: z.boolean().optional(),
      allocatedWatts: z.number().min(0).max(60).optional(),
      consumedWatts: z.number().min(0).max(60).optional(),
      fault: z.boolean().optional(),
    })
    .optional(),
  neighbor: z
    .object({
      sysName: z.string().min(1).max(64).optional(),
      sysDescr: z.string().max(160).optional(),
      managementIp: ipv4OrEmpty,
      chassisId: z.string().max(32).optional(),
      portId: z.string().max(32).optional(),
      portDesc: z.string().max(120).optional(),
      active: z.boolean().optional(),
    })
    .optional(),
});

export function createSimulatorController({ state, snmpAgent, trafficEngine }) {
  const snmpController = {
    start: () => snmpAgent.start(),
    stop: () => snmpAgent.stop(),
    restart: () => snmpAgent.restart(),
  };

  return {
    getStatus: (_req, res) => {
      res.json(state.getStatusSnapshot());
    },

    getInterfaces: (_req, res) => {
      res.json({
        interfaces: state.ports.map((p) => state.serializePort(p)),
      });
    },

    getTraffic: (_req, res) => {
      const ports = state.ports.map((p) => ({
        ifIndex: p.ifIndex,
        portNumber: p.portNumber,
        name: p.name,
        operStatus: p.operStatus,
        trafficProfile: p.trafficProfile,
        currentInBps: p.currentInBps,
        currentOutBps: p.currentOutBps,
        inOctets: p.inOctets.toString(),
        outOctets: p.outOctets.toString(),
        inErrors: p.inErrors,
        outErrors: p.outErrors,
        inDiscards: p.inDiscards,
        outDiscards: p.outDiscards,
      }));
      res.json({
        trafficRunning: state.trafficRunning,
        totalInBps: ports.reduce((a, b) => a + b.currentInBps, 0),
        totalOutBps: ports.reduce((a, b) => a + b.currentOutBps, 0),
        ports,
      });
    },

    getVlans: (_req, res) => {
      const vlans = state.vlans.map((v) => ({
        ...v,
        untaggedPorts: state.ports.filter((p) => p.pvid === v.vlanId).map((p) => p.portNumber),
        taggedPorts: state.ports
          .filter((p) => p.taggedVlans.includes(v.vlanId) && p.pvid !== v.vlanId)
          .map((p) => p.portNumber),
      }));
      res.json({ vlans });
    },

    getPoe: (_req, res) => {
      const poePorts = state.ports
        .filter((p) => p.poe.supported)
        .map((p) => ({
          ifIndex: p.ifIndex,
          portNumber: p.portNumber,
          name: p.name,
          operStatus: p.operStatus,
          ...p.poe,
        }));
      res.json({
        summary: state.getPoeSummary(),
        ports: poePorts,
      });
    },

    getNeighbors: (_req, res) => {
      res.json({ neighbors: state.neighbors });
    },

    getScenarios: (_req, res) => {
      res.json({ scenarios: SCENARIOS, activeScenario: state.activeScenario });
    },

    startSimulator: async (_req, res, next) => {
      try {
        await snmpAgent.start();
        trafficEngine.start();
        res.json({ message: 'Virtual SNMP agent and traffic engine started', status: state.getStatusSnapshot() });
      } catch (err) {
        next(err);
      }
    },

    stopSimulator: async (_req, res, next) => {
      try {
        trafficEngine.stop();
        await snmpAgent.stop();
        res.json({ message: 'Virtual SNMP agent and traffic engine stopped', status: state.getStatusSnapshot() });
      } catch (err) {
        next(err);
      }
    },

    restartSimulator: async (_req, res, next) => {
      try {
        state.startedAt = Date.now();
        await snmpAgent.restart();
        trafficEngine.start();
        res.json({ message: 'Virtual switch restarted', status: state.getStatusSnapshot() });
      } catch (err) {
        next(err);
      }
    },

    startTraffic: (_req, res) => {
      trafficEngine.start();
      res.json({ trafficRunning: true, status: state.getStatusSnapshot() });
    },

    stopTraffic: (_req, res) => {
      trafficEngine.stop();
      snmpAgent.syncCounters();
      res.json({ trafficRunning: false, status: state.getStatusSnapshot() });
    },

    enableAllPorts: (_req, res) => {
      state.enableAllPorts();
      res.json({ message: 'All 28 ports enabled and connected', status: state.getStatusSnapshot() });
    },

    disableAllPorts: (_req, res) => {
      state.disableAllPorts();
      res.json({ message: 'All 28 ports administratively disabled', status: state.getStatusSnapshot() });
    },

    resetAllCounters: (_req, res) => {
      state.resetAllCounters();
      res.json({ message: 'All interface counters reset', status: state.getStatusSnapshot() });
    },

    simulateRandomFailures: (_req, res) => {
      const affected = [];
      for (let i = 0; i < 3; i += 1) {
        const portNum = Math.floor(Math.random() * 24) + 1;
        if (i === 0) {
          state.disconnectPort(portNum);
          affected.push({ port: portNum, failure: 'disconnected' });
        } else if (i === 1) {
          state.connectPort(portNum);
          state.injectErrors(portNum, { inErrors: 10, outErrors: 4, errorRatePerSec: 4 });
          affected.push({ port: portNum, failure: 'packet_errors' });
        } else {
          state.setPortPoe(portNum, { fault: true });
          affected.push({ port: portNum, failure: 'poe_fault' });
        }
      }
      res.json({ message: 'Random failures injected', affected, status: state.getStatusSnapshot() });
    },

    activateScenario: async (req, res, next) => {
      try {
        const result = await runScenario(req.params.id, { state, snmpController });
        res.json(result);
      } catch (err) {
        next(err);
      }
    },

    portUp: (req, res, next) => {
      try {
        const port = state.connectPort(req.params.id);
        res.json({ port: state.serializePort(port) });
      } catch (err) {
        next(err);
      }
    },

    portDown: (req, res, next) => {
      try {
        const parsed = downSchema.parse(req.body);
        const mode = parsed?.mode || 'disconnect';
        const port =
          mode === 'disable'
            ? state.disablePort(req.params.id)
            : state.disconnectPort(req.params.id);
        res.json({ port: state.serializePort(port) });
      } catch (err) {
        next(err);
      }
    },

    portTraffic: (req, res, next) => {
      try {
        const body = trafficSchema.parse(req.body);
        const port = state.setPortTraffic(req.params.id, body.profile, body.customRateBps);
        res.json({ port: state.serializePort(port) });
      } catch (err) {
        next(err);
      }
    },

    portReset: (req, res, next) => {
      try {
        const port = state.resetPortCounters(req.params.id);
        res.json({ port: state.serializePort(port) });
      } catch (err) {
        next(err);
      }
    },

    updatePort: (req, res, next) => {
      try {
        const body = updatePortSchema.parse(req.body);
        const id = req.params.id;
        let port = state.getPort(id);

        if (body.adminStatus === 'down') port = state.disablePort(id);
        else if (body.adminStatus === 'up') port = state.enablePort(id);

        if (body.linkConnected === true) port = state.connectPort(id);
        else if (body.linkConnected === false) port = state.disconnectPort(id);

        if (body.speedMbps !== undefined) port = state.setPortSpeed(id, body.speedMbps);
        if (body.duplex !== undefined) port = state.setPortDuplex(id, body.duplex);
        if (body.vlanId !== undefined) port = state.setPortVlan(id, body.vlanId);
        if (body.interfaceIp !== undefined || body.connectedIp !== undefined) {
          port = state.setPortIps(id, {
            interfaceIp: body.interfaceIp,
            connectedIp: body.connectedIp,
          });
        }
        if (body.trafficProfile !== undefined) {
          port = state.setPortTraffic(id, body.trafficProfile, body.customRateBps);
        }
        if (body.injectErrors) port = state.injectErrors(id, body.injectErrors);
        if (body.poe) port = state.setPortPoe(id, body.poe);
        if (body.neighbor) port = state.setPortNeighbor(id, body.neighbor);

        res.json({ port: state.serializePort(port) });
      } catch (err) {
        next(err);
      }
    },

    updatePoeBudget: (req, res, next) => {
      try {
        const budget = z.number().min(30).max(1500).parse(Number(req.body?.budgetWatts));
        state.poeTotalBudgetWatts = budget;
        state.onChange?.();
        res.json({ summary: state.getPoeSummary() });
      } catch (err) {
        next(err);
      }
    },
  };
}
