import {requireOwner} from '@/lib/session';
import MovieStudio from '@/components/MovieStudio';
export default async function Page(){await requireOwner();return <MovieStudio/>}
