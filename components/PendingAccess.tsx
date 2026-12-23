'use client';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useEffect, useState } from 'react';

export default function PendingAccess({ status, name }: { status: string; name?: string }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (status === 'missing') return;
    const t = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(t);
  }, [status, router]);
  function refresh() {
    setChecking(true);
    router.refresh();
    setTimeout(() => setChecking(false), 800);
  }
  return (
    <main className="login-wrap">
      <section className="login-panel">
        <span className="brand">♡ our story.</span>
        <div className="eyebrow">QUYỀN TRUY CẬP</div>
        <h1>
          {status === 'revoked'
            ? 'Quyền đã bị thu hồi'
            : status === 'missing'
              ? 'Tài khoản không còn tồn tại'
              : 'Chờ admin cấp quyền'}
        </h1>
        {name && <p>Xin chào, {name}.</p>}
        <p>
          {status === 'revoked'
            ? 'Vui lòng liên hệ admin để được cấp lại quyền.'
            : status === 'missing'
              ? 'Vui lòng đăng xuất và đăng nhập với tài khoản hợp lệ.'
              : 'Tài khoản của bạn đã được tạo. Sau khi admin duyệt, bạn có thể xem và tải ảnh kỷ niệm lên.'}
        </p>
        {status !== 'missing' && (
          <button className="button" disabled={checking} onClick={refresh}>
            {checking ? 'Đang kiểm tra…' : 'Kiểm tra quyền truy cập'}
          </button>
        )}
        {status !== 'missing' && <small>Tự kiểm tra lại mỗi 10 giây.</small>}
        <button className="button secondary" onClick={() => signOut({ callbackUrl: '/login' })}>
          Đăng xuất
        </button>
      </section>
    </main>
  );
}
