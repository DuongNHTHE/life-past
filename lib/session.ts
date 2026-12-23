import { getServerSession } from 'next-auth';
import { authOptions } from './next-auth';
import { redirect } from 'next/navigation';
import { connectMongo, User } from '@/src/models';
import { accessStatus, canAccess, isAdmin, type AccessAccount } from './access';

export async function ownerId() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string })?.id || null;
}
async function accountForId(id: string | null): Promise<AccessAccount | null> {
  if (!id || !/^[a-f\d]{24}$/i.test(id)) return null;
  await connectMongo();
  const user: any = await User.findById(id).select('name email role accessStatus').lean();
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    accessStatus: accessStatus(user),
  };
}
export async function currentAccount() {
  return accountForId(await ownerId());
}
// Read the current database record for every protected request. JWT role or
// approval claims cannot keep access after an administrator revokes it.
export async function requireAccount() {
  const session = await getServerSession(authOptions);
  if (!session) redirect('/login');
  const id = (session.user as { id?: string })?.id || null;
  const account = await accountForId(id);
  if (!account || !canAccess(account)) redirect('/pending');
  return account;
}
export async function requireOwner() {
  return (await requireAccount()).id;
}
export async function requireAdmin() {
  const account = await requireAccount();
  if (!isAdmin(account)) redirect('/timeline');
  return account;
}

export class InputError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function failure(error: unknown) {
  const message =
    error instanceof InputError ? error.message : 'Không thể xử lý yêu cầu. Vui lòng thử lại.';
  if (!(error instanceof InputError)) console.error(error);
  return Response.json(
    { error: message },
    {
      status: error instanceof InputError ? error.status : 500,
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
export async function apiAccount() {
  const id = await ownerId();
  if (!id) throw new InputError('Bạn cần đăng nhập.', 401);
  const account = await accountForId(id);
  if (!account) throw new InputError('Tài khoản không còn tồn tại.', 401);
  return account;
}
export async function apiOwner() {
  const account = await apiAccount();
  if (!canAccess(account))
    throw new InputError('Tài khoản chưa được cấp quyền hoặc đã bị thu hồi quyền.', 403);
  return account.id;
}
export async function apiAdmin() {
  const account = await apiAccount();
  if (!isAdmin(account))
    throw new InputError('Chỉ quản trị viên có quyền thực hiện thao tác này.', 403);
  return account;
}
