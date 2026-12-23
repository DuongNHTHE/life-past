import { apiAdmin, failure } from '@/lib/session';
import { connectMongo, User } from '@/src/models';
import { accessStatus, isAdmin } from '@/lib/access';
type UserRecord = {
  _id: unknown;
  name?: string;
  email?: string;
  username?: string;
  role?: string;
  accessStatus?: string;
  createdAt?: Date;
  accessGrantedAt?: Date;
  accessRevokedAt?: Date;
};
export async function GET() {
  try {
    await apiAdmin();
    await connectMongo();
    const records = await User.find()
      .select('name email username role accessStatus accessGrantedAt accessRevokedAt createdAt')
      .sort({ createdAt: -1 })
      .lean<UserRecord[]>();
    return Response.json(
      records.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        username: u.username,
        role: isAdmin(u) ? 'ADMIN' : 'USER',
        accessStatus: accessStatus(u),
        createdAt: u.createdAt,
        accessGrantedAt: u.accessGrantedAt,
        accessRevokedAt: u.accessRevokedAt,
      })),
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return failure(e);
  }
}
