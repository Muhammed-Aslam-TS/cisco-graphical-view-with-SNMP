import mongoose from 'mongoose';

const snmpConfigurationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    version: { type: String, enum: ['v3', 'v2c'], required: true, default: 'v3' },
    port: { type: Number, default: 161, min: 1, max: 65535 },
    timeoutMs: { type: Number, default: 4000, min: 500, max: 30000 },
    retries: { type: Number, default: 1, min: 0, max: 5 },
    v3: {
      username: { type: String, trim: true, default: '' },
      securityLevel: {
        type: String,
        enum: ['authPriv', 'authNoPriv', 'noAuthNoPriv'],
        default: 'authPriv',
      },
      authProtocol: {
        type: String,
        enum: ['sha', 'sha256', 'sha512', 'md5', 'none'],
        default: 'sha',
      },
      authPasswordEnc: { type: String, default: '' },
      privProtocol: {
        type: String,
        enum: ['aes', 'aes256b', 'aes256r', 'des', 'none'],
        default: 'aes',
      },
      privPasswordEnc: { type: String, default: '' },
      contextName: { type: String, default: '' },
    },
    v2c: {
      communityEnc: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

snmpConfigurationSchema.set('toJSON', {
  transform: (_doc, ret) => {
    if (ret.v3) {
      ret.v3 = {
        username: ret.v3.username,
        securityLevel: ret.v3.securityLevel,
        authProtocol: ret.v3.authProtocol,
        privProtocol: ret.v3.privProtocol,
        contextName: ret.v3.contextName,
        hasAuthPassword: Boolean(ret.v3.authPasswordEnc),
        hasPrivPassword: Boolean(ret.v3.privPasswordEnc),
      };
    }
    if (ret.v2c) {
      ret.v2c = {
        hasCommunity: Boolean(ret.v2c.communityEnc),
      };
    }
    return ret;
  },
});

export const SNMPConfiguration = mongoose.model('SNMPConfiguration', snmpConfigurationSchema);
