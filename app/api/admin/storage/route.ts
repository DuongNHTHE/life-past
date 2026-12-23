import { apiAdmin, failure } from "@/lib/session";
import { getStorageHealth } from "@/lib/storage-health";

export async function GET() {
  try {
    await apiAdmin();
    return Response.json(await getStorageHealth(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
