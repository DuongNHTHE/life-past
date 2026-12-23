export type AccessStatus = 'pending' | 'approved' | 'revoked';
export type AccessAccount = {
  id: string;
  name: string;
  email: string;
  role: string;
  accessStatus?: string;
};
export function accessStatus(account: { role?: string; accessStatus?: string }): AccessStatus {
  if (account.role === 'ADMIN') return 'approved';
  if (account.accessStatus === 'approved' || account.accessStatus === 'revoked')
    return account.accessStatus;
  return 'pending';
}
export function isAdmin(account: { role?: string } | null | undefined) {
  return account?.role === 'ADMIN';
}
export function canAccess(account: { role?: string; accessStatus?: string } | null | undefined) {
  return !!account && accessStatus(account) === 'approved';
}
export function accessTarget(account: AccessAccount | null) {
  return canAccess(account) ? '/timeline' : '/pending';
}
