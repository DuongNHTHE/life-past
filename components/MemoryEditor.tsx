"use client";
import { useEffect, useState, useRef, FormEvent } from "react";
import { Memory, Photo, dateLabel, photoUrl } from "@/lib/memory-types";
import {
  buildMemoryForm,
  MAX_PHOTOS_PER_MEMORY,
  validatePhotoBatch,
} from "@/lib/photo-upload";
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
    [content, setContent] = useState(memory?.content || ""),
    [kept, setKept] = useState<Photo[]>(memory?.photos || []),
    [files, setFiles] = useState<{ file: File; url: string }[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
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
    if (!list || busy) return;
    const next = Array.from(list);
    try {
      validatePhotoBatch(
        [...files.map((entry) => entry.file), ...next],
        kept.length,
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể thêm ảnh.");
      return;
    }
    setError("");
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
    setError("");
    try {
      const selectedFiles = files.map((entry) => entry.file);
      validatePhotoBatch(selectedFiles, kept.length);
      const data = buildMemoryForm(
        date,
        content,
        kept.map((p) => p.id),
        selectedFiles,
      );
      const res = await fetch(
        memory ? "/api/memories/" + memory._id : "/api/memories",
        {
          method: memory ? "PATCH" : "POST",
          body: data,
        },
      );
      if (res.status === 413)
        throw Error("Tổng dung lượng ảnh vượt giới hạn tải lên. Hãy chọn ít ảnh hơn hoặc giảm dung lượng ảnh.");
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        throw Error(result?.error || "Không thể lưu kỷ niệm. Vui lòng thử lại.");
      }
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
            <h2>{memory ? "Sửa kỷ niệm" : "Lưu một khoảnh khắc"}</h2>
          </div>
          <button
            className="icon-button"
            onClick={close}
            disabled={busy}
            aria-label="Đóng"
          >
            ×
          </button>
        </div>
        <form onSubmit={save}>
          <label>
            Ngày tháng năm dùng chung <small>(không bắt buộc)</small>
          </label>
          <div className="date-fields">
            {(["day", "month", "year"] as const).map((k, i) => (
              <label key={k}>
                {["Ngày", "Tháng", "Năm"][i]}
                <input
                  type="number"
                  disabled={busy}
                  min={1}
                  max={[31, 12, 9999][i]}
                  value={date[k] ?? ""}
                  placeholder={["DD", "MM", "YYYY"][i]}
                  onChange={(e) =>
                    setDate({
                      ...date,
                      [k]: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              add(e.dataTransfer.files);
            }}
          >
            <span className="upload-icon">＋</span>
            <strong>Chọn nhiều ảnh hoặc kéo thả cả nhóm ảnh vào đây</strong>
            <small>
              JPEG, PNG, WebP · tối đa 30 ảnh, 20 MB/ảnh, 100 MB/lần lưu
            </small>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy}
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <div className="upload-summary" aria-live="polite">
            <strong>
              {kept.length + files.length}/{MAX_PHOTOS_PER_MEMORY} ảnh
            </strong>
            <span>
              {files.length > 0
                ? files.length +
                " ảnh mới · " +
                (
                  files.reduce((n, entry) => n + entry.file.size, 0) /
                  1024 /
                  1024
                ).toFixed(1) +
                " MB"
                : "Chưa chọn ảnh mới"}
            </span>
            <small>
              Tất cả ảnh trong kỷ niệm này dùng chung thời gian:{" "}
              {dateLabel(date)}
            </small>
          </div>
          <div className="thumb-grid">
            {kept.map((p, i) => (
              <div key={p.id}>
                <img src={photoUrl(p.id, "thumb")} alt="Ảnh kỷ niệm" />
                <button
                  type="button"
                  onClick={() => setKept(kept.filter((x) => x.id !== p.id))}
                  aria-label="Xóa ảnh"
                  disabled={busy}
                >
                  ×
                </button>
                {i > 0 && (
                  <button
                    className="move"
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      setKept((a) =>
                        a.map((x, j) =>
                          j === i - 1 ? a[i] : j === i ? a[i - 1] : x,
                        ),
                      )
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
                  disabled={busy}
                >
                  ×
                </button>
                {i > 0 && (
                  <button
                    className="move"
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      setFiles((a) =>
                        a.map((x, j) =>
                          j === i - 1 ? a[i] : j === i ? a[i - 1] : x,
                        ),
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
            Câu chuyện
            <textarea
              rows={4}
              disabled={busy}
              maxLength={20000}
              placeholder="Hôm đó, chúng mình…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <div className="modal-actions">
            <button
              className="button secondary"
              type="button"
              disabled={busy}
              onClick={close}
            >
              Hủy
            </button>
            <button className="button" disabled={busy}>
              {busy
                ? "Đang lưu…"
                : files.length
                  ? "Lưu " + files.length + " ảnh"
                  : "Lưu kỷ niệm"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
