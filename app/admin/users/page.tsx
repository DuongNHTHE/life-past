import { requireAdmin } from '@/lib/session';
import Header from '@/components/Header';
import UserApproval from '@/components/UserApproval';
export default async function Page() {
  await requireAdmin();
  return (
    <>
      <Header page="admin" isAdmin />
      <main className="studio">
        <div className="studio-intro">
          <p className="eyebrow">QUẢN TRỊ</p>
          <h1>
            Quyền truy cập<span>.</span>
          </h1>
          <p>Duyệt hoặc thu hồi quyền xem và tải lên kỷ niệm.</p>
        </div>
        <UserApproval />
      </main>
    </>
  );
}
