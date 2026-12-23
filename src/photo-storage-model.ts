import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    format: { type: String, required: true },
    status: { type: String, enum: ['pending', 'cleanup', 'synced'], default: 'pending' },
    driveIds: { original: String, preview: String, thumb: String },
    deleteRequested: { type: Boolean, default: false },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    leaseUntil: { type: Date, default: () => new Date(0) },
    leaseToken: String,
    lastError: String,
    syncedAt: Date,
    localDeletedAt: Date,
  },
  { timestamps: true, collection: 'story_photo_storage' },
);
schema.index({ status: 1, nextAttemptAt: 1, leaseUntil: 1 });
schema.index({ deleteRequested: 1, nextAttemptAt: 1, leaseUntil: 1 });
export const PhotoStorage = (mongoose.models.StoryPhotoStorage ||
  mongoose.model('StoryPhotoStorage', schema)) as mongoose.Model<any>;
