import snmp from 'net-snmp';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { SimulatorMibRegistry } from './mibRegistry.js';

const AUTH_MAP = {
  none: snmp.AuthProtocols.none,
  md5: snmp.AuthProtocols.md5,
  sha: snmp.AuthProtocols.sha,
  sha256: snmp.AuthProtocols.sha256,
  sha512: snmp.AuthProtocols.sha512,
};

const PRIV_MAP = {
  none: snmp.PrivProtocols.none,
  des: snmp.PrivProtocols.des,
  aes: snmp.PrivProtocols.aes,
  aes256b: snmp.PrivProtocols.aes256b,
  aes256r: snmp.PrivProtocols.aes256r,
};

const LEVEL_MAP = {
  noAuthNoPriv: snmp.SecurityLevel.noAuthNoPriv,
  authNoPriv: snmp.SecurityLevel.authNoPriv,
  authPriv: snmp.SecurityLevel.authPriv,
};

export class SimulatorSnmpAgent {
  constructor(state) {
    this.state = state;
    this.agent = null;
    this.registry = null;
  }

  start() {
    if (this.agent) return Promise.resolve();

    return new Promise((resolve, reject) => {
      try {
        const agent = snmp.createAgent(
          {
            port: this.state.snmpPort,
            address: this.state.snmpHost,
            disableAuthorization: false,
            accessControlModelType: snmp.AccessControlModelType.None,
            transport: 'udp4',
          },
          (error) => {
            if (error && error.name !== 'ProcessingError') {
              if (error.code === 'EADDRNOTAVAIL' || error.code === 'EACCES' || error.code === 'EADDRINUSE') {
                this.state.agentRunning = false;
                this.agent = null;
                logger.error('SNMP UDP bind failed — check SNMP_HOST and SNMP_PORT in .env', {
                  host: this.state.snmpHost,
                  port: this.state.snmpPort,
                  error: error.message,
                });
                return;
              }
              logger.warn('SNMP agent runtime notice', { error: error.message });
            }
          }
        );

        const authorizer = agent.getAuthorizer();
        if (env.snmpV2c.enabled && env.snmpV2c.community) {
          authorizer.addCommunity(env.snmpV2c.community);
        }
        if (env.snmpV3.enabled && env.snmpV3.username) {
          authorizer.addUser({
            name: env.snmpV3.username,
            level: LEVEL_MAP[env.snmpV3.securityLevel] ?? snmp.SecurityLevel.authPriv,
            authProtocol: AUTH_MAP[env.snmpV3.authProtocol] ?? snmp.AuthProtocols.sha,
            authKey: env.snmpV3.authPassword,
            privProtocol: PRIV_MAP[env.snmpV3.privProtocol] ?? snmp.PrivProtocols.aes,
            privKey: env.snmpV3.privPassword,
          });
        }

        const registry = new SimulatorMibRegistry(agent.getMib(), this.state);
        registry.registerAll();

        this.agent = agent;
        this.registry = registry;
        this.state.agentRunning = true;

        logger.info('Virtual Cisco C1300 SNMP agent started', {
          host: this.state.snmpHost,
          port: this.state.snmpPort,
          v3User: env.snmpV3.enabled ? env.snmpV3.username : 'disabled',
          v2cEnabled: env.snmpV2c.enabled,
        });
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  syncCounters() {
    if (this.agent && this.registry) {
      this.registry.syncCountersAndScalars();
    }
  }

  syncAll() {
    if (this.agent && this.registry) {
      this.registry.syncDynamic();
    }
  }

  stop() {
    if (!this.agent) {
      this.state.agentRunning = false;
      return Promise.resolve();
    }
    const ag = this.agent;
    this.agent = null;
    this.registry = null;
    this.state.agentRunning = false;
    return new Promise((resolve) => {
      try {
        ag.close();
      } catch {
        // ignore close errors
      }
      logger.info('Virtual SNMP agent stopped');
      resolve();
    });
  }

  async restart() {
    await this.stop();
    await this.start();
  }
}
