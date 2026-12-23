import { requireAccount } from '@/lib/session';
import { isAdmin } from '@/lib/access';

import Header from '@/components/Header';
import { connectMongo } from '@/src/models';
import { PhotoStorage } from '@/src/photo-storage-model';
import { driveConfigured, driveEnabled } from '@/lib/google-drive-storage';

export default async function Settings() {
  const account = await requireAccount();
  const userId = account.id;

  await connectMongo();
  const [pending, cleanup, synced, retrying] = await Promise.all([
    PhotoStorage.countDocuments({ userId, deleteRequested: false, status: 'pending' }),
    PhotoStorage.countDocuments({ userId, deleteRequested: false, status: 'cleanup' }),
    PhotoStorage.countDocuments({ userId, deleteRequested: false, status: 'synced' }),
    PhotoStorage.countDocuments({
      userId,
      deleteRequested: false,
      status: { $in: ['pending', 'cleanup'] },
      attempts: { $gt: 0 },
    }),
  ]);
  const configured = driveConfigured();
  return (
    <>
      <Header page="settings" isAdmin={isAdmin(account)} />
      <main className="studio">
        <div className="studio-intro">
          <p className="eyebrow">OUR STORY</p>
          <h1>
            Tài khoản của bạn<span>.</span>
          </h1>
        </div>
        <section className="panel">
          <h2>Thông tin tài khoản</h2>
          <p>
            <strong>Tên</strong> {account.name}
          </p>
          <p>
            <strong>Email</strong> {account.email}
          </p>
          <p className="muted">Kỷ niệm, ảnh và video được lưu riêng theo tài khoản này.</p>
        </section>
        <section className="panel">
          <h2>Lưu trữ ảnh</h2>
          <p>
            <strong>
              {driveEnabled() ? 'Google Drive + bộ nhớ tạm trên máy chủ' : 'Lưu trữ local'}
            </strong>
          </p>
          {!configured && driveEnabled() && (
            <p className="error">
              Chưa cấu hình Google Drive. Ảnh đang được giữ an toàn trên máy chủ và sẽ đồng bộ sau
              khi cấu hình.
            </p>
          )}
          <p>
            Đã lưu Drive và xóa local: <strong>{synced}</strong>
          </p>
          <p>
            Đang chờ chuyển lên Drive: <strong>{pending}</strong>
          </p>
          <p>
            Đã lên Drive, chờ dọn local: <strong>{cleanup}</strong>
          </p>
          {retrying > 0 && <p className="muted">Có {retrying} ảnh đang chờ thử lại.</p>}
          <p className="muted">Video MP4 vẫn được lưu trên máy chủ.</p>
        </section>
      </main>
    </>
  );
}
