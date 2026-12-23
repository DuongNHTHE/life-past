import { requireAdmin } from "@/lib/session";
import Header from "@/components/Header";
import StorageHealth from "@/components/StorageHealth";

export default async function Page() {
  await requireAdmin();
  return (
    <>
      <Header page="storage" isAdmin />
      <main className="studio">
        <div className="studio-intro">
          <h1>
            Quản lý lưu trữ<span>.</span>
          </h1>
          <p>Giám sát Google Drive và quá trình chuyển ảnh từ máy chủ.</p>
        </div>
        <StorageHealth />
      </main>
    </>
  );
}
