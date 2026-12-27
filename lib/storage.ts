import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { InputError } from "./session";
import type { Photo } from "./memory-types";
import { connectMongo } from "@/src/models";
import { PhotoStorage } from "@/src/photo-storage-model";
import { downloadDriveFile } from "./google-drive-storage";
import { MAX_PHOTO_BYTES } from "./photo-upload";
export const dataRoot = resolve(process.env.STORY_STORAGE_DIR || ".story-data");
function safe(value: string) {
  if (!/^[a-f\d-]{24,36}$/i.test(value))
    throw new InputError("ID không hợp lệ");
  return value;
}
export function imagePath(id: string, variant: string) {
  return join(dataRoot, "photos", safe(id), variant);
}
export function moviePath(id: string) {
  return join(dataRoot, "movies", safe(id) + ".mp4");
}
export async function preparePhoto(file: File) {
  if (file.size > MAX_PHOTO_BYTES)
    throw new InputError("Mỗi ảnh tối đa 20 MB.");
  const original = Buffer.from(await file.arrayBuffer());
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(original, {
      limitInputPixels: 60_000_000,
    }).metadata();
  } catch {
    throw new InputError("Không đọc được ảnh.");
  }
  if (!["jpeg", "png", "webp"].includes(metadata.format || ""))
    throw new InputError("Chỉ hỗ trợ JPEG, PNG và WebP.");
  function renderWebp(size: number, quality: number) {
    return sharp(original, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({
        width: size,
        height: size,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer();
  }

  let preview: Buffer, thumb: Buffer;
  try {
    [preview, thumb] = await Promise.all([
      renderWebp(1500, 86),
      renderWebp(320, 77),
    ]);
  } catch {
    throw new InputError("Không đọc được ảnh. Hãy chọn lại ảnh hoặc xuất lại tệp ảnh.");
  }

  const photo: Photo = {
    id: randomUUID(),
    format: metadata.format!,
    width: metadata.width!,
    height: metadata.height!,
  };
  return { photo, bytes: { original, preview, thumb } };
}

export async function savePhoto(file: File): Promise<Photo> {
  const { photo, bytes } = await preparePhoto(file);
  const { id } = photo;
  await mkdir(imagePath(id, ""), { recursive: true });
  try {
    await writeFile(imagePath(id, "original"), bytes.original);
    await writeFile(imagePath(id, "preview"), bytes.preview);
    await writeFile(imagePath(id, "thumb"), bytes.thumb);
    return photo;
  } catch (e) {
    await removePhoto(id);
    throw e;
  }
}
export async function removePhoto(id: string) {
  await rm(imagePath(id, ""), { recursive: true, force: true });
}
export function imageVariant(size: string) {
  return ["original", "preview", "thumb"].includes(size) ? size : "preview";
}
export async function readLocalImage(id: string, size: string) {
  return readFile(imagePath(id, imageVariant(size)));
}
export async function readImage(id: string, size: string) {
  const variant = imageVariant(size);
  try {
    return await readLocalImage(id, variant);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  await connectMongo();
  const record: any = await PhotoStorage.findOne({
    _id: id,
    status: { $in: ["cleanup", "synced"] },
    deleteRequested: false,
  }).lean();
  const fileId = record?.driveIds?.[variant];
  if (!fileId) throw new InputError("Image file unavailable.", 404);
  return downloadDriveFile(fileId);
}
