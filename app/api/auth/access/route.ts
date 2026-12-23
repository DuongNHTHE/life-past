import { apiAccount, failure } from '@/lib/session';
import { canAccess, isAdmin, accessStatus } from '@/lib/access';
export async function GET() {
  try {
    const account = await apiAccount();
    return Response.json(
      {
        canAccess: canAccess(account),
        isAdmin: isAdmin(account),
        accessStatus: accessStatus(account),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return failure(e);
  }
}
