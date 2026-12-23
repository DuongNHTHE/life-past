'use client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Header from './Header';
import MemoryEditor from './MemoryEditor';
import { Memory, sortMemories, dateLabel, photoUrl } from '@/lib/memory-types';
type Group = { label: string; items: Memory[]; photoIndex?: number };
export default function Timeline({ isAdmin = false }: { isAdmin?: boolean }) {
  const [items, setItems] = useState<Memory[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [zoom, setZoom] = useState(1),
    [edit, setEdit] = useState<Memory | 'new' | null>(null),
    [selected, setSelected] = useState<Memory | null>(null),
    [photo, setPhoto] = useState(0),
    [scroll, setScroll] = useState(0);
  const viewport = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; left: number; moved: boolean } | null>(null),
    pinch = useRef<number>(0),
    suppress = useRef(false);
  const load = useCallback(async () => {
    setError('');
    try {
      const r = await fetch('/api/timeline');
      if (!r.ok) throw Error((await r.json()).error);
      setItems(sortMemories(await r.json()));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const groups = useMemo<Group[]>(() => {
    if (zoom >= 1.3)
      return items.flatMap((m) =>
        m.photos.length
          ? m.photos.map((_, photoIndex) => ({ label: dateLabel(m.date), items: [m], photoIndex }))
          : [{ label: dateLabel(m.date), items: [m] }],
      );
    const map = new Map<string, Memory[]>();
    for (const m of items) {
      const d = m.date || {};
      const key = !d.year
        ? 'Chưa rõ năm'
        : zoom < 0.55
          ? String(d.year)
          : zoom < 0.9
            ? d.month
              ? 'Tháng ' + d.month + ' / ' + d.year
              : String(d.year)
            : dateLabel(d);
      if (zoom >= 0.9) {
        map.set(key + '|' + m._id, [m]);
        continue;
      }
      map.set(key, [...(map.get(key) || []), m]);
    }
    return Array.from(map, ([key, items]) => ({ label: key.split('|')[0], items }));
  }, [items, zoom]);
  const years = useMemo(() => Array.from(new Set(items.map((m) => m.date?.year || 0))), [items]);
  function changeZoom(next: number, anchor?: number) {
    const el = viewport.current;
    next = Math.max(0.25, Math.min(2.5, next));
    if (el) {
      const fraction =
        (el.scrollLeft + (anchor ?? el.clientWidth / 2)) / Math.max(1, el.scrollWidth);
      requestAnimationFrame(() => {
        el.scrollLeft = fraction * el.scrollWidth - (anchor ?? el.clientWidth / 2);
      });
    }
    setZoom(next);
  }
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) return;
      e.preventDefault();
      changeZoom(zoom * Math.exp(-e.deltaY * 0.003), e.clientX - el.getBoundingClientRect().left);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);
  function view(m: Memory, index = 0) {
    if (suppress.current) return;
    setSelected(m);
    setPhoto(index);
  }
  function moveMemory(n: number) {
    if (!selected) return;
    const i = items.findIndex((m) => m._id === selected._id);
    if (items[i + n]) {
      setSelected(items[i + n]);
      setPhoto(0);
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  async function remove() {
    if (!selected || !confirm('Xóa kỷ niệm và ảnh của kỷ niệm này?')) return;
    try {
      const r = await fetch('/api/memories/' + selected._id, { method: 'DELETE' });
      if (!r.ok) throw Error((await r.json()).error);
      setSelected(null);
      await load();
    } catch (e) {
      setError(e.message);
    }
  }
  const photos = items.reduce((n, m) => n + m.photos.length, 0);
  return (
    <div className="app-shell">
      <Header page="timeline" isAdmin={isAdmin} onAdd={() => setEdit('new')} />
      <section className="timeline-heading">
        <div>
          <p className="eyebrow">GỬI NHỮNG NGÀY ĐÃ QUA</p>
          <h1>
            Hành trình của chúng mình<span>.</span>
          </h1>
          <p>
            {items.length} kỷ niệm · {photos} bức ảnh
          </p>
        </div>
        <div className="zoom-tools">
          <button onClick={() => changeZoom(zoom / 1.25)} aria-label="Thu nhỏ">
            −
          </button>
          <input
            aria-label="Mức phóng to"
            type="range"
            min=".25"
            max="2.5"
            step=".05"
            value={zoom}
            onChange={(e) => changeZoom(Number(e.target.value))}
          />
          <button onClick={() => changeZoom(zoom * 1.25)} aria-label="Phóng to">
            +
          </button>
          <small>{Math.round(zoom * 100)}%</small>
          <button
            onClick={() => {
              changeZoom(0.25);
              requestAnimationFrame(() => {
                if (viewport.current) viewport.current.scrollLeft = 0;
              });
            }}
          >
            Tổng quan
          </button>
        </div>
      </section>
      {error && (
        <div className="error banner">
          {error} <button onClick={load}>Thử lại</button>
        </div>
      )}
      <div className="year-nav">
        {years.map((y) => (
          <button
            key={y}
            onClick={() => {
              const el = viewport.current?.querySelector('[data-year="' + y + '"]');
              el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }}
          >
            {y || 'Chưa rõ năm'}
          </button>
        ))}
      </div>
      <div
        ref={viewport}
        className="timeline-viewport"
        onScroll={(e) => {
          const el = e.currentTarget;
          setScroll((el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)) * 100);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' || e.button !== 0) return;
          drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false };
          suppress.current = false;
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          if (Math.abs(e.clientX - drag.current.x) > 5) {
            drag.current.moved = true;
            suppress.current = true;
            e.currentTarget.scrollLeft = drag.current.left - drag.current.x;
          }
        }}
        onPointerUp={() => {
          drag.current = null;
          setTimeout(() => (suppress.current = false), 0);
        }}
        onPointerLeave={() => {
          drag.current = null;
          suppress.current = false;
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2)
            pinch.current = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY,
            );
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current) {
            const d = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY,
            );
            changeZoom((zoom * d) / pinch.current);
            pinch.current = d;
          }
        }}
        onTouchEnd={() => (pinch.current = 0)}
      >
        {loading ? (
          <div className="empty">Đang tải kỷ niệm…</div>
        ) : !items.length ? (
          <div className="empty">
            <div className="empty-art">♡</div>
            <h2>Mọi câu chuyện đều có một khởi đầu.</h2>
            <p>Thêm bức ảnh đầu tiên, một ngày đáng nhớ hay đôi dòng tâm sự.</p>
            <button className="button" onClick={() => setEdit('new')}>
              + Lưu khoảnh khắc đầu tiên
            </button>
          </div>
        ) : (
          <div
            className="timeline-track"
            style={
              {
                '--card-width': Math.max(126, Math.min(480, 220 * zoom)) + 'px',
              } as React.CSSProperties
            }
          >
            {groups.map((g, i) => (
              <div
                key={g.items[0]._id + '-' + (g.photoIndex ?? 'group')}
                className={'moment ' + (i % 2 ? 'below' : 'above')}
                data-year={g.items[0].date?.year || 0}
              >
                <div className="axis-label">{g.label}</div>
                <div className="connector" />
                <button
                  className="memory-card"
                  onClick={() => {
                    if (suppress.current) return;
                    if (g.items.length > 1) {
                      changeZoom(zoom < 0.55 ? 0.7 : zoom < 0.9 ? 1 : 1.3);
                      return;
                    }
                    view(g.items[0], g.photoIndex ?? 0);
                  }}
                >
                  {g.items.flatMap((m) => m.photos).length > 0 ? (
                    <div
                      className={
                        'card-pictures ' +
                        (g.photoIndex === undefined && g.items.flatMap((m) => m.photos).length > 1
                          ? 'multi'
                          : '')
                      }
                    >
                      {(g.photoIndex !== undefined
                        ? [g.items[0].photos[g.photoIndex]]
                        : g.items.flatMap((m) => m.photos).slice(0, zoom < 0.9 ? 3 : 4)
                      ).map((p, i) => (
                        <img
                          key={p.id}
                          src={photoUrl(p.id, zoom > 1.3 ? 'preview' : 'thumb')}
                          alt={'Ảnh ' + (i + 1)}
                          loading="lazy"
                          draggable={false}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="text-photo">“</div>
                  )}
                  <div className="memory-caption">
                    <small>
                      {g.items.length > 1
                        ? g.items.length + ' kỷ niệm'
                        : dateLabel(g.items[0].date)}
                    </small>
                    {zoom >= 0.55 && <p>{g.items[0].content || 'Một khoảnh khắc đáng nhớ'}</p>}
                    {g.items.reduce((n, m) => n + m.photos.length, 0) > 1 && (
                      <span>{g.items.reduce((n, m) => n + m.photos.length, 0)} ảnh</span>
                    )}
                  </div>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <footer className="timeline-footer">
        <span>Cuộn để phóng to · Kéo để di chuyển · Chọn ảnh để xem</span>
        <input
          type="range"
          min="0"
          max="100"
          value={scroll}
          aria-label="Điều hướng timeline"
          onChange={(e) => {
            const el = viewport.current;
            if (el)
              el.scrollLeft = (Number(e.target.value) / 100) * (el.scrollWidth - el.clientWidth);
          }}
        />
        <span>{years.filter(Boolean).join(' — ') || 'Our Story'}</span>
      </footer>
      {edit && (
        <MemoryEditor
          memory={edit === 'new' ? undefined : edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            setSelected(null);
            load();
          }}
        />
      )}
      {selected && !edit && (
        <div className="overlay" onClick={() => setSelected(null)}>
          <section
            className="modal detail"
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết kỷ niệm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-heading">
              <h2>{dateLabel(selected.date)}</h2>
              <button className="icon-button" onClick={() => setSelected(null)} aria-label="Đóng">
                ×
              </button>
            </div>
            {selected.photos.length > 0 && (
              <>
                <a
                  className="detail-image"
                  href={photoUrl(selected.photos[photo].id, 'original')}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img src={photoUrl(selected.photos[photo].id)} alt="Kỷ niệm" />
                </a>
                <div className="gallery-controls">
                  <button
                    onClick={() => setPhoto((p) => Math.max(0, p - 1))}
                    disabled={photo === 0}
                  >
                    ←
                  </button>
                  <span>
                    {photo + 1} / {selected.photos.length}
                  </span>
                  <button
                    onClick={() => setPhoto((p) => Math.min(selected.photos.length - 1, p + 1))}
                    disabled={photo === selected.photos.length - 1}
                  >
                    →
                  </button>
                </div>
              </>
            )}
            <p className="story-text">{selected.content}</p>
            <div className="modal-actions">
              <button className="text-button" onClick={() => moveMemory(-1)}>
                ← Trước
              </button>
              <button className="text-button" onClick={() => moveMemory(1)}>
                Sau →
              </button>
              <button className="button secondary" onClick={remove}>
                Xóa
              </button>
              <button className="button" onClick={() => setEdit(selected)}>
                Chỉnh sửa
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
