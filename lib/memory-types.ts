export type PartialDate = { day?: number; month?: number; year?: number };
export type Photo = { id: string; format: string; width: number; height: number };
export type Memory = {
  _id: string;
  date: PartialDate;
  content: string;
  photos: Photo[];
  createdAt: string;
};
export function dateLabel(d: PartialDate = {}) {
  return (
    [d.day ? 'Ngày ' + d.day : '', d.month ? 'tháng ' + d.month : '', d.year ? String(d.year) : '']
      .filter(Boolean)
      .join(' ') || 'Chưa rõ thời gian'
  );
}
export function dateKey(d: PartialDate = {}) {
  return d.year ? d.year * 10000 + (d.month || 0) * 100 + (d.day || 0) : Number.MAX_SAFE_INTEGER;
}
export function sortMemories(items: Memory[]) {
  return [...items].sort(
    (a, b) => dateKey(a.date) - dateKey(b.date) || a.createdAt.localeCompare(b.createdAt),
  );
}
export function photoUrl(id: string, size = 'preview') {
  return '/api/media/' + id + '?size=' + size;
}
export function validateDate(value: unknown): PartialDate {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw Error('Ngày không hợp lệ');
  const d = value as PartialDate;
  const out: PartialDate = {};
  for (const [key, max] of Object.entries({ day: 31, month: 12, year: 9999 })) {
    const v = d[key];
    if (v == null || v === '') continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > max)
      throw Error('Ngày tháng năm không hợp lệ');
    out[key] = v;
  }
  if (out.day && out.month) {
    const y = out.year || 2000;
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const max = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][out.month - 1];
    if (out.day > max) throw Error('Ngày không tồn tại trong tháng');
  }
  return out;
}
