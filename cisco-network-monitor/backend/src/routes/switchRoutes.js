import { Router } from 'express';
import { z } from 'zod';
import {
  createSwitch,
  deleteSwitch,
  getSwitchDetails,
  getSwitchHealth,
  getSwitchPorts,
  getSwitchTraffic,
  listSwitches,
  pollSwitchNow,
  testSnmpConnection,
  updateSwitch,
} from '../controllers/switchController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const ipOrHostname = z.string().min(1).max(255);

const testSchema = z.object({
  managementIp: ipOrHostname,
  snmpConfigId: z.string().optional(),
  version: z.enum(['v3', 'v2c']).default('v3'),
  port: z.number().int().min(1).max(65535).optional(),
  timeoutMs: z.number().int().min(500).max(30000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  v3Username: z.string().optional(),
  v3SecurityLevel: z.enum(['authPriv', 'authNoPriv', 'noAuthNoPriv']).optional(),
  v3AuthProtocol: z.enum(['sha', 'sha256', 'sha512', 'md5', 'none']).optional(),
  v3AuthPassword: z.string().optional(),
  v3PrivProtocol: z.enum(['aes', 'aes256b', 'aes256r', 'des', 'none']).optional(),
  v3PrivPassword: z.string().optional(),
  v3ContextName: z.string().optional(),
  community: z.string().optional(),
});

const createSwitchSchema = testSchema.extend({
  name: z.string().min(1).max(100),
  vendor: z.string().optional(),
  series: z.string().optional(),
  model: z.string().min(1).max(100).default('C1300-24P-4G'),
  pollingEnabled: z.boolean().optional(),
  pollingIntervalMs: z.number().int().min(2000).max(300000).optional(),
  saveOfflineConfig: z.boolean().optional(),
});

const updateSwitchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  managementIp: ipOrHostname.optional(),
  model: z.string().min(1).max(100).optional(),
  series: z.string().optional(),
  pollingEnabled: z.boolean().optional(),
  pollingIntervals: z
    .object({
      portStatusMs: z.number().int().min(2000).max(300000).optional(),
      trafficMs: z.number().int().min(2000).max(300000).optional(),
      healthMs: z.number().int().min(5000).max(600000).optional(),
      poeMs: z.number().int().min(5000).max(600000).optional(),
      macMs: z.number().int().min(5000).max(600000).optional(),
      vlanMs: z.number().int().min(10000).max(600000).optional(),
      lldpMs: z.number().int().min(10000).max(600000).optional(),
    })
    .optional(),
});

router.use(authenticate);
router.post('/test-connection', authorize('admin', 'operator'), validateBody(testSchema), testSnmpConnection);
router.get('/', listSwitches);
router.post('/', authorize('admin', 'operator'), validateBody(createSwitchSchema), createSwitch);
router.get('/:id', getSwitchDetails);
router.put('/:id', authorize('admin', 'operator'), validateBody(updateSwitchSchema), updateSwitch);
router.delete('/:id', authorize('admin'), deleteSwitch);
router.post('/:id/poll', authorize('admin', 'operator'), pollSwitchNow);
router.get('/:id/ports', getSwitchPorts);
router.get('/:id/traffic', getSwitchTraffic);
router.get('/:id/health', getSwitchHealth);

export default router;
