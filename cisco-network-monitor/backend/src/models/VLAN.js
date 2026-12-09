import mongoose from 'mongoose';

const vlanSchema = new mongoose.Schema(
  {
    switchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Switch', required: true },
    vlanId: { type: Number, required: true },
    name: { type: String, default: '' },
    status: { type: String, enum: ['active', 'suspended', 'other', 'unknown'], default: 'active' },
    sourceMib: { type: String, default: 'Q-BRIDGE-MIB' },
    untaggedPorts: [{ type: Number }],
    taggedPorts: [{ type: Number }],
    untaggedIfIndices: [{ type: Number }],
    taggedIfIndices: [{ type: Number }],
    lastUpdatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

vlanSchema.index({ switchId: 1, vlanId: 1 }, { unique: true });

export const VLAN = mongoose.model('VLAN', vlanSchema);
