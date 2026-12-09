import { Router } from 'express';
import {
  acknowledgeAlert,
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

const router = Router();

router.use(authenticate);
router.get('/summary', getDashboardSummary);
router.get('/ports', getAllPorts);
router.get('/vlans', getAllVlans);
router.get('/poe', getAllPoe);
router.get('/devices', getAllDevices);
router.get('/traffic', getTrafficAnalytics);
router.get('/topology', getTopology);
router.get('/alerts', listAlerts);
router.post('/alerts/:id/acknowledge', authorize('admin', 'operator'), acknowledgeAlert);
router.post('/alerts/:id/resolve', authorize('admin', 'operator'), resolveAlert);
router.get('/audit-logs', authorize('admin'), listAuditLogs);

export default router;
