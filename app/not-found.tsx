import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="empty">
      <h1>Trang này không còn tồn tại.</h1>
      <Link className="button" href="/">
        Về Our Story
      </Link>
    </main>
  );
}
