'use client';
import { useState, useEffect, FormEvent } from 'react';
import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
export default function Login() {
    const { status } = useSession();
    const router = useRouter();
    const [register, setRegister] = useState(false);
    const [identifier, setIdentifier] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    useEffect(() => {
        if (status === 'authenticated') router.replace('/timeline');
    }, [status, router]);
    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setMessage('');
        try {
            if (register) {
                const res = await fetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: identifier, email, password }),
                });
                const data = await res.json();
                if (!res.ok) throw Error(data.message);
                setRegister(false);
                setIdentifier(email);
                setPassword('');
                setMessage('Đăng ký thành công. Hãy đăng nhập và chờ admin cấp quyền.');
            } else {
                const res = await signIn('credentials', { identifier, password, redirect: false });
                if (!res?.ok) throw Error('Email, tên đăng nhập hoặc mật khẩu chưa đúng.');
                router.replace('/timeline');
                router.refresh();
            }
        } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Đã xảy ra lỗi.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <main className="login-wrap">
            <section className="login-panel">
                <Link href="/" className="brand">
                    ♡ our story.
                </Link>
                <h1>{register ? 'Bắt đầu câu chuyện' : 'Chào mừng trở lại'}</h1>
                <p>Những kỷ niệm của riêng bạn.</p>
                <form onSubmit={submit}>
                    <label>
                        {register ? 'Tên đăng nhập' : 'Email hoặc tên đăng nhập'}
                        <input
                            required
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            autoComplete="username"
                        />
                    </label>
                    {register && (
                        <label>
                            Email
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </label>
                    )}
                    <label>
                        Mật khẩu
                        <input
                            type="password"
                            required
                            minLength={register ? 8 : undefined}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete={register ? 'new-password' : 'current-password'}
                        />
                    </label>
                    {message && <p role="status">{message}</p>}
                    <button disabled={busy} className="button">
                        {busy ? 'Đang xử lý…' : register ? 'Đăng ký' : 'Đăng nhập'}
                    </button>
                </form>
                {!register && (
                    <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => signIn('google', { callbackUrl: '/timeline' })}
                    >
                        Đăng nhập với Google
                    </button>
                )}
                <button
                    className="text-button"
                    onClick={() => {
                        setRegister(!register);
                        setMessage('');
                    }}
                >
                    {register ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
                </button>
            </section>
        </main>
    );
}
