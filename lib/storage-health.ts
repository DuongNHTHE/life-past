import { PhotoStorage } from "@/src/photo-storage-model";
import { connectMongo } from "@/src/models";
import { driveEnabled, getDriveHealth } from "./google-drive-storage";

export function syncErrorCategory(error: string) {
  if (/OAuth|HTTP 401/i.test(error)) return "oauth";
  if (/HTTP 403|HTTP 404/i.test(error)) return "permission";
  if (/HTTP 429|HTTP 5\d\d|timeout|fetch failed/i.test(error))
    return "temporary";
  if (/checksum|size did not match/i.test(error)) return "verification";
  if (/ENOENT|no such file/i.test(error)) return "local_missing";
  return "other";
}

export async function getStorageHealth() {
  await connectMongo();
  const [drive, results] = await Promise.all([
    getDriveHealth(),
    PhotoStorage.aggregate([
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                pending: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ["$status", "pending"] },
                          { $ne: ["$deleteRequested", true] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                cleanup: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ["$status", "cleanup"] },
                          { $ne: ["$deleteRequested", true] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                synced: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ["$status", "synced"] },
                          { $ne: ["$deleteRequested", true] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                deleting: {
                  $sum: { $cond: [{ $eq: ["$deleteRequested", true] }, 1, 0] },
                },
                failed: { $sum: { $cond: [{ $gt: ["$attempts", 0] }, 1, 0] } },
                lastSyncedAt: { $max: "$syncedAt" },
              },
            },
            { $project: { _id: 0 } },
          ],
          errors: [
            { $match: { attempts: { $gt: 0 } } },
            { $sort: { updatedAt: -1 } },
            { $limit: 10 },
            {
              $project: {
                _id: 0,
                status: 1,
                deleteRequested: 1,
                attempts: 1,
                lastError: 1,
                updatedAt: 1,
                nextAttemptAt: 1,
              },
            },
          ],
        },
      },
    ]),
  ]);
  const row = results[0];
  const counts = row?.counts[0] || {
    total: 0,
    pending: 0,
    cleanup: 0,
    synced: 0,
    deleting: 0,
    failed: 0,
    lastSyncedAt: null,
  };
  return {
    driver: driveEnabled() ? "google_drive" : "local",
    checkedAt: new Date().toISOString(),
    drive,
    counts: {
      total: Number(counts.total),
      pending: Number(counts.pending),
      cleanup: Number(counts.cleanup),
      synced: Number(counts.synced),
      deleting: Number(counts.deleting),
      failed: Number(counts.failed),
      lastSyncedAt: counts.lastSyncedAt
        ? new Date(counts.lastSyncedAt).toISOString()
        : null,
    },
    errors: (row?.errors || []).map(
      (e: {
        status: string;
        deleteRequested?: boolean;
        attempts: number;
        lastError?: string;
        updatedAt?: Date;
        nextAttemptAt?: Date;
      }) => ({
        stage: e.deleteRequested ? "deleting" : e.status,
        attempts: e.attempts,
        category: syncErrorCategory(e.lastError || ""),
        updatedAt: e.updatedAt?.toISOString() || null,
        nextAttemptAt: e.nextAttemptAt?.toISOString() || null,
      }),
    ),
  };
}
export type StorageHealth = Awaited<ReturnType<typeof getStorageHealth>>;
