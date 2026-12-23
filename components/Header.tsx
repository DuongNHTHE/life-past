"use client";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function Header({
  page,
  onAdd,
  isAdmin = false,
}: {
  page: string;
  onAdd?: () => void;
  isAdmin?: boolean;
}) {
  const { data } = useSession();
  const router = useRouter();
  useEffect(() => {
    let active = true,
      busy = false;
    async function check() {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const r = await fetch("/api/auth/access", { cache: "no-store" });
        if (!active) return;
        if (r.status === 401) {
          window.location.replace("/pending");
          return;
        }
        if (!r.ok) return;
        const account = await r.json();
        if (!active) return;
        if (!account.canAccess) {
          window.location.replace("/pending");
          return;
        }
        if (account.isAdmin !== isAdmin) router.refresh();
      } catch {
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    void check();
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [isAdmin, router]);
  return (
    <header className="header">
      <Link href="/timeline" className="brand">
        ♡ our story.
      </Link>
      <nav>
        <Link className={page === "timeline" ? "active" : ""} href="/timeline">
          Timeline
        </Link>
        <Link className={page === "movie" ? "active" : ""} href="/movie">
          AI Movie
        </Link>
        {isAdmin && (
          <>
            <Link
              className={page === "admin" ? "active" : ""}
              href="/admin/users"
            >
              Quản lý quyền
            </Link>
            <Link
              className={page === "storage" ? "active" : ""}
              href="/admin/storage"
            >
              Lưu trữ
            </Link>
          </>
        )}
      </nav>
      <div className="header-actions">
        {onAdd && (
          <button className="button" onClick={onAdd}>
            + Thêm kỷ niệm
          </button>
        )}
        <details className="account">
          <summary title={data?.user?.email || "Tài khoản"}>
            {data?.user?.name?.[0]?.toUpperCase() || "♡"}
          </summary>
          <div>
            <strong>{data?.user?.name || "Tài khoản"}</strong>
            <small>{data?.user?.email}</small>
            <Link href="/settings">Cài đặt tài khoản</Link>
            {isAdmin && <Link href="/admin/users">Quản lý quyền truy cập</Link>}
            {isAdmin && <Link href="/admin/storage">Quản lý lưu trữ</Link>}
            <button
              className="text-button"
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              Đăng xuất
            </button>
          </div>
        </details>
      </div>
    </header>
  );
}
