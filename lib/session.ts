import {getServerSession} from 'next-auth';
import {authOptions} from './next-auth';
import {redirect} from 'next/navigation';
export async function ownerId(){const session=await getServerSession(authOptions);return (session?.user as {id?:string})?.id || null;}
export async function requireOwner(){const id=await ownerId();if(!id)redirect('/login');return id;}
export function failure(error:unknown){const message=error instanceof InputError?error.message:'Không thể xử lý yêu cầu. Vui lòng thử lại.';if(!(error instanceof InputError))console.error(error);return Response.json({error:message},{status:error instanceof InputError?error.status:500});}
export class InputError extends Error{constructor(message:string,public status=400){super(message)}}
export async function apiOwner(){const id=await ownerId();if(!id)throw new InputError('Bạn cần đăng nhập.',401);return id;}
