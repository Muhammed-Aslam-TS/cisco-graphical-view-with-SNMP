import mongoose from 'mongoose';
import { env } from '../config/env.js';

const switchHealthHistorySchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true },
    timestamp: { type: Date, default: Date.now, required: true },
    cpuPercent: { type: Number, default: null },
    memoryPercent: { type: Number, default: null },
    temperatureC: { type: Number, default: null },
    poeConsumedWatts: { type: Number, default: null },
    poeLoadPct: { type: Number, default: null },
    totalInBps: { type: Number, default: 0 },
    totalOutBps: { type: Number, default: 0 },
    networkLoadPct: { type: Number, default: 0 },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + env.retention.trafficDays * 86400 * 1000),
    },
  },
  { versionKey: false }
);

switchHealthHistorySchema.index({ switchId: 1, timestamp: -1 });
switchHealthHistorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SwitchHealthHistory = mongoose.model(
  'SwitchHealthHistory',
  switchHealthHistorySchema
);
