import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/session';
export default async function History() {
  await requireOwner();
  redirect('/movie#history');
}
