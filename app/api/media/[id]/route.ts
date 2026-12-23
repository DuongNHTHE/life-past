import { apiOwner, failure, InputError } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MemoryModel } from '@/src/memory-models';
import { readImage } from '@/lib/storage';
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await apiOwner(),
      { id } = await params;
    await connectMongo();
    const m: any = await MemoryModel.findOne({ userId, 'photos.id': id }).lean();
    const photo = m?.photos?.find((p) => p.id === id);
    if (!photo) throw new InputError('Không tìm thấy ảnh.', 404);
    const size = new URL(req.url).searchParams.get('size') || 'preview';
    const data = await readImage(id, size);
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': size === 'original' ? 'image/' + photo.format : 'image/webp',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return failure(e);
  }
}
