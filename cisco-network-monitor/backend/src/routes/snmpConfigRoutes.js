import { Router } from 'express';
import { z } from 'zod';
import {
  createSnmpConfig,
  deleteSnmpConfig,
  listSnmpConfigs,
  updateSnmpConfig,
} from '../controllers/snmpConfigController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const v3Schema = z.object({
  username: z.string().min(1),
  securityLevel: z.enum(['authPriv', 'authNoPriv', 'noAuthNoPriv']).default('authPriv'),
  authProtocol: z.enum(['sha', 'sha256', 'sha512', 'md5', 'none']).default('sha'),
  authPassword: z.string().optional(),
  privProtocol: z.enum(['aes', 'aes256b', 'aes256r', 'des', 'none']).default('aes'),
  privPassword: z.string().optional(),
  contextName: z.string().optional(),
});

const createSchema = z
  .object({
    name: z.string().min(1).max(100),
    version: z.enum(['v3', 'v2c']),
    port: z.number().int().min(1).max(65535).optional(),
    timeoutMs: z.number().int().min(500).max(30000).optional(),
    retries: z.number().int().min(0).max(5).optional(),
    v3: v3Schema.optional(),
    v2c: z.object({ community: z.string().min(1) }).optional(),
  })
  .refine(
    (d) => (d.version === 'v3' ? Boolean(d.v3?.username) : Boolean(d.v2c?.community)),
    { message: 'Valid SNMPv3 username or SNMPv2c community string is required' }
  );

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  version: z.enum(['v3', 'v2c']).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  timeoutMs: z.number().int().min(500).max(30000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  v3: v3Schema.partial().optional(),
  v2c: z.object({ community: z.string().min(1).optional() }).optional(),
});

router.use(authenticate);
router.get('/', listSnmpConfigs);
router.post('/', authorize('admin', 'operator'), validateBody(createSchema), createSnmpConfig);
router.put('/:id', authorize('admin', 'operator'), validateBody(updateSchema), updateSnmpConfig);
router.delete('/:id', authorize('admin'), deleteSnmpConfig);

export default router;
