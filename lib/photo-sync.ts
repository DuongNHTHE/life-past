import { randomUUID } from 'node:crypto';
import { connectMongo } from '@/src/models';
import { MemoryModel } from '@/src/memory-models';
import { PhotoStorage } from '@/src/photo-storage-model';
import {
  allocateDriveIds,
  driveConfigured,
  driveEnabled,
  DriveOAuthError,
  trashDriveFile,
  uploadVerified,
} from './google-drive-storage';
import { preparePhoto, readLocalImage, removePhoto } from './storage';
import { InputError } from './session';
import type { Photo } from './memory-types';
import { PHOTO_VARIANTS as VARIANTS, transferPhoto } from './photo-transfer';
export function retryDelay(attempt: number) {
  return Math.min(60 * 60_000, 15_000 * 2 ** Math.min(8, Math.max(0, attempt - 1)));
}
export async function queuePhoto(userId: string, p: Photo) {
  if (!driveEnabled()) return;
  await PhotoStorage.create({
    _id: p.id,
    userId,
    format: p.format,
    status: 'pending',
    nextAttemptAt: new Date(Date.now() + 5000),
  });
}
export async function savePhotoToDrive(userId: string, file: File): Promise<Photo> {
  if (!driveEnabled() || !driveConfigured()) {
    throw new InputError('Google Drive chưa được cấu hình để lưu ảnh.', 503);
  }
  const { photo, bytes } = await preparePhoto(file);
  let driveIds: Record<(typeof VARIANTS)[number], string> | undefined;
  try {
    const [original, preview, thumb] = await allocateDriveIds(3);
    driveIds = { original, preview, thumb };
    for (const variant of VARIANTS) {
      const format = variant === 'original' ? photo.format : 'webp';
      await uploadVerified(
        driveIds[variant],
        photo.id + '-' + variant + '.' + format,
        'image/' + format,
        bytes[variant],
      );
    }
    await PhotoStorage.create({
      _id: photo.id,
      userId,
      format: photo.format,
      driveIds,
      status: 'synced',
      syncedAt: new Date(),
    });
    return photo;
  } catch (error) {
    if (driveIds) await Promise.allSettled(Object.values(driveIds).map(trashDriveFile));
    if (error instanceof DriveOAuthError) {
      console.error('Drive OAuth refresh failed', { status: error.status, code: error.code });
      throw new InputError('Không thể xác thực Google Drive. Vui lòng liên hệ quản trị viên.', 503);
    }
    console.error('Photo upload to Drive failed', { type: error instanceof Error ? error.name : 'unknown' });
    throw new InputError('Không thể lưu ảnh lên Google Drive. Vui lòng thử lại.', 502);
  }
}

export async function deleteStoredPhoto(id: string) {
  await connectMongo();
  const result = await PhotoStorage.updateOne(
    { _id: id },
    { $set: { deleteRequested: true, nextAttemptAt: new Date() } },
  );
  if (!result.matchedCount) {
    await removePhoto(id);
    return;
  }
  if (process.env.VERCEL === '1') {
    await syncOnePhoto(id);
    return;
  }
  // A deleted photo that has never been assigned remote IDs can be discarded locally.
  const token = randomUUID();
  const pending = await PhotoStorage.findOneAndUpdate(
    {
      _id: id,
      deleteRequested: true,
      'driveIds.original': { $exists: false },
      leaseUntil: { $lte: new Date() },
    },
    { $set: { leaseToken: token, leaseUntil: new Date(Date.now() + 60_000) } },
    { new: true },
  );
  if (pending) {
    try {
      await removePhoto(id);
      await PhotoStorage.deleteOne({ _id: id, leaseToken: token });
    } finally {
      await PhotoStorage.updateOne(
        { _id: id, leaseToken: token },
        { $set: { leaseUntil: new Date(0) }, $unset: { leaseToken: 1 } },
      );
    }
  }
}
export async function syncOnePhoto(deleteId?: string): Promise<boolean> {
  if (!driveConfigured()) return false;
  await connectMongo();
  const now = new Date(),
    leaseToken = randomUUID();
  const job: any = await PhotoStorage.findOneAndUpdate(
    {
      ...(deleteId ? { _id: deleteId, deleteRequested: true } : {}),
      nextAttemptAt: { $lte: now },
      leaseUntil: { $lte: now },
      $or: [{ deleteRequested: true }, { status: { $in: ['pending', 'cleanup'] } }],
    },
    { $set: { leaseToken, leaseUntil: new Date(Date.now() + 20 * 60_000) } },
    { new: true, sort: { nextAttemptAt: 1 } },
  ).lean();
  if (!job) return false;
  const filter = { _id: job._id, leaseToken };
  // Every mutation is conditional on owning the lease. No local file is removed
  // until all remote IDs are verified and the durable cleanup state is committed.
  async function update(set: Record<string, unknown>) {
    const result = await PhotoStorage.updateOne(filter, { $set: set });
    if (!result.matchedCount) throw Error('Photo sync lease lost.');
  }
  try {
    if (job.deleteRequested) {
      for (const variant of VARIANTS) {
        const id = job.driveIds?.[variant];
        if (id) await trashDriveFile(id);
      }
      if (process.env.VERCEL !== '1') await removePhoto(job._id);
      await PhotoStorage.deleteOne(filter);
      return true;
    }
    const referenced = await MemoryModel.exists({ userId: job.userId, 'photos.id': job._id });
    if (!referenced) {
      await update({ nextAttemptAt: new Date(Date.now() + 60_000) });
      return true;
    }
    if (job.status === 'pending') {
      let ids = job.driveIds;
      if (!ids?.original || !ids?.preview || !ids?.thumb) {
        const generated = await allocateDriveIds(3);
        ids = { original: generated[0], preview: generated[1], thumb: generated[2] };
        await update({ driveIds: ids });
      }
      await transferPhoto(
        async (variant) => {
          const bytes = await readLocalImage(job._id, variant);
          const format = variant === 'original' ? job.format : 'webp';
          await uploadVerified(
            ids[variant],
            job._id + '-' + variant + '.' + (format === 'jpeg' ? 'jpg' : format),
            'image/' + format,
            bytes,
          );
        },
        () => update({ status: 'cleanup', syncedAt: new Date(), lastError: '', attempts: 0 }),
        cleanup,
      );
    } else await cleanup();
    async function cleanup() {
      // A delete during upload is handled by the deletion job on the next pass.
      if (await PhotoStorage.exists({ ...filter, deleteRequested: true })) {
        await update({ nextAttemptAt: new Date() });
        return;
      }
      await removePhoto(job._id);
      await update({
        status: 'synced',
        localDeletedAt: new Date(),
        lastError: '',
        attempts: 0,
        nextAttemptAt: new Date(),
      });
    }
    return true;
  } catch (error) {
    const attempts = (job.attempts || 0) + 1;
    await PhotoStorage.updateOne(filter, {
      $set: {
        attempts,
        lastError: (error instanceof Error ? error.message : 'Photo sync failed').slice(0, 300),
        nextAttemptAt: new Date(Date.now() + retryDelay(attempts)),
      },
    });
    console.warn('Photo sync retry scheduled', job._id);
    return true;
  } finally {
    await PhotoStorage.updateOne(filter, {
      $set: { leaseUntil: new Date(0) },
      $unset: { leaseToken: 1 },
    });
  }
}
export async function syncPhotoBatch(limit = 10) {
  for (let i = 0; i < limit; i++) if (!(await syncOnePhoto())) break;
}
declare global {
  var __ourStoryPhotoSync: ReturnType<typeof setInterval> | undefined;
}
export function startPhotoSync() {
  if (process.env.VERCEL === '1' || globalThis.__ourStoryPhotoSync || !driveConfigured()) return;
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      await syncPhotoBatch();
    } catch {
      console.warn('Photo storage worker unavailable; will retry.');
    } finally {
      busy = false;
    }
  }
  const interval = Number(process.env.DRIVE_SYNC_INTERVAL_MS || 15000);
  globalThis.__ourStoryPhotoSync = setInterval(
    tick,
    Number.isFinite(interval) ? Math.max(5000, interval) : 15000,
  );
  globalThis.__ourStoryPhotoSync.unref?.();
  void tick();
}
