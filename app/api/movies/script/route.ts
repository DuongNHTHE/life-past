import { apiOwner, failure, InputError } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MemoryModel } from '@/src/memory-models';
import { createStory } from '@/lib/story-ai';
import { styles } from '@/lib/movie-types';
export async function POST(req: Request) {
  try {
    const userId = await apiOwner(),
      b = await req.json();
    if (
      !Array.isArray(b.memoryIds) ||
      !b.memoryIds.length ||
      b.memoryIds.length > 50 ||
      b.memoryIds.some((id) => typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id))
    )
      throw new InputError('Chọn từ 1 đến 50 kỷ niệm.');
    await connectMongo();
    const memories = await MemoryModel.find({ userId, _id: { $in: b.memoryIds } }).lean();
    if (memories.length !== new Set(b.memoryIds).size)
      throw new InputError('Có kỷ niệm không tồn tại.', 404);
    return Response.json(
      await createStory(
        JSON.parse(JSON.stringify(memories)),
        styles.includes(b.style) ? b.style : 'Romantic',
        [30, 60, 180, 300].includes(b.duration) ? b.duration : 60,
        b.language === 'English' ? 'English' : 'Tiếng Việt',
      ),
    );
  } catch (e) {
    return failure(e);
  }
}
