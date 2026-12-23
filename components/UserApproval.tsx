'use client';
import { useEffect, useState, useCallback } from 'react';
type User = {
  id: string;
  name: string;
  email: string;
  username?: string;
  role: string;
  accessStatus: string;
  createdAt?: string;
  accessGrantedAt?: string;
  accessRevokedAt?: string;
};
const LABEL = { pending: 'Chờ duyệt', approved: 'Đã cấp quyền', revoked: 'Đã thu hồi' };
export default function UserApproval() {
  const [users, setUsers] = useState<User[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [filter, setFilter] = useState('all'),
    [query, setQuery] = useState(''),
    [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setUsers(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function change(u: User, action: 'approve' | 'revoke') {
    if (!confirm((action === 'approve' ? 'Cấp quyền cho ' : 'Thu hồi quyền của ') + u.email + '?'))
      return;
    setBusy(u.id);
    setError('');
    try {
      const r = await fetch('/api/admin/users/' + u.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setUsers((list) => list.map((row) => (row.id === u.id ? { ...row, ...data } : row)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không cập nhật được quyền.');
    } finally {
      setBusy(null);
    }
  }
  const filtered = users.filter(
    (u) =>
      (filter === 'all' ||
        (filter === 'admin'
          ? u.role === 'ADMIN'
          : u.role !== 'ADMIN' && u.accessStatus === filter)) &&
      [u.name, u.email, u.username].some((v) =>
        String(v || '')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
  );
  return (
    <section className="panel">
      <div className="section-heading">
        <h2>Tài khoản</h2>
        <button className="button secondary" disabled={loading || !!busy} onClick={load}>
          Làm mới
        </button>
      </div>
      <div className="approval-stats">
        {(['pending', 'approved', 'revoked'] as const).map((s) => (
          <button
            key={s}
            className={'style-option ' + (filter === s ? 'chosen' : '')}
            onClick={() => setFilter(filter === s ? 'all' : s)}
          >
            <strong>
              {users.filter((u) => u.role !== 'ADMIN' && u.accessStatus === s).length}
            </strong>
            <small>{LABEL[s]}</small>
          </button>
        ))}
      </div>
      <div className="approval-filters">
        <label>
          Tìm tài khoản
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tên, username hoặc email"
          />
        </label>
        <label>
          Trạng thái
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Tất cả</option>
            <option value="pending">Chờ duyệt</option>
            <option value="approved">Đã cấp quyền</option>
            <option value="revoked">Đã thu hồi</option>
            <option value="admin">Admin</option>
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading ? (
        <p className="muted">Đang tải tài khoản…</p>
      ) : filtered.length === 0 ? (
        <p className="muted">Không có tài khoản phù hợp.</p>
      ) : (
        <div className="approval-table-wrap">
          <table className="approval-table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Ngày đăng ký</th>
                <th>Quyền truy cập</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name || u.username || u.email}</strong>
                    <small>{u.email}</small>
                  </td>
                  <td>{u.createdAt ? new Date(u.createdAt).toLocaleDateString('vi-VN') : '—'}</td>
                  <td>
                    <span
                      className={'access-pill ' + (u.role === 'ADMIN' ? 'admin' : u.accessStatus)}
                    >
                      {u.role === 'ADMIN' ? 'Admin' : LABEL[u.accessStatus] || 'Chờ duyệt'}
                    </span>
                  </td>
                  <td>
                    {u.role === 'ADMIN' ? (
                      <span className="muted">Toàn quyền</span>
                    ) : u.accessStatus === 'approved' ? (
                      <button
                        disabled={!!busy}
                        className="button secondary"
                        onClick={() => change(u, 'revoke')}
                      >
                        {busy === u.id ? 'Đang lưu…' : 'Thu hồi'}
                      </button>
                    ) : (
                      <button
                        disabled={!!busy}
                        className="button"
                        onClick={() => change(u, 'approve')}
                      >
                        {busy === u.id ? 'Đang lưu…' : 'Cấp quyền'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
