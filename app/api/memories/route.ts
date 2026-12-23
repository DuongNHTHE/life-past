import { apiOwner, failure } from '@/lib/session';
import { connectMongo } from '@/src/models';
import { MemoryModel } from '@/src/memory-models';
import { writeMemory } from '@/lib/memories';
export async function GET() {
  try {
    const userId = await apiOwner();
    await connectMongo();
    return Response.json(await MemoryModel.find({ userId }).sort({ createdAt: 1 }).lean());
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    return Response.json(await writeMemory(request, await apiOwner()), { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
