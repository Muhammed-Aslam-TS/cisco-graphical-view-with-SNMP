import mongoose from 'mongoose';
import { env } from '../config/env.js';

const alertSchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true, index: true },
    switchName: { type: String, required: true },
    ifIndex: { type: Number, default: null },
    interfaceName: { type: String, default: null },
    type: {
      type: String,
      enum: [
        'SWITCH_UNREACHABLE',
        'SWITCH_RECOVERED',
        'PORT_DOWN',
        'PORT_UP',
        'HIGH_TRAFFIC',
        'PORT_ERRORS',
        'POE_FAULT',
        'NEIGHBOR_DISAPPEARED',
      ],
      required: true,
    },
    severity: { type: String, enum: ['critical', 'warning', 'info'], required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ['active', 'acknowledged', 'resolved'],
      default: 'active',
      index: true,
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    acknowledgedBy: { type: String, default: null },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: env.retention.alertDays * 86400,
    },
  },
  { versionKey: false }
);

alertSchema.index({ switchId: 1, type: 1, ifIndex: 1, status: 1 });
alertSchema.index({ createdAt: -1 });

export const Alert = mongoose.model('Alert', alertSchema);
