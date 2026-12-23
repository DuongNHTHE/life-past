import mongoose from 'mongoose';

let connectionPromise: Promise<typeof mongoose> | undefined;

export function connectMongo() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!connectionPromise) {
    const uri = process.env.MONGODB_URI ?? process.env.DATABASE_URL;
    if (!uri) throw new Error('MONGODB_URI is not configured.');
    connectionPromise = mongoose.connect(uri).catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }
  return connectionPromise;
}

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    username: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    password: { type: String },
    name: { type: String, required: true, trim: true },
    avatar: String,
    role: { type: String, enum: ['ADMIN', 'PARENT', 'TEACHER', 'SCHOOL_ADMIN'], default: 'PARENT' },
    accessStatus: {
      type: String,
      enum: ['pending', 'approved', 'revoked'],
      default: 'pending',
      index: true,
    },
    accessGrantedAt: Date,
    accessGrantedBy: String,
    accessRevokedAt: Date,
    accessRevokedBy: String,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { collection: 'users' },
);

const auditLogSchema = new mongoose.Schema(
  {
    user_id: { type: String, index: true },
    actorEmail: { type: String, index: true },
    actorRole: { type: String, index: true },
    action: { type: String, required: true, index: true },
    resource: { type: String, required: true, index: true },
    resourceId: String,
    metadata: mongoose.Schema.Types.Mixed,
    ipAddress: String,
    userAgent: String,
    success: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { collection: 'audit_logs', versionKey: false },
);

export const User = (mongoose.models.User ||
  mongoose.model('User', userSchema)) as mongoose.Model<any>;
export const AuditLog = (mongoose.models.AuditLog ||
  mongoose.model('AuditLog', auditLogSchema)) as mongoose.Model<any>;
