import { apiOwner, failure, InputError } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MovieModel } from '@/src/memory-models';
import { moviePath } from '@/lib/storage';
import { rm } from 'node:fs/promises';
type C = { params: Promise<{ id: string }> };
async function owned(id: string) {
  const userId = await apiOwner();
  await connectMongo();
  if (!/^[a-f\d]{24}$/i.test(id)) throw new InputError('Không tìm thấy video.', 404);
  const movie: any = await MovieModel.findOne({ _id: id, userId }).lean();
  if (!movie) throw new InputError('Không tìm thấy video.', 404);
  return movie;
}
export async function GET(_: Request, { params }: C) {
  try {
    return Response.json(await owned((await params).id));
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(_: Request, { params }: C) {
  try {
    const { id } = await params;
    const m = await owned(id);
    if (m.status === 'processing') throw new InputError('Video đang được dựng.', 409);
    await MovieModel.deleteOne({ _id: id, userId: m.userId });
    await rm(moviePath(id), { force: true });
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
