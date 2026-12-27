import { connectMongo } from "@/src/models";
import { MemoryModel } from "@/src/memory-models";
import { InputError } from "./session";
import { validateDate } from "./memory-types";
import { savePhoto } from "./storage";
import { queuePhoto, deleteStoredPhoto, savePhotoToDrive } from "./photo-sync";
import type { Photo } from "./memory-types";
import { getUploadedPhotos, validatePhotoBatch } from "./photo-upload";
export async function ownedMemory(userId: string, id: string) {
  await connectMongo();
  if (!/^[a-f\d]{24}$/i.test(id))
    throw new InputError("Không tìm thấy kỷ niệm.", 404);
  const record: any = await MemoryModel.findOne({ _id: id, userId }).lean();
  if (!record) throw new InputError("Không tìm thấy kỷ niệm.", 404);
  return record;
}
export async function writeMemory(
  request: Request,
  userId: string,
  id?: string,
) {
  await connectMongo();
  const existing = id ? await ownedMemory(userId, id) : null;
  const form = await request.formData();
  let date;
  try {
    date = validateDate(JSON.parse(String(form.get("date") || "{}")));
  } catch (e) {
    throw new InputError(e.message || "Ngày không hợp lệ");
  }
  const content = String(form.get("content") || "");
  if (content.length > 20000)
    throw new InputError("Nội dung tối đa 20.000 ký tự.");
  let retained: string[];
  try {
    retained = JSON.parse(String(form.get("retain") || "[]"));
    if (!Array.isArray(retained) || retained.some((i) => typeof i !== "string"))
      throw Error();
  } catch {
    throw new InputError("Danh sách ảnh không hợp lệ.");
  }
  const old = (existing?.photos || []) as Photo[];
  const kept = retained
    .map((i) => old.find((p) => p.id === i))
    .filter(Boolean)
    .filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i);
  const files = getUploadedPhotos(form);
  try {
    validatePhotoBatch(files, kept.length);
  } catch (error) {
    throw new InputError(
      error instanceof Error ? error.message : "Ảnh không hợp lệ.",
    );
  }
  const added: Photo[] = [];
  let result;
  try {
    for (const file of files) {
      if (process.env.VERCEL === "1") {
        added.push(await savePhotoToDrive(userId, file));
      } else {
        const photo = await savePhoto(file);
        added.push(photo);
        await queuePhoto(userId, photo);
      }
    }
    const values = { date, content, photos: [...kept, ...added] };
    result = existing
      ? await MemoryModel.findOneAndUpdate(
          { _id: id, userId },
          { $set: values },
          { new: true },
        )
      : await MemoryModel.create({ ...values, userId });
    if (!result) throw new InputError("Không tìm thấy kỷ niệm.", 404);
  } catch (e) {
    await Promise.allSettled(added.map((p) => deleteStoredPhoto(p.id)));
    throw e;
  }
  await Promise.allSettled(
    old
      .filter((p) => !kept.some((k) => k.id === p.id))
      .map((p) => deleteStoredPhoto(p.id)),
  );
  return result;
}
