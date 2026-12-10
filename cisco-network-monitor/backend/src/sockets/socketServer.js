import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, isOriginAllowed } from '../config/env.js';
import { logger } from '../utils/logger.js';

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) =>
        isOriginAllowed(origin) ? cb(null, true) : cb(new Error('Origin not allowed by CORS')),
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) {
      return next(new Error('Authentication required'));
    }
    try {
      const payload = jwt.verify(token, env.jwtSecret);
      socket.user = { id: payload.sub, username: payload.username, role: payload.role };
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    logger.debug('WebSocket client connected', { user: socket.user?.username, id: socket.id });

    socket.on('subscribe:switch', (switchId) => {
      if (switchId) socket.join(`switch:${switchId}`);
    });

    socket.on('unsubscribe:switch', (switchId) => {
      if (switchId) socket.leave(`switch:${switchId}`);
    });

    socket.on('disconnect', () => {
      logger.debug('WebSocket client disconnected', { id: socket.id });
    });
  });

  return io;
}
