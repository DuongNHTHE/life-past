export const MAX_PHOTOS_PER_MEMORY = 30;
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
export const MAX_PHOTO_BATCH_BYTES = 100 * 1024 * 1024;

export function validatePhotoBatch(
  files: readonly { size: number }[],
  retainedCount = 0,
) {
  if (retainedCount + files.length > MAX_PHOTOS_PER_MEMORY) {
    throw new Error("Mỗi kỷ niệm tối đa 30 ảnh.");
  }
  if (files.some((file) => file.size <= 0 || file.size > MAX_PHOTO_BYTES)) {
    throw new Error("Mỗi ảnh phải có dung lượng lớn hơn 0 và tối đa 20 MB.");
  }
  if (
    files.reduce((total, file) => total + file.size, 0) > MAX_PHOTO_BATCH_BYTES
  ) {
    throw new Error("Tổng dung lượng ảnh mới tối đa 100 MB mỗi lần lưu.");
  }
}

export function getUploadedPhotos(form: FormData): File[] {
  return form
    .getAll("photos")
    .filter((item): item is File => typeof item !== "string");
}

export function buildMemoryForm(
  date: { day?: number; month?: number; year?: number },
  content: string,
  retainedIds: string[],
  files: readonly File[],
) {
  const data = new FormData();
  data.set("date", JSON.stringify(date));
  data.set("content", content);
  data.set("retain", JSON.stringify(retainedIds));
  for (const file of files) data.append("photos", file);
  return data;
}
