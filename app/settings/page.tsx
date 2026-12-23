import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/next-auth';
import {redirect} from 'next/navigation';
import Header from '@/components/Header';
export default async function Settings(){const session=await getServerSession(authOptions);if(!session?.user)redirect('/login');return <><Header page="settings"/><main className="studio"><div className="studio-intro"><p className="eyebrow">OUR STORY</p><h1>Tài khoản của bạn<span>.</span></h1></div><section className="panel"><h2>Thông tin tài khoản</h2><p><strong>Tên</strong> {session.user.name}</p><p><strong>Email</strong> {session.user.email}</p><p className="muted">Kỷ niệm, ảnh và video được lưu riêng theo tài khoản này.</p></section></main></>}
