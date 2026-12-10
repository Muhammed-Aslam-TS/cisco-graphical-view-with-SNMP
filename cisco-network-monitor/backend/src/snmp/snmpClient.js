import snmp from 'net-snmp';
import { createSnmpSession } from './snmpV3.js';
import { OIDS } from './oids.js';

export function isVarbindValid(vb) {
  if (!vb) return false;
  if (snmp.isVarbindError(vb)) return false;
  if (
    vb.type === snmp.ObjectType.NoSuchObject ||
    vb.type === snmp.ObjectType.NoSuchInstance ||
    vb.type === snmp.ObjectType.EndOfMibView
  ) {
    return false;
  }
  return true;
}

export function decodeVarbindValue(vb) {
  if (!isVarbindValid(vb)) return null;
  const { type, value } = vb;

  if (type === snmp.ObjectType.Counter64) {
    if (Buffer.isBuffer(value)) {
      let result = 0n;
      for (const byte of value) {
        result = (result << 8n) + BigInt(byte);
      }
      return Number(result);
    }
    return Number(value);
  }

  if (type === snmp.ObjectType.OctetString) {
    if (Buffer.isBuffer(value)) {
      return value;
    }
    return Buffer.from(String(value));
  }

  if (type === snmp.ObjectType.IpAddress) {
    if (Buffer.isBuffer(value) && value.length === 4) {
      return `${value[0]}.${value[1]}.${value[2]}.${value[3]}`;
    }
    return String(value);
  }

  if (type === snmp.ObjectType.OID) {
    return String(value);
  }

  return value;
}

export function varbindToString(vb) {
  const val = decodeVarbindValue(vb);
  if (val === null || val === undefined) return null;
  if (Buffer.isBuffer(val)) {
    return val.toString('utf8').replace(/\0/g, '').trim();
  }
  return String(val).trim();
}

export function varbindToMac(vb) {
  const val = decodeVarbindValue(vb);
  if (!val) return null;
  if (Buffer.isBuffer(val)) {
    if (val.length === 6) {
      return Array.from(val)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(':');
    }
    const str = val.toString('utf8').trim();
    if (/^[0-9a-f]{2}([:-][0-9a-f]{2}){5}$/i.test(str)) {
      return str.replace(/-/g, ':').toLowerCase();
    }
    return null;
  }
  const str = String(val).trim();
  if (/^[0-9a-f]{2}([:-][0-9a-f]{2}){5}$/i.test(str)) {
    return str.replace(/-/g, ':').toLowerCase();
  }
  return null;
}

export function varbindToNumber(vb) {
  const val = decodeVarbindValue(vb);
  if (val === null || val === undefined) return null;
  if (Buffer.isBuffer(val)) return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

/**
 * Decode RFC 2674 / Q-BRIDGE-MIB PortList bitmask OCTET STRING.
 * Bit 0 (MSB of byte 0) corresponds to bridge port 1, bit 7 of byte 0 -> port 8, etc.
 */
export function decodePortListBitmask(buf) {
  if (!Buffer.isBuffer(buf)) return [];
  const ports = [];
  for (let byteIdx = 0; byteIdx < buf.length; byteIdx += 1) {
    const byte = buf[byteIdx];
    if (byte === 0) continue;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((byte & (0x80 >> bit)) !== 0) {
        ports.push(byteIdx * 8 + bit + 1);
      }
    }
  }
  return ports;
}

export function formatSnmpError(err, port = 161) {
  if (!err) return 'Unknown SNMP error';
  const msg = err.message || String(err);
  if (/timed out/i.test(msg)) {
    return `SNMP request timed out (verify switch IP, UDP ${port} reachability, and SNMP credentials)`;
  }
  if (/authorizationError|usmStatsWrongDigests|wrong digest/i.test(msg)) {
    return 'SNMPv3 authentication failed (verify username, auth protocol, and auth password)';
  }
  if (/usmStatsDecryptionErrors|decryption/i.test(msg)) {
    return 'SNMPv3 privacy decryption failed (verify privacy protocol and privacy password)';
  }
  if (/usmStatsUnknownUserNames|unknown user/i.test(msg)) {
    return 'SNMPv3 unknown username on target device';
  }
  return msg;
}

export class SnmpClient {
  constructor(targetIp, config, { encrypted = true, maxConcurrent = 3 } = {}) {
    this.targetIp = targetIp;
    this.config = config;
    this.encrypted = encrypted;
    this.maxConcurrent = maxConcurrent;
    this._active = 0;
    this._queue = [];
    this._session = null;
    this._idleTimer = null;
  }

  _acquireSlot() {
    if (this._active < this.maxConcurrent) {
      this._active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this._queue.push(() => {
        this._active += 1;
        resolve();
      });
    });
  }

  _releaseSlot() {
    this._active = Math.max(0, this._active - 1);
    const next = this._queue.shift();
    if (next) next();
  }

  _getOrCreateSession() {
    if (this._idleTimer) {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    }
    if (!this._session) {
      this._session = createSnmpSession(this.targetIp, this.config, { encrypted: this.encrypted });
      this._session.on('error', () => {
        this.close();
      });
      this._session.on('close', () => {
        this._session = null;
      });
    }
    return this._session;
  }

  _scheduleIdleClose() {
    if (this._idleTimer) clearTimeout(this._idleTimer);
    if (this._active === 0) {
      this._idleTimer = setTimeout(() => this.close(), 1500);
      if (this._idleTimer.unref) this._idleTimer.unref();
    }
  }

  close() {
    if (this._idleTimer) {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    }
    if (this._session) {
      const s = this._session;
      this._session = null;
      try {
        s.close();
      } catch {
        // ignore close errors
      }
    }
  }

  async withSession(fn) {
    await this._acquireSlot();
    try {
      const session = this._getOrCreateSession();
      const result = await fn(session);
      return result;
    } catch (err) {
      // Reset session on error so next call performs fresh discovery if needed
      this.close();
      throw new Error(formatSnmpError(err, this.config?.port || 161));
    } finally {
      this._releaseSlot();
      this._scheduleIdleClose();
    }
  }

  get(oids) {
    const oidList = Array.isArray(oids) ? oids : [oids];
    return this.withSession(
      (session) =>
        new Promise((resolve, reject) => {
          session.get(oidList, (err, varbinds) => {
            if (err) return reject(err);
            return resolve(varbinds || []);
          });
        })
    );
  }

  getNext(oid) {
    return this.withSession(
      (session) =>
        new Promise((resolve, reject) => {
          session.getNext([oid], (err, varbinds) => {
            if (err) return reject(err);
            return resolve(varbinds || []);
          });
        })
    );
  }

  subtree(baseOid, maxRepetitions = 25) {
    return this.withSession(
      (session) =>
        new Promise((resolve, reject) => {
          const results = [];
          const seenOids = new Set();
          session.walk(
            baseOid,
            maxRepetitions,
            (varbinds) => {
              let stop = false;
              for (const vb of varbinds) {
                const inSubtree = vb.oid === baseOid || vb.oid.startsWith(`${baseOid}.`);
                if (!inSubtree || !isVarbindValid(vb) || seenOids.has(vb.oid)) {
                  stop = true;
                  break;
                }
                seenOids.add(vb.oid);
                results.push(vb);
              }
              return stop;
            },
            (err) => {
              if (err) return reject(err);
              return resolve(results);
            }
          );
        })
    );
  }

  /**
   * Walk an OID subtree safely; returns { supported: boolean, varbinds: [] }
   * instead of throwing when a MIB is unsupported on the firmware.
   */
  async safeSubtree(baseOid, maxRepetitions = 25) {
    try {
      const varbinds = await this.subtree(baseOid, maxRepetitions);
      return { supported: varbinds.length > 0, varbinds };
    } catch (err) {
      if (/noSuchObject|noSuchInstance|noSuchName|endOfMibView/i.test(err.message)) {
        return { supported: false, varbinds: [], reason: err.message };
      }
      throw err;
    }
  }

  async checkSubtreeSupported(baseOid) {
    try {
      const vbs = await this.getNext(baseOid);
      if (!vbs.length || !isVarbindValid(vbs[0])) return false;
      return vbs[0].oid.startsWith(`${baseOid}.`) || vbs[0].oid === baseOid;
    } catch {
      return false;
    }
  }

  async discoverCapabilities() {
    const checks = [
      ['hasIfXTable', OIDS.ifName],
      ['hasBridgeMib', OIDS.dot1dBasePortIfIndex],
      ['hasQBridgeMib', OIDS.dot1qVlanStaticName],
      ['hasLldpMib', OIDS.lldpRemSysName],
      ['hasPoeMib', OIDS.pethMainPsePower],
      ['hasEntityMib', OIDS.entPhysicalDescr],
      ['hasIpNetToMedia', OIDS.ipNetToMediaNetAddress],
      ['hasCiscoEnvMon', OIDS.ciscoEnvMonTemperatureStatusValue],
    ];

    const capabilities = {
      discoveredAt: new Date(),
      unsupportedOids: [],
    };

    for (const [key, oid] of checks) {
      const supported = await this.checkSubtreeSupported(oid);
      capabilities[key] = supported;
      if (!supported) {
        capabilities.unsupportedOids.push(oid);
      }
    }

    return capabilities;
  }
}
