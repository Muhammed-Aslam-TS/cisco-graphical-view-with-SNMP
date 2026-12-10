import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';

function signToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ sub: username, role: 'admin', exp: Date.now() + 12 * 3600 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', env.auth.jwtSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyBearer(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', env.auth.jwtSecret)
    .update(payload)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function verifyBasicCredentials(authHeader) {
  if (!authHeader || !authHeader.startsWith('Basic ')) return false;
  try {
    const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    if (sep === -1) return false;
    const u = decoded.slice(0, sep);
    const p = decoded.slice(sep + 1);
    return u === env.auth.username && p === env.auth.password;
  } catch {
    return false;
  }
}

function requireApAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const user = verifyBearer(authHeader.slice(7));
    if (user) {
      req.apUser = user.sub;
      return next();
    }
  }
  if (verifyBasicCredentials(authHeader)) {
    req.apUser = env.auth.username;
    return next();
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="TP-Link Omada Virtual AP"');
  return res.status(401).json({ error: 'Authentication required for TP-Link AP Portal' });
}

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const radioPatchSchema = z.object({
  enabled: z.boolean().optional(),
  channel: z.number().int().min(1).max(165).optional(),
  width: z.enum(['20 MHz', '40 MHz', '80 MHz', '160 MHz']).optional(),
  txPowerDbm: z.number().int().min(6).max(30).optional(),
});

const ssidSchema = z.object({
  name: z.string().min(1).max(32),
  band: z.enum(['2.4GHz', '5GHz', '2.4GHz + 5GHz']).default('2.4GHz + 5GHz'),
  security: z.string().min(1).max(40).default('WPA2-PSK'),
  vlanId: z.number().int().min(1).max(4094).default(1),
  enabled: z.boolean().default(true),
  hidden: z.boolean().default(false),
  rateLimitMbps: z.number().int().min(0).max(2500).default(0),
});

const clientCreateSchema = z.object({
  hostname: z.string().min(1).max(50),
  macAddress: z.string().min(11).max(24).optional(),
  ipAddress: z.string().min(7).max(45).optional(),
  ssid: z.string().min(1).max(32).optional(),
  radioKey: z.enum(['2.4g', '5g']).default('5g'),
});

export function createApRouter(state, snmpAgent, switchBridge = null) {
  const router = Router();

  const syncAll = () => {
    snmpAgent?.sync();
    switchBridge?.syncNow();
  };

  // Public hardware discovery / login banner metadata
  router.get('/info', (_req, res) => {
    res.json({
      isSimulated: true,
      vendor: state.vendor,
      name: state.name,
      model: state.model,
      macAddress: state.macAddress,
      ipAddress: state.ipAddress,
      firmware: state.firmware,
      snmpPort: env.snmp.enabled ? env.snmp.port : null,
    });
  });

  router.post('/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Username and password required' });
    }
    const { username, password } = parsed.data;
    if (username !== env.auth.username || password !== env.auth.password) {
      state.addLog('WARN', `Failed portal login attempt for user "${username}"`);
      return res.status(401).json({ error: 'Invalid AP administrator username or password' });
    }
    state.addLog('INFO', `Administrator "${username}" signed in to AP portal`);
    return res.json({
      token: signToken(username),
      user: { username, role: 'admin' },
    });
  });

  // Protected endpoints (Bearer token OR HTTP Basic Auth)
  router.use(requireApAuth);

  router.get('/status', (_req, res) => {
    res.json({
      ...state.getSnapshot(),
      switchLink: switchBridge?.getStatus() || null,
    });
  });

  router.put('/uplink', async (req, res) => {
    const uplinkSchema = z.object({
      enabled: z.boolean().optional(),
      connected: z.boolean().optional(),
      switchUrl: z.string().url().optional(),
      switchPort: z.number().int().min(1).max(28).optional(),
    });
    const parsed = uplinkSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid uplink config' });
    }
    const status = switchBridge ? await switchBridge.configure(parsed.data) : null;
    state.addLog(
      'INFO',
      `Switch uplink updated (port gi${status?.switchPort || 5}, connected: ${state.switchUplink.connected})`
    );
    return res.json({
      uplink: state.getSnapshot().uplink,
      switchLink: status,
    });
  });

  router.patch('/radios/:band', (req, res) => {
    const band = req.params.band;
    if (!state.radios[band]) {
      return res.status(404).json({ error: 'Radio band not found (use 2.4g or 5g)' });
    }
    const parsed = radioPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid radio settings' });
    }
    Object.assign(state.radios[band], parsed.data);
    syncAll();
    state.addLog('INFO', `Updated ${state.radios[band].band} radio configuration`);
    return res.json({ radio: state.getSnapshot().radios[band] });
  });

  router.post('/ssids', (req, res) => {
    const parsed = ssidSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid SSID config' });
    }
    const entry = { id: `ssid-${Date.now()}`, ...parsed.data };
    state.ssids.push(entry);
    syncAll();
    state.addLog('INFO', `Created wireless SSID "${entry.name}" (VLAN ${entry.vlanId})`);
    return res.status(201).json({ ssid: entry });
  });

  router.patch('/ssids/:id', (req, res) => {
    const item = state.ssids.find((s) => s.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'SSID not found' });
    const parsed = ssidSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid SSID update' });
    }
    Object.assign(item, parsed.data);
    syncAll();
    state.addLog('INFO', `Updated SSID "${item.name}" (${item.enabled ? 'enabled' : 'disabled'})`);
    return res.json({ ssid: item });
  });

  router.delete('/ssids/:id', (req, res) => {
    const idx = state.ssids.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'SSID not found' });
    const [removed] = state.ssids.splice(idx, 1);
    syncAll();
    state.addLog('WARN', `Deleted SSID "${removed.name}"`);
    return res.json({ deleted: true });
  });

  router.post('/clients', (req, res) => {
    const parsed = clientCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid client payload' });
    }
    const randHex = () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
    const c = {
      id: `sta-${Date.now()}`,
      hostname: parsed.data.hostname,
      macAddress: parsed.data.macAddress || `98:fa:9b:${randHex()}:${randHex()}:${randHex()}`,
      ipAddress: parsed.data.ipAddress || `192.168.10.${100 + Math.floor(Math.random() * 140)}`,
      ssid: parsed.data.ssid || state.ssids[0]?.name || 'Corporate-WiFi',
      radioKey: parsed.data.radioKey,
      band: parsed.data.radioKey === '5g' ? '5GHz' : '2.4GHz',
      rssiDbm: -48 - Math.floor(Math.random() * 24),
      txRateMbps: parsed.data.radioKey === '5g' ? 1201 : 144,
      rxRateMbps: parsed.data.radioKey === '5g' ? 960 : 130,
      txBytes: 120_000,
      rxBytes: 64_000,
      uptimeSec: 1,
    };
    state.clients.push(c);
    syncAll();
    state.addLog('INFO', `Client "${c.hostname}" (${c.macAddress}) associated on ${c.ssid}`);
    return res.status(201).json({ client: c });
  });

  router.delete('/clients/:id', (req, res) => {
    const idx = state.clients.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Client not found' });
    const [removed] = state.clients.splice(idx, 1);
    syncAll();
    state.addLog('WARN', `Disconnected wireless client "${removed.hostname}" (${removed.macAddress})`);
    return res.json({ disconnected: true });
  });

  router.post('/scenarios/:name', (req, res) => {
    const { name } = req.params;
    if (name === 'high-load') {
      while (state.clients.length < 10) {
        const n = state.clients.length + 1;
        state.clients.push({
          id: `sta-load-${Date.now()}-${n}`,
          hostname: `Floor1-Laptop-${n}`,
          macAddress: `dc:a6:32:10:00:${n.toString(16).padStart(2, '0')}`,
          ipAddress: `192.168.10.${110 + n}`,
          ssid: state.ssids[0]?.name || 'Corporate-WiFi',
          radioKey: n % 2 === 0 ? '5g' : '2.4g',
          band: n % 2 === 0 ? '5GHz' : '2.4GHz',
          rssiDbm: -55,
          txRateMbps: n % 2 === 0 ? 1201 : 144,
          rxRateMbps: n % 2 === 0 ? 1080 : 120,
          txBytes: 4_500_000,
          rxBytes: 1_800_000,
          uptimeSec: 120,
        });
      }
      state.addLog('WARN', 'Activated High-Density Wi-Fi Client simulation scenario');
    } else if (name === 'radio-off') {
      state.radios['2.4g'].enabled = false;
      state.radios['5g'].enabled = false;
      syncAll();
      state.addLog('WARN', 'Disabled 2.4GHz and 5GHz radios (maintenance mode)');
    } else if (name === 'reset') {
      state.radios['2.4g'].enabled = true;
      state.radios['5g'].enabled = true;
      state.clients = state._defaultClients();
      syncAll();
      state.addLog('INFO', 'Restored default AP client & radio state');
    } else {
      syncAll();
    }
    return res.json({ ...state.getSnapshot(), switchLink: switchBridge?.getStatus() || null });
  });

  router.post('/reboot', (_req, res) => {
    state.rebootingUntil = Date.now() + 4500;
    state.startedAt = Date.now() + 4500;
    syncAll();
    state.addLog('WARN', 'Virtual AP rebooting (4.5s uplink & PoE cycle)...');

    const timer = setTimeout(() => {
      state.rebootingUntil = 0;
      state.startedAt = Date.now();
      syncAll();
      state.addLog('INFO', 'Virtual AP reboot complete — uplink and radios online');
    }, 4500);
    if (timer.unref) timer.unref();

    return res.json({ rebooted: true, rebooting: true, uptimeSec: 0 });
  });

  return router;
}
