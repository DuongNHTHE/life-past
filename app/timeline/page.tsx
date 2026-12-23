import {requireOwner} from '@/lib/session';
import Timeline from '@/components/Timeline';
export default async function Page(){await requireOwner();return <Timeline/>}
