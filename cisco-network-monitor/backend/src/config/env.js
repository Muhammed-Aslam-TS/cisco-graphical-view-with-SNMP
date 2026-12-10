import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseIntEnv = (val, fallback) => {
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const frontendUrls = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const allowedOrigins = new Set([
  ...frontendUrls,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

const lanDevRegex =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i;

export function isOriginAllowed(origin) {
  if (!origin || allowedOrigins.has(origin)) return true;
  if ((process.env.NODE_ENV || 'development') !== 'production' && lanDevRegex.test(origin)) {
    return true;
  }
  return false;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseIntEnv(process.env.PORT, 5000),
  frontendUrl: frontendUrls[0] || 'http://localhost:5173',
  allowedOrigins: Array.from(allowedOrigins),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cisco_network_monitor',
  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  snmpCredentialKey: process.env.SNMP_CREDENTIAL_KEY || 'dev-insecure-snmp-credential-key-change-me',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@netmonitor.local',
  adminPassword: process.env.ADMIN_PASSWORD || 'ChangeMe123!',
  snmpTimeoutMs: parseIntEnv(process.env.SNMP_TIMEOUT_MS, 4000),
  snmpRetries: Number.parseInt(process.env.SNMP_RETRIES ?? '1', 10) || 1,
  snmpTrapEnabled: process.env.SNMP_TRAP_ENABLED === 'true',
  snmpTrapPort: parseIntEnv(process.env.SNMP_TRAP_PORT, 162),
  pollIntervals: {
    portStatusMs: parseIntEnv(process.env.POLL_PORT_STATUS_MS, 5000),
    trafficMs: parseIntEnv(process.env.POLL_TRAFFIC_MS, 5000),
    healthMs: parseIntEnv(process.env.POLL_HEALTH_MS, 30000),
    poeMs: parseIntEnv(process.env.POLL_POE_MS, 30000),
    macMs: parseIntEnv(process.env.POLL_MAC_MS, 30000),
    vlanMs: parseIntEnv(process.env.POLL_VLAN_MS, 60000),
    lldpMs: parseIntEnv(process.env.POLL_LLDP_MS, 60000),
  },
  retention: {
    trafficDays: parseIntEnv(process.env.TRAFFIC_HISTORY_RETENTION_DAYS, 30),
    alertDays: parseIntEnv(process.env.ALERT_RETENTION_DAYS, 90),
    auditDays: parseIntEnv(process.env.AUDIT_LOG_RETENTION_DAYS, 90),
    trafficPersistMinIntervalMs: parseIntEnv(process.env.TRAFFIC_PERSIST_MIN_INTERVAL_MS, 60000),
  },
};
