export const PHOTO_VARIANTS = ['original', 'preview', 'thumb'] as const;
export type PhotoVariant = (typeof PHOTO_VARIANTS)[number];
/** A durable commit must succeed before deleting local bytes. */
export async function transferPhoto(
  upload: (variant: PhotoVariant) => Promise<void>,
  commit: () => Promise<void>,
  cleanup: () => Promise<void>,
) {
  for (const variant of PHOTO_VARIANTS) await upload(variant);
  await commit();
  await cleanup();
}
