import { Alert } from '../models/Alert.js';
import { logger } from '../utils/logger.js';

export async function createAlert(
  io,
  { switchId, switchName, ifIndex = null, interfaceName = null, type, severity, title, message, metadata = {} }
) {
  try {
    // Auto-resolve paired alerts when recovery happens
    if (type === 'SWITCH_RECOVERED') {
      await Alert.updateMany(
        { switchId, type: 'SWITCH_UNREACHABLE', status: { $in: ['active', 'acknowledged'] } },
        { $set: { status: 'resolved', resolvedAt: new Date() } }
      );
    } else if (type === 'PORT_UP' && ifIndex !== null) {
      await Alert.updateMany(
        { switchId, ifIndex, type: 'PORT_DOWN', status: { $in: ['active', 'acknowledged'] } },
        { $set: { status: 'resolved', resolvedAt: new Date() } }
      );
    }

    // Deduplicate active alerts for ongoing conditions
    if (['SWITCH_UNREACHABLE', 'PORT_DOWN', 'HIGH_TRAFFIC', 'POE_FAULT'].includes(type)) {
      const existing = await Alert.findOne({
        switchId,
        ifIndex,
        type,
        status: 'active',
      });
      if (existing) {
        return existing;
      }
    }

    const alert = await Alert.create({
      switchId,
      switchName,
      ifIndex,
      interfaceName,
      type,
      severity,
      title,
      message,
      metadata,
    });

    if (io) {
      io.emit('alert:new', alert.toJSON());
    }
    return alert;
  } catch (err) {
    logger.warn('Failed to create alert', { type, switchName, error: err.message });
    return null;
  }
}
