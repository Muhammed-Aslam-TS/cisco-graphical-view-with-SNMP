import mongoose from 'mongoose';
import { env } from '../config/env.js';

const interfaceTrafficHistorySchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true },
    ifIndex: { type: Number, required: true },
    interfaceName: { type: String, required: true },
    timestamp: { type: Date, default: Date.now, required: true },
    inBps: { type: Number, default: 0 },
    outBps: { type: Number, default: 0 },
    inOctetsDelta: { type: Number, default: 0 },
    outOctetsDelta: { type: Number, default: 0 },
    inErrorsDelta: { type: Number, default: 0 },
    outErrorsDelta: { type: Number, default: 0 },
    utilizationPct: { type: Number, default: 0 },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + env.retention.trafficDays * 86400 * 1000),
    },
  },
  { versionKey: false }
);

interfaceTrafficHistorySchema.index({ switchId: 1, ifIndex: 1, timestamp: -1 });
interfaceTrafficHistorySchema.index({ switchId: 1, timestamp: -1 });
interfaceTrafficHistorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const InterfaceTrafficHistory = mongoose.model(
  'InterfaceTrafficHistory',
  interfaceTrafficHistorySchema
);
