import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const intEnv = (val, fallback) => {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  apiPort: intEnv(process.env.SIMULATOR_API_PORT, 5100),
  frontendUrl: process.env.SIMULATOR_FRONTEND_URL || 'http://localhost:5174',
  apiKey: process.env.SIMULATOR_API_KEY || 'change_this_simulator_control_api_key',
  snmpHost: process.env.SNMP_HOST || '0.0.0.0',
  snmpPort: intEnv(process.env.SNMP_PORT, 1161),
  snmpV3: {
    enabled: process.env.SNMP_V3_ENABLED !== 'false',
    username: process.env.SNMP_V3_USERNAME || 'simulator',
    securityLevel: process.env.SNMP_V3_SECURITY_LEVEL || 'authPriv',
    authProtocol: process.env.SNMP_V3_AUTH_PROTOCOL || 'sha',
    authPassword: process.env.SNMP_V3_AUTH_PASSWORD || 'SimAuthPass123!',
    privProtocol: process.env.SNMP_V3_PRIV_PROTOCOL || 'aes',
    privPassword: process.env.SNMP_V3_PRIV_PASSWORD || 'SimPrivPass123!',
  },
  snmpV2c: {
    enabled: process.env.SNMP_V2C_ENABLED !== 'false',
    community: process.env.SNMP_V2C_COMMUNITY || 'sim_readonly',
  },
  switchHostname: process.env.SWITCH_HOSTNAME || 'Virtual-Catalyst-1300',
  switchLocation: process.env.SWITCH_LOCATION || 'Virtual Lab Rack A1',
  switchContact: process.env.SWITCH_CONTACT || 'netops@virtual-lab.local',
  poeTotalBudgetWatts: intEnv(process.env.POE_TOTAL_BUDGET_WATTS, 195),
  trafficTickMs: intEnv(process.env.TRAFFIC_TICK_MS, 1000),
};
