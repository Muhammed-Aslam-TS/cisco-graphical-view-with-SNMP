import { SNMPConfiguration } from '../models/SNMPConfiguration.js';
import { Switch } from '../models/Switch.js';
import { encryptSecret } from '../utils/crypto.js';
import { recordAudit } from '../services/auditService.js';

export async function listSnmpConfigs(_req, res, next) {
  try {
    const configs = await SNMPConfiguration.find().sort({ createdAt: -1 });
    return res.json({ configs: configs.map((c) => c.toJSON()) });
  } catch (err) {
    return next(err);
  }
}

export async function createSnmpConfig(req, res, next) {
  try {
    const data = req.body;
    const doc = {
      name: data.name,
      version: data.version,
      port: data.port ?? 161,
      timeoutMs: data.timeoutMs ?? 4000,
      retries: data.retries ?? 1,
    };

    if (data.version === 'v3') {
      doc.v3 = {
        username: data.v3.username,
        securityLevel: data.v3.securityLevel || 'authPriv',
        authProtocol: data.v3.authProtocol || 'sha',
        authPasswordEnc: data.v3.authPassword ? encryptSecret(data.v3.authPassword) : '',
        privProtocol: data.v3.privProtocol || 'aes',
        privPasswordEnc: data.v3.privPassword ? encryptSecret(data.v3.privPassword) : '',
        contextName: data.v3.contextName || '',
      };
    } else {
      doc.v2c = {
        communityEnc: encryptSecret(data.v2c.community),
      };
    }

    const config = await SNMPConfiguration.create(doc);

    await recordAudit({
      user: req.user,
      action: 'CREATE_SNMP_CONFIG',
      resource: 'SNMPConfiguration',
      resourceId: config._id.toString(),
      details: { name: config.name, version: config.version },
      ipAddress: req.ip,
    });

    return res.status(201).json({ config: config.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function updateSnmpConfig(req, res, next) {
  try {
    const config = await SNMPConfiguration.findById(req.params.id);
    if (!config) return res.status(404).json({ error: 'SNMP configuration not found' });

    const data = req.body;
    if (data.name !== undefined) config.name = data.name;
    if (data.port !== undefined) config.port = data.port;
    if (data.timeoutMs !== undefined) config.timeoutMs = data.timeoutMs;
    if (data.retries !== undefined) config.retries = data.retries;
    if (data.version !== undefined) config.version = data.version;

    if (data.v3) {
      config.v3 = config.v3 || {};
      if (data.v3.username !== undefined) config.v3.username = data.v3.username;
      if (data.v3.securityLevel !== undefined) config.v3.securityLevel = data.v3.securityLevel;
      if (data.v3.authProtocol !== undefined) config.v3.authProtocol = data.v3.authProtocol;
      if (data.v3.privProtocol !== undefined) config.v3.privProtocol = data.v3.privProtocol;
      if (data.v3.contextName !== undefined) config.v3.contextName = data.v3.contextName;
      if (data.v3.authPassword) config.v3.authPasswordEnc = encryptSecret(data.v3.authPassword);
      if (data.v3.privPassword) config.v3.privPasswordEnc = encryptSecret(data.v3.privPassword);
    }

    if (data.v2c?.community) {
      config.v2c = { communityEnc: encryptSecret(data.v2c.community) };
    }

    await config.save();

    await recordAudit({
      user: req.user,
      action: 'UPDATE_SNMP_CONFIG',
      resource: 'SNMPConfiguration',
      resourceId: config._id.toString(),
      details: { name: config.name, version: config.version },
      ipAddress: req.ip,
    });

    return res.json({ config: config.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function deleteSnmpConfig(req, res, next) {
  try {
    const inUse = await Switch.exists({ snmpConfigId: req.params.id });
    if (inUse) {
      return res.status(409).json({
        error: 'Cannot delete SNMP configuration while it is assigned to one or more switches',
      });
    }
    const deleted = await SNMPConfiguration.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'SNMP configuration not found' });

    await recordAudit({
      user: req.user,
      action: 'DELETE_SNMP_CONFIG',
      resource: 'SNMPConfiguration',
      resourceId: req.params.id,
      ipAddress: req.ip,
    });

    return res.json({ message: 'SNMP configuration deleted' });
  } catch (err) {
    return next(err);
  }
}
