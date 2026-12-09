import mongoose from 'mongoose';

const switchInterfaceSchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true, index: true },
    ifIndex: { type: Number, required: true },
    name: { type: String, required: true },
    descr: { type: String, default: '' },
    alias: { type: String, default: '' },
    portNumber: { type: Number, default: null },
    portType: {
      type: String,
      enum: ['ethernet', 'sfp', 'lag', 'vlan', 'loopback', 'other'],
      default: 'other',
    },
    isPhysical: { type: Boolean, default: false, index: true },
    ifType: { type: Number, default: null },
    adminStatus: { type: String, enum: ['up', 'down', 'testing', 'unknown'], default: 'unknown' },
    operStatus: {
      type: String,
      enum: ['up', 'down', 'testing', 'unknown', 'dormant', 'notPresent', 'lowerLayerDown'],
      default: 'unknown',
    },
    ledState: { type: String, enum: ['green', 'red', 'amber', 'grey'], default: 'grey' },
    speedBps: { type: Number, default: 0 },
    highSpeedMbps: { type: Number, default: null },
    duplex: { type: String, enum: ['full', 'half', 'unknown', 'unsupported'], default: 'unknown' },
    mtu: { type: Number, default: null },
    macAddress: { type: String, default: null },
    interfaceIp: { type: String, default: null },
    vlanId: { type: Number, default: null },
    nativeVlanId: { type: Number, default: null },
    taggedVlans: [{ type: Number }],
    inOctets: { type: Number, default: null },
    outOctets: { type: Number, default: null },
    inErrors: { type: Number, default: 0 },
    outErrors: { type: Number, default: 0 },
    inDiscards: { type: Number, default: 0 },
    outDiscards: { type: Number, default: 0 },
    inBps: { type: Number, default: 0 },
    outBps: { type: Number, default: 0 },
    inOctetsDelta: { type: Number, default: 0 },
    outOctetsDelta: { type: Number, default: 0 },
    hasTrafficActivity: { type: Boolean, default: false },
    is64BitCounter: { type: Boolean, default: false },
    lastCounterTimestamp: { type: Date, default: null },
    lastChangeTicks: { type: Number, default: null },
    poe: {
      supported: { type: Boolean, default: false },
      adminEnabled: { type: Boolean, default: null },
      detectionStatus: { type: String, default: 'unsupported' },
      powerClass: { type: String, default: null },
      allocatedWatts: { type: Number, default: null },
      consumedWatts: { type: Number, default: null },
      faultDescription: { type: String, default: null },
    },
    lastUpdatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

switchInterfaceSchema.index({ switchId: 1, ifIndex: 1 }, { unique: true });
switchInterfaceSchema.index({ switchId: 1, isPhysical: 1, portNumber: 1 });

export const SwitchInterface = mongoose.model('SwitchInterface', switchInterfaceSchema);
