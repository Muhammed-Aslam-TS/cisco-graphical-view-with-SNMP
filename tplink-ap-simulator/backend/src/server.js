import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { VirtualAccessPointState } from './engine/apState.js';
import { SwitchSimulatorBridge } from './engine/switchSync.js';
import { ApSnmpAgent } from './snmp/snmpAgent.js';
import { createApRouter, verifyBasicCredentials } from './routes/apRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createApp() {
  const app = express();
  const state = new VirtualAccessPointState();
  const snmpAgent = new ApSnmpAgent(state);
  const switchBridge = new SwitchSimulatorBridge(state);
  await snmpAgent.start();

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '512kb' }));

  // Allow embedding inside cisco-network-monitor Device Portal Inline View
  app.use((_req, res, next) => {
    res.removeHeader('X-Frame-Options');
    next();
  });

  // If HTTP Basic Authorization header is supplied on portal root/health, validate it cleanly
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    const auth = req.headers.authorization;
    if (auth && !verifyBasicCredentials(auth)) {
      res.setHeader('WWW-Authenticate', 'Basic realm="TP-Link Omada Virtual AP"');
      return res.status(401).send('Unauthorized: Invalid TP-Link AP Portal credentials');
    }
    return next();
  });

  app.use('/api/ap', createApRouter(state, snmpAgent, switchBridge));

  // Optional strict Basic Auth endpoint for testing 401 -> 200 portal challenge
  app.get('/basic-portal', (req, res) => {
    if (!verifyBasicCredentials(req.headers.authorization)) {
      res.setHeader('WWW-Authenticate', 'Basic realm="TP-Link Omada Virtual AP"');
      return res.status(401).send('Authentication required');
    }
    return res
      .type('html')
      .send(`<!doctype html><html><head><title>${state.name} • ${state.model}</title></head><body><h1>Authenticated to ${state.name}</h1></body></html>`);
  });

  const distDir = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.type('html').send(
        `<!doctype html><html><head><title>TP-Link ${state.model}</title></head><body style="font-family:sans-serif;background:#09111f;color:#e2e8f0;padding:2rem;"><h2>TP-Link Omada Virtual AP Simulator (${state.name})</h2><p>API running on port ${env.port}. Build frontend or run Vite dev server on ${env.frontendUrl}.</p></body></html>`
      );
    });
  }

  return { app, state, snmpAgent, switchBridge };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const { app, state, snmpAgent, switchBridge } = await createApp();
  switchBridge.start();
  const ticker = setInterval(() => {
    state.tick();
    snmpAgent.sync();
  }, 1000);

  const server = app.listen(env.port, env.host, () => {
    console.log(
      `[TP-LINK AP SIM] ${state.name} (${state.model}) Web Portal listening on http://${env.host}:${env.port}`
    );
    if (switchBridge.enabled) {
      console.log(
        `[TP-LINK AP SIM] Switch Uplink Bridge targeting ${switchBridge.switchUrl} port gi${switchBridge.switchPort}`
      );
    }
    if (env.snmp.enabled) {
      console.log(
        `[TP-LINK AP SIM] SNMPv2c/v3 Agent listening on UDP ${env.snmp.host}:${env.snmp.port}`
      );
    }
  });

  const shutdown = () => {
    clearInterval(ticker);
    switchBridge.stop();
    snmpAgent.stop();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
