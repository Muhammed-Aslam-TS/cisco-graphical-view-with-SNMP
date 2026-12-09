const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'authPassword',
  'privPassword',
  'authKey',
  'privKey',
  'community',
  'authPasswordEnc',
  'privPasswordEnc',
  'communityEnc',
  'token',
  'jwt',
]);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  if (Array.isArray(meta)) return meta.map(sanitizeMeta);
  const clean = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key)) {
      clean[key] = '[REDACTED]';
    } else if (value && typeof value === 'object') {
      clean[key] = sanitizeMeta(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function log(level, message, meta) {
  const ts = new Date().toISOString();
  const payload = meta ? ` ${JSON.stringify(sanitizeMeta(meta))}` : '';
  const line = `[${ts}] [${level.toUpperCase()}] ${message}${payload}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (msg, meta) => log('info', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  error: (msg, meta) => log('error', msg, meta),
  debug: (msg, meta) => {
    if (process.env.NODE_ENV !== 'production') {
      log('debug', msg, meta);
    }
  },
};
