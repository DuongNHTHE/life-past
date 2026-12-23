import { requireAccount } from '@/lib/session';
import { isAdmin } from '@/lib/access';
import MovieStudio from '@/components/MovieStudio';
export default async function Page() {
  const account = await requireAccount();
  return <MovieStudio isAdmin={isAdmin(account)} />;
}
