import { apiOwner, failure, InputError } from '@/lib/session';
import { ownedMemory, writeMemory } from '@/lib/memories';
import { MemoryModel } from '@/src/memory-models';
import { deleteStoredPhoto } from '@/lib/photo-sync';
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, { params }: Context) {
  try {
    return Response.json(await ownedMemory(await apiOwner(), (await params).id));
  } catch (e) {
    return failure(e);
  }
}
export async function PATCH(req: Request, { params }: Context) {
  try {
    return Response.json(await writeMemory(req, await apiOwner(), (await params).id));
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(_: Request, { params }: Context) {
  try {
    const userId = await apiOwner(),
      { id } = await params;
    await ownedMemory(userId, id);
    const record = await MemoryModel.findOneAndDelete({ _id: id, userId });
    if (!record) throw new InputError('Không tìm thấy kỷ niệm.', 404);
    await Promise.allSettled(record.photos.map((p) => deleteStoredPhoto(p.id)));
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
