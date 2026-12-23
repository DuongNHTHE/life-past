import { requireAccount } from '@/lib/session';
import { isAdmin } from '@/lib/access';
import Timeline from '@/components/Timeline';
export default async function Page() {
  const account = await requireAccount();
  return <Timeline isAdmin={isAdmin(account)} />;
}
