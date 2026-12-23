'use client';
import { useEffect, useState, useRef, FormEvent } from 'react';
import { Memory, Photo, photoUrl } from '@/lib/memory-types';
export default function MemoryEditor({
  memory,
  onClose,
  onSaved,
}: {
  memory?: Memory;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(memory?.date || {}),
    [content, setContent] = useState(memory?.content || ''),
    [kept, setKept] = useState<Photo[]>(memory?.photos || []),
    [files, setFiles] = useState<{ file: File; url: string }[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [busy, onClose]);
  const fileRef = useRef(files);
  fileRef.current = files;
  useEffect(
    () => () => {
      fileRef.current.forEach((x) => URL.revokeObjectURL(x.url));
    },
    [],
  );
  function add(list: FileList | null) {
    if (!list) return;
    const next = Array.from(list);
    if (kept.length + files.length + next.length > 30) {
      setError('Tối đa 30 ảnh.');
      return;
    }
    setFiles((prev) => [
      ...prev,
      ...next.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  }
  function close() {
    files.forEach((x) => URL.revokeObjectURL(x.url));
    onClose();
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = new FormData();
      data.set('date', JSON.stringify(date));
      data.set('content', content);
      data.set('retain', JSON.stringify(kept.map((p) => p.id)));
      files.forEach((x) => data.append('photos', x.file));
      const res = await fetch(memory ? '/api/memories/' + memory._id : '/api/memories', {
        method: memory ? 'PATCH' : 'POST',
        body: data,
      });
      if (!res.ok) throw Error((await res.json()).error);
      files.forEach((x) => URL.revokeObjectURL(x.url));
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="overlay" onClick={() => !busy && close()}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Kỷ niệm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">CHUYỆN CỦA CHÚNG MÌNH</p>
            <h2>{memory ? 'Sửa kỷ niệm' : 'Lưu một khoảnh khắc'}</h2>
          </div>
          <button className="icon-button" onClick={close} disabled={busy} aria-label="Đóng">
            ×
          </button>
        </div>
        <form onSubmit={save}>
          <label
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              add(e.dataTransfer.files);
            }}
          >
            <span className="upload-icon">＋</span>
            <strong>Thêm ảnh hoặc kéo thả vào đây</strong>
            <small>JPEG, PNG, WebP · tối đa 20 MB/ảnh</small>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => {
                add(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <div className="thumb-grid">
            {kept.map((p, i) => (
              <div key={p.id}>
                <img src={photoUrl(p.id, 'thumb')} alt="Ảnh kỷ niệm" />
                <button
                  type="button"
                  onClick={() => setKept(kept.filter((x) => x.id !== p.id))}
                  aria-label="Xóa ảnh"
                >
                  ×
                </button>
                {i > 0 && (
                  <button
                    className="move"
                    type="button"
                    onClick={() =>
                      setKept((a) => a.map((x, j) => (j === i - 1 ? a[i] : j === i ? a[i - 1] : x)))
                    }
                  >
                    ←
                  </button>
                )}
              </div>
            ))}
            {files.map((x, i) => (
              <div key={x.url}>
                <img src={x.url} alt="Ảnh mới" />
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(x.url);
                    setFiles(files.filter((y) => y.url !== x.url));
                  }}
                  aria-label="Xóa ảnh"
                >
                  ×
                </button>
                {i > 0 && (
                  <button
                    className="move"
                    type="button"
                    onClick={() =>
                      setFiles((a) =>
                        a.map((x, j) => (j === i - 1 ? a[i] : j === i ? a[i - 1] : x)),
                      )
                    }
                  >
                    ←
                  </button>
                )}
              </div>
            ))}
          </div>
          <label>
            Thời gian <small>(có thể để trống)</small>
          </label>
          <div className="date-fields">
            {(['day', 'month', 'year'] as const).map((k, i) => (
              <label key={k}>
                {['Ngày', 'Tháng', 'Năm'][i]}
                <input
                  type="number"
                  min={1}
                  max={[31, 12, 9999][i]}
                  value={date[k] ?? ''}
                  placeholder={['DD', 'MM', 'YYYY'][i]}
                  onChange={(e) =>
                    setDate({ ...date, [k]: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
              </label>
            ))}
          </div>
          <label>
            Câu chuyện
            <textarea
              rows={4}
              maxLength={20000}
              placeholder="Hôm đó, chúng mình…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <div className="modal-actions">
            <button className="button secondary" type="button" disabled={busy} onClick={close}>
              Hủy
            </button>
            <button className="button" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu kỷ niệm'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
