import { Router } from 'express';
import { z } from 'zod';
import {
  acknowledgeAlert,
  checkDevicePortal,
  getAllDevices,
  getAllPoe,
  getAllPorts,
  getAllVlans,
  getDashboardSummary,
  getTopology,
  getTrafficAnalytics,
  listAlerts,
  listAuditLogs,
  resolveAlert,
} from '../controllers/dashboardController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const portalCheckSchema = z.object({
  ipAddress: z.string().min(7).max(45),
  protocol: z.enum(['http', 'https']).default('https'),
  port: z.number().int().min(1).max(65535).optional(),
  path: z.string().max(250).default('/'),
  username: z.string().max(100).optional(),
  password: z.string().max(200).optional(),
});

router.use(authenticate);
router.get('/summary', getDashboardSummary);
router.get('/ports', getAllPorts);
router.get('/vlans', getAllVlans);
router.get('/poe', getAllPoe);
router.get('/devices', getAllDevices);
router.post(
  '/devices/portal-check',
  authorize('admin', 'operator'),
  validateBody(portalCheckSchema),
  checkDevicePortal
);
router.get('/traffic', getTrafficAnalytics);
router.get('/topology', getTopology);
router.get('/alerts', listAlerts);
router.post('/alerts/:id/acknowledge', authorize('admin', 'operator'), acknowledgeAlert);
router.post('/alerts/:id/resolve', authorize('admin', 'operator'), resolveAlert);
router.get('/audit-logs', authorize('admin'), listAuditLogs);

export default router;
