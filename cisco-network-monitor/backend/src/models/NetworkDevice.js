import mongoose from 'mongoose';

const networkDeviceSchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true, index: true },
    macAddress: { type: String, required: true, lowercase: true },
    ipAddress: { type: String, default: null },
    hostname: { type: String, default: null },
    vendor: { type: String, default: null },
    deviceType: {
      type: String,
      enum: ['switch', 'access_point', 'router', 'server', 'workstation', 'phone', 'unknown'],
      default: 'unknown',
    },
    source: {
      type: String,
      enum: ['lldp', 'mac_table', 'arp', 'combined'],
      default: 'mac_table',
    },
    confidence: {
      type: String,
      enum: ['direct', 'inferred'],
      default: 'direct',
    },
    vlanId: { type: Number, default: null },
    ifIndex: { type: Number, default: null },
    interfaceName: { type: String, default: null },
    portNumber: { type: Number, default: null },
    firstSeenAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

networkDeviceSchema.index({ switchId: 1, macAddress: 1, vlanId: 1 }, { unique: true });

export const NetworkDevice = mongoose.model('NetworkDevice', networkDeviceSchema);
