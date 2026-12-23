import { currentAccount } from '@/lib/session';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/next-auth';
import { canAccess, accessStatus } from '@/lib/access';
import { redirect } from 'next/navigation';
import PendingAccess from '@/components/PendingAccess';
export default async function Page() {
  if (!(await getServerSession(authOptions))) redirect('/login');
  const account = await currentAccount();
  if (canAccess(account)) redirect('/timeline');
  return (
    <PendingAccess status={account ? accessStatus(account) : 'missing'} name={account?.name} />
  );
}
