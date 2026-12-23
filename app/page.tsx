import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/next-auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
export default async function Home() {
  if (await getServerSession(authOptions)) redirect('/timeline');
  return (
    <main className="landing">
      <nav>
        <span className="brand">♡ our story.</span>
        <Link className="button secondary" href="/login">
          Đăng nhập
        </Link>
      </nav>
      <section className="hero">
        <div>
          <p className="eyebrow">ALBUM KỶ NIỆM RIÊNG TƯ</p>
          <h1>
            Mỗi khoảnh khắc,
            <br />
            <em>một câu chuyện.</em>
          </h1>
          <p>
            Giữ lại những ngày bình thường và những ngày đặc biệt. Nhìn lại hành trình của hai bạn,
            rồi biến ký ức thành một thước phim.
          </p>
          <Link className="button" href="/login">
            Bắt đầu câu chuyện →
          </Link>
        </div>
        <div className="hero-art">
          <div className="paper photo-paper">
            <span>♡</span>
            <h2>
              Những ngày
              <br />
              có nhau.
            </h2>
            <small>EVERY LITTLE MOMENT</small>
          </div>
          <div className="paper note-paper">Hạnh phúc là những điều nhỏ bé, được nhớ mãi.</div>
        </div>
      </section>
      <footer>Our Story · Một nơi chỉ dành cho những kỷ niệm của bạn.</footer>
    </main>
  );
}
