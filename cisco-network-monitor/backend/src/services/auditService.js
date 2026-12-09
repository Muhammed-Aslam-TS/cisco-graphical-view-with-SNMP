import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

export async function recordAudit({ user, action, resource, resourceId = '', details = {}, ipAddress = '' }) {
  try {
    await AuditLog.create({
      userId: user?.id || null,
      username: user?.username || 'system',
      action,
      resource,
      resourceId: String(resourceId || ''),
      details,
      ipAddress,
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { action, error: err.message });
  }
}
