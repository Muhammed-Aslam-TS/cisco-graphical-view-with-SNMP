import crypto from 'crypto';
import { env } from '../config/env.js';

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function requireApiKey(req, res, next) {
  const headerKey =
    req.headers['x-simulator-key'] ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '');

  if (!headerKey || !safeCompare(headerKey, env.apiKey)) {
    return res.status(401).json({
      error: 'Unauthorized: valid x-simulator-key or Bearer API key required',
    });
  }
  return next();
}
