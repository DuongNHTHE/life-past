'use client';
import { useState, useEffect, useCallback } from 'react';
import Header from './Header';
import { Memory, sortMemories, dateLabel, photoUrl } from '@/lib/memory-types';
import { Movie, Scene, ratios, styles } from '@/lib/movie-types';
export default function MovieStudio({ isAdmin = false }: { isAdmin?: boolean }) {
  const [items, setItems] = useState<Memory[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [history, setHistory] = useState<Movie[]>([]),
    [scenes, setScenes] = useState<Scene[]>([]),
    [title, setTitle] = useState('Câu chuyện của chúng mình'),
    [style, setStyle] = useState('Romantic'),
    [ratio, setRatio] = useState('16:9'),
    [duration, setDuration] = useState(60),
    [language, setLanguage] = useState('Tiếng Việt'),
    [voice, setVoice] = useState('none'),
    [quality, setQuality] = useState(720),
    [subtitles, setSubtitles] = useState(true),
    [music, setMusic] = useState<File | null>(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const r = await fetch('/api/movies');
    if (!r.ok) throw Error((await r.json()).error);
    setHistory(await r.json());
  }, []);
  useEffect(() => {
    fetch('/api/memories')
      .then(async (r) => {
        if (!r.ok) throw Error((await r.json()).error);
        const data = sortMemories(await r.json());
        setItems(data);
        setSelected(data.slice(0, 50).map((m) => m._id));
      })
      .catch((e) => setError(e.message));
    refresh().catch((e) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    if (!busy && !history.some((m) => m.status === 'processing')) return;
    const timer = setInterval(() => refresh().catch(() => {}), 2000);
    return () => clearInterval(timer);
  }, [history, busy, refresh]);
  async function generate() {
    setBusy('script');
    setError('');
    try {
      const r = await fetch('/api/movies/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memoryIds: selected, style, duration, language }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setTitle(data.title);
      setScenes(data.scenes);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }
  function manual() {
    setError('');
    const chosen = items.filter((m) => selected.includes(m._id));
    const all = chosen.flatMap((m) =>
      m.photos.length
        ? m.photos.map((p) => ({
            memoryId: m._id,
            photoId: p.id,
            caption: m.content.slice(0, 130),
            seconds: 5,
          }))
        : [{ memoryId: m._id, photoId: undefined, caption: m.content.slice(0, 130), seconds: 5 }],
    );
    const count = Math.min(60, all.length, Math.floor(duration / 2));
    setScenes(
      all
        .slice(0, count)
        .map((s) => ({ ...s, seconds: Math.max(2, Math.min(15, Math.floor(duration / count))) })),
    );
  }
  async function render() {
    setBusy('render');
    setError('');
    try {
      const f = new FormData();
      f.append('movie', JSON.stringify({ title, scenes, style, ratio, voice, quality, subtitles }));
      if (music) f.append('music', music);
      const r = await fetch('/api/movies', { method: 'POST', body: f });
      if (!r.ok) throw Error((await r.json()).error);
      await refresh();
      document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      setError(e.message);
      await refresh().catch(() => {});
    } finally {
      setBusy('');
    }
  }
  async function deleteMovie(id: string) {
    if (!confirm('Xóa video này?')) return;
    try {
      const r = await fetch('/api/movies/' + id, { method: 'DELETE' });
      if (!r.ok) throw Error((await r.json()).error);
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }
  const total = scenes.reduce((a, s) => a + s.seconds, 0);
  return (
    <div>
      <Header page="movie" isAdmin={isAdmin} />
      <main className="studio">
        <div className="studio-intro">
          <p className="eyebrow">AI MOVIE</p>
          <h1>
            Một thước phim, cả hành trình<span>.</span>
          </h1>
          <p>Chọn những kỷ niệm, tạo câu chuyện và dựng thành video.</p>
        </div>
        {error && <p className="error banner">{error}</p>}
        <div className="studio-grid">
          <section className="panel">
            <div className="section-heading">
              <h2>Chọn kỷ niệm</h2>
              <button
                className="text-button"
                onClick={() =>
                  setSelected(selected.length ? [] : items.slice(0, 50).map((m) => m._id))
                }
              >
                {selected.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả (tối đa 50)'}
              </button>
            </div>
            <p className="muted">{selected.length} đã chọn</p>
            <div className="selection-list">
              {items.length ? (
                items.map((m) => (
                  <label className="selection-row" key={m._id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(m._id)}
                      onChange={(e) =>
                        setSelected((a) =>
                          e.target.checked
                            ? a.length < 50
                              ? [...a, m._id]
                              : a
                            : a.filter((x) => x !== m._id),
                        )
                      }
                    />
                    {m.photos[0] ? (
                      <img src={photoUrl(m.photos[0].id, 'thumb')} alt="" />
                    ) : (
                      <div className="mini-note">♡</div>
                    )}
                    <span>
                      <strong>{dateLabel(m.date)}</strong>
                      <small>{m.content || m.photos.length + ' ảnh'}</small>
                    </span>
                  </label>
                ))
              ) : (
                <p className="muted">Hãy thêm kỷ niệm trên Timeline trước.</p>
              )}
            </div>
          </section>
          <section className="panel settings-panel">
            <h2>Phong cách bộ phim</h2>
            <div className="style-grid">
              {styles.map((s) => (
                <button
                  key={s}
                  className={'style-option ' + (s === style ? 'chosen' : '')}
                  onClick={() => setStyle(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="date-fields">
              <label>
                Thời lượng
                <select value={duration} onChange={(e) => setDuration(+e.target.value)}>
                  {[30, 60, 180, 300].map((n) => (
                    <option key={n} value={n}>
                      {n / 60 >= 1 ? n / 60 + ' phút' : n + ' giây'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ngôn ngữ
                <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                  <option>Tiếng Việt</option>
                  <option>English</option>
                </select>
              </label>
            </div>
            <p className="muted">
              Khi chọn tạo bằng AI, ảnh đại diện và nội dung đã chọn được gửi đến nhà cung cấp AI đã
              cấu hình để viết kịch bản.
            </p>
            <button className="button" disabled={!selected.length || !!busy} onClick={generate}>
              {busy === 'script' ? 'Đang viết kịch bản…' : '✦ Tạo kịch bản bằng AI'}
            </button>
            <button
              className="button secondary"
              disabled={!selected.length || !!busy}
              onClick={manual}
            >
              Tạo kịch bản thủ công
            </button>
          </section>
        </div>
        {scenes.length > 0 && (
          <section className="panel script-panel">
            <div className="section-heading">
              <h2>Kịch bản phim</h2>
              <span className="muted">
                {scenes.length} cảnh · {total}s
              </span>
            </div>
            <label>
              Tên phim
              <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="scene-list">
              {scenes.map((s, i) => (
                <div className="scene" key={i}>
                  <div className="scene-visual">
                    {s.photoId ? <img src={photoUrl(s.photoId, 'thumb')} alt="" /> : <span>♡</span>}
                  </div>
                  <label>
                    Cảnh {i + 1}
                    <textarea
                      rows={2}
                      value={s.caption}
                      onChange={(e) =>
                        setScenes((a) =>
                          a.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)),
                        )
                      }
                      maxLength={200}
                    />
                  </label>
                  <label>
                    Giây
                    <input
                      type="number"
                      min={2}
                      max={15}
                      value={s.seconds}
                      onChange={(e) =>
                        setScenes((a) =>
                          a.map((x, j) => (j === i ? { ...x, seconds: +e.target.value } : x)),
                        )
                      }
                    />
                  </label>
                  <button
                    className="icon-button"
                    disabled={i === 0}
                    onClick={() =>
                      setScenes((a) =>
                        a.map((x, j) => (j === i - 1 ? a[i] : j === i ? a[i - 1] : x)),
                      )
                    }
                    aria-label="Đưa cảnh lên"
                  >
                    ↑
                  </button>
                  <button
                    className="icon-button"
                    onClick={() => setScenes((a) => a.filter((_, j) => i !== j))}
                    aria-label="Xóa cảnh"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="movie-options">
              <label>
                Tỷ lệ
                <select value={ratio} onChange={(e) => setRatio(e.target.value)}>
                  {ratios.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Chất lượng
                <select value={quality} onChange={(e) => setQuality(+e.target.value)}>
                  <option value={720}>720p</option>
                  <option value={1080}>1080p</option>
                </select>
              </label>
              <label>
                Giọng đọc
                <select value={voice} onChange={(e) => setVoice(e.target.value)}>
                  <option value="none">Không</option>
                  <option value="female">Nữ</option>
                  <option value="male">Nam</option>
                </select>
              </label>
              <label>
                Nhạc nền (tùy chọn)
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setMusic(e.target.files?.[0] || null)}
                />
              </label>
              <label className="inline-checkbox">
                <input
                  type="checkbox"
                  checked={subtitles}
                  onChange={(e) => setSubtitles(e.target.checked)}
                />{' '}
                Phụ đề
              </label>
              <button
                className="button"
                disabled={
                  !!busy ||
                  total > 300 ||
                  scenes.some(
                    (s) => s.seconds < 2 || s.seconds > 15 || !Number.isInteger(s.seconds),
                  )
                }
                onClick={render}
              >
                {busy === 'render' ? 'Đang dựng phim…' : 'Dựng video MP4'}
              </button>
            </div>
          </section>
        )}
        <section id="history" className="panel history">
          <h2>Phim của mình</h2>
          {history.length === 0 ? (
            <p className="muted">Chưa có video nào.</p>
          ) : (
            <div className="history-grid">
              {history.map((m) => (
                <article key={m._id} className="movie-card">
                  {m.status === 'completed' ? (
                    <video controls preload="metadata" src={'/api/movies/' + m._id + '/video'} />
                  ) : (
                    <div className="render-state">
                      {m.status === 'processing' ? (
                        <>
                          <progress value={m.progress} max={100} />
                          <p>Đang dựng {m.progress}%</p>
                        </>
                      ) : (
                        <p className="error">{m.error || 'Không thể dựng video'}</p>
                      )}
                    </div>
                  )}
                  <h3>{m.title}</h3>
                  <p className="muted">
                    {m.duration}s · {m.ratio}
                  </p>
                  <div className="modal-actions">
                    {m.status === 'completed' && (
                      <a
                        className="button secondary"
                        href={'/api/movies/' + m._id + '/video?download'}
                      >
                        Tải MP4
                      </a>
                    )}
                    {m.status !== 'processing' && (
                      <button className="text-button" onClick={() => deleteMovie(m._id)}>
                        Xóa
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
