import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { VirtualSwitchState } from './engine/switchState.js';
import { TrafficEngine } from './engine/trafficEngine.js';
import { SimulatorSnmpAgent } from './snmp/snmpAgent.js';
import { createSimulatorController } from './controllers/simulatorController.js';
import { createSimulatorRoutes } from './routes/simulatorRoutes.js';

export function createSimulatorRuntime() {
  const state = new VirtualSwitchState();
  const snmpAgent = new SimulatorSnmpAgent(state);
  const trafficEngine = new TrafficEngine(state, () => snmpAgent.syncCounters());

  state.onChange = () => snmpAgent.syncAll();

  const app = express();
  app.use(helmet());
  const allowedOrigins = Array.from(
    new Set([
      ...String(env.frontendUrl || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      'http://localhost:5174',
      'http://127.0.0.1:5174',
    ])
  );
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'virtual-cisco-c1300-simulator',
      agentRunning: state.agentRunning,
      snmpPort: state.snmpPort,
    });
  });

  const ctrl = createSimulatorController({ state, snmpAgent, trafficEngine });
  app.use('/api/simulator', createSimulatorRoutes(ctrl));

  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.issues });
    }
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || 'Simulator error' });
  });

  return { app, state, snmpAgent, trafficEngine };
}

async function main() {
  const { app, snmpAgent, trafficEngine } = createSimulatorRuntime();
  await snmpAgent.start();
  trafficEngine.start();

  const server = http.createServer(app);
  server.listen(env.apiPort, () => {
    logger.info(`Simulator Control API listening on http://localhost:${env.apiPort}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down simulator...`);
    trafficEngine.stop();
    await snmpAgent.stop();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (process.env.NODE_ENV !== 'test') {
  main().catch((err) => {
    logger.error('Fatal simulator startup error', { error: err.message });
    process.exit(1);
  });
}
