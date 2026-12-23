import { apiAdmin, failure, InputError } from '@/lib/session';
import { connectMongo, User } from '@/src/models';
import { writeAuditLog } from '@/src/audit';
import { accessStatus } from '@/lib/access';
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await apiAdmin();
    const { id } = await params;
    if (!/^[a-f\d]{24}$/i.test(id)) throw new InputError('Tài khoản không hợp lệ.', 400);
    let body;
    try {
      body = await request.json();
    } catch {
      throw new InputError('Yêu cầu không hợp lệ.', 400);
    }
    if (body?.action !== 'approve' && body?.action !== 'revoke')
      throw new InputError('Chỉ hỗ trợ cấp hoặc thu hồi quyền.', 400);
    await connectMongo();
    const approved = body.action === 'approve';
    const update = approved
      ? {
          $set: {
            accessStatus: 'approved',
            accessGrantedAt: new Date(),
            accessGrantedBy: admin.id,
            updatedAt: new Date(),
          },
          $unset: { accessRevokedAt: 1, accessRevokedBy: 1 },
        }
      : {
          $set: {
            accessStatus: 'revoked',
            accessRevokedAt: new Date(),
            accessRevokedBy: admin.id,
            updatedAt: new Date(),
          },
        };
    const result: any = await User.findOneAndUpdate({ _id: id, role: { $ne: 'ADMIN' } }, update, {
      new: true,
    })
      .select('name email role accessStatus accessGrantedAt accessRevokedAt')
      .lean();
    if (!result)
      throw new InputError(
        'Không tìm thấy tài khoản hoặc không thể thay đổi quyền của quản trị viên.',
        404,
      );
    await writeAuditLog({
      action: approved ? 'ACCESS_APPROVED' : 'ACCESS_REVOKED',
      resource: 'USER_ACCESS',
      resourceId: id,
      actor: { userId: admin.id, email: admin.email, role: admin.role },
      request,
    });
    return Response.json(
      {
        id,
        accessStatus: accessStatus(result),
        accessGrantedAt: result.accessGrantedAt,
        accessRevokedAt: result.accessRevokedAt,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return failure(e);
  }
}
