import { apiOwner, failure, InputError } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MemoryModel, MovieModel } from '@/src/memory-models';
import { ratios, styles, Scene } from '@/lib/movie-types';
import { renderMovie, probeFfmpeg } from '@/lib/render-movie';
export const maxDuration = 300;
export async function GET() {
  try {
    const userId = await apiOwner();
    await connectMongo();
    return Response.json(await MovieModel.find({ userId }).sort({ createdAt: -1 }).lean());
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    const userId = await apiOwner();
    await connectMongo();
    const form = await req.formData();
    let b;
    try {
      b = JSON.parse(String(form.get('movie')));
    } catch {
      throw new InputError('Dữ liệu video không hợp lệ.');
    }
    if (!Array.isArray(b.scenes) || !b.scenes.length || b.scenes.length > 60)
      throw new InputError('Video cần từ 1 đến 60 cảnh.');
    const ids = Array.from(new Set(b.scenes.map((s) => s.memoryId)));
    if (ids.some((id) => typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)))
      throw new InputError('Kỷ niệm không hợp lệ.');
    const memories = await MemoryModel.find({ userId, _id: { $in: ids } }).lean();
    const map = new Map(memories.map((m) => [String(m._id), m]));
    const scenes: Scene[] = b.scenes.map((s) => {
      const m = map.get(s.memoryId);
      if (!m || (s.photoId && !m.photos.some((p) => p.id === s.photoId)))
        throw new InputError('Ảnh hoặc kỷ niệm không thuộc tài khoản.', 403);
      if (!Number.isInteger(s.seconds) || s.seconds < 2 || s.seconds > 15)
        throw new InputError('Mỗi cảnh dài 2–15 giây.');
      return {
        memoryId: s.memoryId,
        photoId: s.photoId || undefined,
        caption: String(s.caption || '').slice(0, 200),
        seconds: s.seconds,
      };
    });
    const duration = scenes.reduce((a, s) => a + s.seconds, 0);
    if (duration > 300) throw new InputError('Video tối đa 5 phút.');
    const music = form.get('music');
    if (music instanceof File && music.size > 20 * 1024 * 1024)
      throw new InputError('Nhạc nền tối đa 20 MB.');
    await probeFfmpeg();
    const voice = ['male', 'female'].includes(b.voice) ? b.voice : 'none';
    if (voice !== 'none' && !process.env.OPENAI_API_KEY)
      throw new InputError('Cần OPENAI_API_KEY cho giọng đọc.', 503);
    const ratio = ratios.includes(b.ratio) ? b.ratio : '16:9';
    const movie = await MovieModel.create({
      userId,
      title: String(b.title || 'Our Story').slice(0, 120),
      scenes,
      ratio,
      style: styles.includes(b.style) ? b.style : 'Romantic',
      status: 'processing',
      progress: 0,
      duration,
    });
    await renderMovie(
      String(movie._id),
      scenes,
      ratio,
      b.quality === 1080 ? 1080 : 720,
      voice,
      b.subtitles !== false,
      music instanceof File && music.size ? Buffer.from(await music.arrayBuffer()) : undefined,
    );
    return Response.json(await MovieModel.findById(movie._id).lean(), { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
