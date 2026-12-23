import { apiOwner, failure, InputError } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MovieModel } from '@/src/memory-models';
import { moviePath } from '@/lib/storage';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await apiOwner(),
      { id } = await params;
    await connectMongo();
    if (
      !/^[a-f\d]{24}$/i.test(id) ||
      !(await MovieModel.exists({ _id: id, userId, status: 'completed' }))
    )
      throw new InputError('Không tìm thấy video.', 404);
    const path = moviePath(id),
      { size } = await stat(path),
      range = req.headers.get('range');
    let start = 0,
      end = size - 1;
    const headers: Record<string, string> = {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
    };
    if (range) {
      const m = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!m)
        return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), end) : end;
      if (start > end)
        return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
    }
    headers['Content-Length'] = String(end - start + 1);
    if (new URL(req.url).searchParams.has('download'))
      headers['Content-Disposition'] = 'attachment; filename="our-story.mp4"';
    return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, {
      status: range ? 206 : 200,
      headers,
    });
  } catch (e) {
    return failure(e);
  }
}
