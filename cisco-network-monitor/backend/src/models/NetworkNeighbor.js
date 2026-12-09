import mongoose from 'mongoose';

const networkNeighborSchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true, index: true },
    localIfIndex: { type: Number, required: true },
    localPortName: { type: String, default: '' },
    localPortNumber: { type: Number, default: null },
    chassisId: { type: String, required: true },
    chassisIdSubtype: { type: Number, default: null },
    portId: { type: String, default: '' },
    portDesc: { type: String, default: '' },
    sysName: { type: String, default: '' },
    sysDescr: { type: String, default: '' },
    managementIp: { type: String, default: null },
    capabilities: [{ type: String }],
    deviceType: {
      type: String,
      enum: ['switch', 'access_point', 'router', 'server', 'workstation', 'phone', 'unknown'],
      default: 'unknown',
    },
    protocol: { type: String, enum: ['lldp', 'cdp'], default: 'lldp' },
    status: { type: String, enum: ['up', 'stale'], default: 'up' },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

networkNeighborSchema.index({ switchId: 1, localIfIndex: 1, chassisId: 1 }, { unique: true });

export const NetworkNeighbor = mongoose.model('NetworkNeighbor', networkNeighborSchema);
