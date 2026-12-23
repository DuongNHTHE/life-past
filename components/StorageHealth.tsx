"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StorageHealth as Health } from "@/lib/storage-health";

const reasons: Record<string, string> = {
  credentials_missing: "Thiếu cấu hình kết nối Google Drive.",
  oauth_failed:
    "Không lấy được Access Token. Kiểm tra thông tin OAuth và Refresh Token.",
  network_failed: "Không kết nối được Google Drive. Kiểm tra mạng và thử lại.",
  folder_inaccessible:
    "Không truy cập được thư mục. Kiểm tra ID và quyền Drive.",
  folder_invalid: "Thư mục sai loại hoặc đã bị chuyển vào thùng rác.",
  folder_readonly: "Tài khoản không có quyền thêm tệp vào thư mục.",
  drive_failed: "Google Drive chưa phản hồi hợp lệ.",
  quota_full: "Dung lượng tài khoản đã hết.",
  quota_low: "Tài khoản đã sử dụng ít nhất 90% dung lượng.",
  quota_unavailable: "Truy cập được thư mục, chưa lấy được dung lượng.",
  connected: "Xác thực thành công, thư mục cho phép thêm tệp.",
};
const stages: Record<string, string> = {
  pending: "Đang chờ tải lên",
  cleanup: "Đang chờ dọn local",
  deleting: "Đang chờ xóa",
  synced: "Đã đồng bộ",
};
const categories: Record<string, string> = {
  oauth: "Xác thực OAuth",
  permission: "Quyền truy cập / giới hạn Drive",
  temporary: "Mạng hoặc giới hạn API",
  verification: "Xác minh dữ liệu",
  local_missing: "Không tìm thấy tệp local",
  other: "Lỗi xử lý đồng bộ",
};
const statusLabels = {
  healthy: "Kết nối tốt",
  warning: "Cần lưu ý",
  error: "Có lỗi",
  unconfigured: "Chưa cấu hình",
};
function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "Chưa có";
}
function formatBytes(value: number | null) {
  if (value === null) return "Không có giới hạn được báo";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = value
    ? Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)))
    : 0;
  return (
    (value / 1024 ** i).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) +
    " " +
    units[i]
  );
}
export default function StorageHealth() {
  const [data, setData] = useState<Health | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/storage", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.status === 401 || res.status === 403) {
        setData(null);
        throw Error("Bạn không còn quyền truy cập trang quản trị.");
      }
      if (!res.ok)
        throw Error("Không thể tải trạng thái lưu trữ. Vui lòng thử lại.");
      const next = await res.json();
      if (!controller.signal.aborted) setData(next);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Không thể kiểm tra.");
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60_000);
    return () => {
      clearInterval(timer);
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [load]);
  const q = data?.drive.quota;
  const usedPercent = q?.limit ? Math.min(100, (q.used / q.limit) * 100) : null;
  return (
    <div className="storage-health">
      <div className="section-heading">
        <div>
          <h2>Tình trạng hệ thống</h2>
          <small className="muted">
            {data
              ? "Cập nhật: " + formatDate(data.checkedAt)
              : "Tự cập nhật mỗi phút khi mở trang"}
          </small>
        </div>
        <button className="button secondary" onClick={load} disabled={loading}>
          {loading ? "Đang kiểm tra…" : "Làm mới"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
          {data ? " · Đang hiển thị dữ liệu lần kiểm tra trước." : ""}
        </p>
      )}
      {!data && !error && <p className="muted">Đang kiểm tra lưu trữ…</p>}
      {data && (
        <>
          <div className="storage-health-grid">
            <section className="panel storage-health-panel">
              <div className="section-heading">
                <h2>Google Drive</h2>
                <span
                  className={
                    "access-pill " +
                    {
                      healthy: "approved",
                      warning: "pending",
                      error: "revoked",
                      unconfigured: "pending",
                    }[data.drive.status]
                  }
                >
                  {statusLabels[data.drive.status]}
                </span>
              </div>
              <p>{reasons[data.drive.reason] || "Chưa rõ trạng thái."}</p>
              <dl className="storage-details">
                <dt>Chế độ lưu ảnh mới</dt>
                <dd>
                  {data.driver === "google_drive" ? "Google Drive" : "Local"}
                </dd>
                <dt>Kiểm tra Drive</dt>
                <dd>{formatDate(data.drive.checkedAt)}</dd>
                <dt>Đồng bộ gần nhất</dt>
                <dd>{formatDate(data.counts.lastSyncedAt)}</dd>
              </dl>
            </section>
            <section className="panel storage-health-panel">
              <h2>Dung lượng tài khoản</h2>
              {q ? (
                <>
                  <div className="storage-quota-value">
                    <strong>{formatBytes(q.used)}</strong>
                    <span className="muted"> / {formatBytes(q.limit)}</span>
                  </div>
                  {usedPercent !== null && (
                    <progress
                      className="storage-progress"
                      value={usedPercent}
                      max={100}
                      aria-label="Dung lượng đã sử dụng"
                    />
                  )}
                  <dl className="storage-details">
                    <dt>Còn lại</dt>
                    <dd>
                      {q.remaining === null
                        ? "Chưa xác định"
                        : formatBytes(q.remaining)}
                    </dd>
                  </dl>
                  <small className="muted">
                    {data.drive.sharedDrive
                      ? "Dung lượng tài khoản/đơn vị theo API, không phải quota riêng của Shared Drive."
                      : "Dung lượng Google báo cho tài khoản/đơn vị, không riêng thư mục kỷ niệm."}
                  </small>
                </>
              ) : (
                <p className="muted">Chưa lấy được thông tin dung lượng.</p>
              )}
            </section>
          </div>
          <section className="panel storage-health-panel">
            <h2>Hàng đợi đồng bộ ảnh</h2>
            <div className="storage-stat-grid">
              {(
                [
                  ["Tổng bản ghi", data.counts.total],
                  ["Chờ tải lên", data.counts.pending],
                  ["Chờ dọn local", data.counts.cleanup],
                  ["Đã đồng bộ", data.counts.synced],
                  ["Chờ xóa", data.counts.deleting],
                  ["Job đang lỗi", data.counts.failed],
                ] as const
              ).map(([label, count]) => (
                <div className="storage-stat" key={label}>
                  <small>{label}</small>
                  <strong>{count.toLocaleString("vi-VN")}</strong>
                </div>
              ))}
            </div>
            <small className="muted">
              Thống kê bản ghi Google Drive; không gồm ảnh chỉ lưu local. Job
              lỗi có thể nằm trong các nhóm chờ.
            </small>
          </section>
          <section className="panel storage-health-panel">
            <h2>Lỗi đồng bộ gần đây</h2>
            {data.errors.length ? (
              <div className="approval-table-wrap">
                <table className="approval-table">
                  <thead>
                    <tr>
                      <th>Giai đoạn</th>
                      <th>Nhóm lỗi</th>
                      <th>Số lần thử</th>
                      <th>Cập nhật</th>
                      <th>Lịch thử lại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.errors.map(
                      (row: Health["errors"][number], i: number) => (
                        <tr key={i}>
                          <td>{stages[row.stage] || "Đồng bộ"}</td>
                          <td>{categories[row.category] || "Khác"}</td>
                          <td>{row.attempts}</td>
                          <td>{formatDate(row.updatedAt)}</td>
                          <td>{formatDate(row.nextAttemptAt)}</td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">Không có job lỗi đang chờ thử lại.</p>
            )}
            <small className="muted">
              Tối đa 10 job lỗi đang tồn tại. Hệ thống tự thử lại và giữ ảnh
              local cho đến khi xác minh lưu trữ thành công.
            </small>
          </section>
        </>
      )}
    </div>
  );
}
