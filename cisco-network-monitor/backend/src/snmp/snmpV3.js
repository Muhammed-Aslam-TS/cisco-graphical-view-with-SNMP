import snmp from 'net-snmp';
import { decryptSecret } from '../utils/crypto.js';

const AUTH_PROTOCOL_MAP = {
  none: snmp.AuthProtocols.none,
  md5: snmp.AuthProtocols.md5,
  sha: snmp.AuthProtocols.sha,
  sha256: snmp.AuthProtocols.sha256,
  sha512: snmp.AuthProtocols.sha512,
};

const PRIV_PROTOCOL_MAP = {
  none: snmp.PrivProtocols.none,
  des: snmp.PrivProtocols.des,
  aes: snmp.PrivProtocols.aes,
  aes256b: snmp.PrivProtocols.aes256b,
  aes256r: snmp.PrivProtocols.aes256r,
};

const SECURITY_LEVEL_MAP = {
  noAuthNoPriv: snmp.SecurityLevel.noAuthNoPriv,
  authNoPriv: snmp.SecurityLevel.authNoPriv,
  authPriv: snmp.SecurityLevel.authPriv,
};

/**
 * Build a net-snmp v3 user object from decrypted or plaintext credentials.
 * Credentials stay strictly inside backend memory and are never returned to callers.
 */
export function buildV3User(config, { encrypted = true } = {}) {
  const v3 = config.v3 || {};
  const securityLevel = SECURITY_LEVEL_MAP[v3.securityLevel || 'authPriv'] ?? snmp.SecurityLevel.authPriv;
  const authProtocol = AUTH_PROTOCOL_MAP[v3.authProtocol || 'sha'] ?? snmp.AuthProtocols.sha;
  const privProtocol = PRIV_PROTOCOL_MAP[v3.privProtocol || 'aes'] ?? snmp.PrivProtocols.aes;

  const user = {
    name: v3.username,
    level: securityLevel,
  };

  if (securityLevel !== snmp.SecurityLevel.noAuthNoPriv) {
    user.authProtocol = authProtocol;
    user.authKey = encrypted ? decryptSecret(v3.authPasswordEnc) : v3.authPassword;
  }

  if (securityLevel === snmp.SecurityLevel.authPriv) {
    user.privProtocol = privProtocol;
    user.privKey = encrypted ? decryptSecret(v3.privPasswordEnc) : v3.privPassword;
  }

  return user;
}

export function createSnmpSession(targetIp, config, { encrypted = true } = {}) {
  const options = {
    port: config.port || 161,
    retries: config.retries ?? 1,
    timeout: config.timeoutMs || 4000,
    transport: 'udp4',
    idBitsSize: 32,
  };

  if (config.version === 'v2c') {
    const community = encrypted
      ? decryptSecret(config.v2c?.communityEnc || '')
      : config.v2c?.community || '';
    if (!community) {
      throw new Error('SNMPv2c community string is required');
    }
    return snmp.createSession(targetIp, community, {
      ...options,
      version: snmp.Version2c,
    });
  }

  const user = buildV3User(config, { encrypted });
  if (!user.name) {
    throw new Error('SNMPv3 username is required');
  }
  return snmp.createV3Session(targetIp, user, {
    ...options,
    version: snmp.Version3,
    context: config.v3?.contextName || '',
  });
}
