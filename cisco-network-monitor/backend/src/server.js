import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env, isOriginAllowed } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createSocketServer } from './sockets/socketServer.js';
import { pollingManager } from './services/pollingManager.js';
import { ensureDefaultAdmin } from './controllers/authController.js';
import { startTrapReceiver, stopTrapReceiver } from './snmp/trapReceiver.js';
import authRoutes from './routes/authRoutes.js';
import switchRoutes from './routes/switchRoutes.js';
import snmpConfigRoutes from './routes/snmpConfigRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { logger } from './utils/logger.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) =>
        isOriginAllowed(origin) ? cb(null, true) : cb(new Error('Origin not allowed by CORS')),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/', apiLimiter);
  app.use('/api/auth/login', authLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cisco-network-monitor-backend',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/switches', switchRoutes);
  app.use('/api/snmp-configs', snmpConfigRoutes);
  app.use('/api/network', dashboardRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function startServer() {
  await connectDatabase();
  await ensureDefaultAdmin();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer);

  pollingManager.init(io);
  await pollingManager.startAll();
  startTrapReceiver(io);

  httpServer.listen(env.port, () => {
    logger.info(`Backend server listening on http://${env.port}:${env.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    pollingManager.stopAll();
    stopTrapReceiver();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    logger.error('Fatal server startup error', { error: err.message });
    process.exit(1);
  });
}
