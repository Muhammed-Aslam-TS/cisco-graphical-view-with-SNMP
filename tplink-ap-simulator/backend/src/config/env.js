import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseIntEnv = (val, fallback) => {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function detectLanIp() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

const rawApIp = (process.env.AP_IP || 'auto').trim();
const isAutoApIp = !rawApIp || rawApIp === 'auto';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseIntEnv(process.env.PORT, 5200),
  host: process.env.HOST || '0.0.0.0',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5175',
  ap: {
    name: process.env.AP_NAME || 'AP-FLOOR1-01',
    model: process.env.AP_MODEL || 'EAP660 HD (Virtual Simulator)',
    mac: process.env.AP_MAC || 'e8:e8:29:11:22:05',
    autoIp: isAutoApIp,
    ip: isAutoApIp ? detectLanIp() : rawApIp,
    firmware: process.env.AP_FIRMWARE || '1.2.4 Build 20260401 Rel.51200',
  },
  auth: {
    username: process.env.AP_ADMIN_USERNAME || 'admin',
    password: process.env.AP_ADMIN_PASSWORD || 'admin',
    jwtSecret: process.env.PORTAL_JWT_SECRET || 'virtual_tplink_ap_portal_secret_change_in_prod',
  },
  switchBridge: {
    enabled: process.env.SWITCH_SYNC_ENABLED !== 'false',
    url: (process.env.SWITCH_SIM_URL || 'http://127.0.0.1:5100').replace(/\/$/, ''),
    portNumber: parseIntEnv(process.env.SWITCH_SIM_PORT, 5),
    apiKey: process.env.SWITCH_SIM_API_KEY || 'change_this_simulator_control_api_key',
  },
  snmp: {
    enabled: process.env.SNMP_ENABLED !== 'false',
    host: process.env.SNMP_HOST || '0.0.0.0',
    port: parseIntEnv(process.env.SNMP_PORT, 12161),
    v2cCommunity: process.env.SNMP_V2C_COMMUNITY || 'public',
    v3User: process.env.SNMP_V3_USER || 'tplinksim',
    v3AuthPass: process.env.SNMP_V3_AUTH_PASS || 'ApAuthPass123!',
    v3PrivPass: process.env.SNMP_V3_PRIV_PASS || 'ApPrivPass123!',
  },
};
