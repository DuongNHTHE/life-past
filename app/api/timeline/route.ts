import { apiOwner, failure, InputError } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MemoryModel } from '@/src/memory-models';
import { sortMemories } from '@/lib/memory-types';
export async function GET(req: Request) {
  try {
    const userId = await apiOwner();
    const search = new URL(req.url).searchParams;
    const from = search.get('fromYear'),
      to = search.get('toYear');
    const year: Record<string, number> = {};
    for (const [input, operator] of [
      [from, '$gte'],
      [to, '$lte'],
    ])
      if (input !== null) {
        const n = Number(input);
        if (!Number.isInteger(n) || n < 1 || n > 9999) throw new InputError('Năm không hợp lệ.');
        year[operator] = n;
      }
    if (from && to && Number(from) > Number(to)) throw new InputError('Khoảng năm không hợp lệ.');
    await connectMongo();
    const filter = Object.keys(year).length ? { userId, 'date.year': year } : { userId };
    const records = await MemoryModel.find(filter).lean();
    return Response.json(sortMemories(JSON.parse(JSON.stringify(records))));
  } catch (e) {
    return failure(e);
  }
}
