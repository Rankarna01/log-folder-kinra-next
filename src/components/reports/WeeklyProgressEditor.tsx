'use client';

import { useEffect, useState } from 'react';
import { CELL_OPTIONS, STATUS_OPTIONS, WEEKS, workdaysRangeShort, type CellColor, type ProgressRow, type StatusKey } from '@/lib/reports/template';
import type { WeeklyProgress } from '@/lib/reports/weekly';

type Props = {
  weekLabel: string;
  days?: Date[];
  initial: WeeklyProgress;
  /** true bila minggu ini belum punya isian sendiri (isian diambil dari template). */
  fromTemplate: boolean;
  hasPrevWeek?: boolean;
  prevWeekLabel?: string | null;
  onCopyPrev?: () => Pick<WeeklyProgress, 'progress' | 'sections'> | null;
  onReset?: () => void;
  saving: boolean;
  onSave: (value: WeeklyProgress) => void;
  onClose: () => void;
};

const fieldClass = 'w-full rounded-[12px] bg-[#F4F7F6] border-0 px-3 py-2 text-xs text-[#111827]';

const swap = <T,>(list: T[], a: number, b: number): T[] => {
  if (b < 0 || b >= list.length) return list;
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

const emptyRow = (): ProgressRow => ({
  name: 'Aktivitas baru',
  status: 'ongoing',
  target: Array(WEEKS).fill('none'),
  real: Array(WEEKS).fill('none'),
});

/** Atur isian blok progres untuk satu minggu saja: persentase, aktivitas, warna timeline, dan bagian teks. */
export function WeeklyProgressEditor({
  weekLabel,
  days,
  initial,
  fromTemplate,
  hasPrevWeek,
  prevWeekLabel,
  onCopyPrev,
  onReset,
  saving,
  onSave,
  onClose,
}: Props) {
  const [value, setValue] = useState<WeeklyProgress>(initial);
  const shortWorkdays = days && days.length ? workdaysRangeShort(days) : '';

  const handleCopyPrev = () => {
    if (!onCopyPrev) return;
    const copied = onCopyPrev();
    if (copied) {
      setValue((v) => ({
        ...v,
        hasProgress: true,
        progress: JSON.parse(JSON.stringify(copied.progress)),
        sections: JSON.parse(JSON.stringify(copied.sections)),
      }));
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, saving]);

  const rows = value.progress.rows;
  const setProgress = (patch: Partial<WeeklyProgress['progress']>) => setValue((v) => ({ ...v, progress: { ...v.progress, ...patch } }));
  const setRow = (i: number, patch: Partial<ProgressRow>) => setProgress({ rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const setCell = (i: number, kind: 'target' | 'real', w: number, c: CellColor) => {
    const arr = Array.from({ length: WEEKS }, (_, k) => rows[i][kind][k] ?? 'none');
    arr[w] = c;
    setRow(i, { [kind]: arr } as Partial<ProgressRow>);
  };
  const setSection = (i: number, patch: Partial<WeeklyProgress['sections'][number]>) =>
    setValue((v) => ({ ...v, sections: v.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  return (
    <div className="kc-modal-backdrop" role="presentation" onClick={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <div className="kc-modal kc-modal-wide" role="dialog" aria-modal="true" aria-labelledby="wp-title" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="kc-modal-head">
          <div>
            <p className="kc-eyebrow">Progres per minggu</p>
            <h2 id="wp-title">{weekLabel}</h2>
            <p className="kc-small kc-muted" style={{ margin: '4px 0 0' }}>
              {fromTemplate
                ? 'Minggu ini belum punya isian sendiri. Isian di bawah diambil dari template sebagai awal.'
                : 'Isian ini hanya berlaku untuk minggu ini. Minggu lain tidak berubah.'}
            </p>
          </div>
          <button type="button" className="kc-icon-btn" onClick={onClose} aria-label="Tutup" disabled={saving}>
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>

        {(hasPrevWeek || !fromTemplate) && (
          <div className="flex flex-wrap items-center gap-2 mb-4 p-2.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--line-2)]">
            {hasPrevWeek && onCopyPrev && (
              <button
                type="button"
                className="kc-btn text-xs hover:border-[#008187] hover:text-[#008187]"
                onClick={handleCopyPrev}
                disabled={saving}
                title={prevWeekLabel ? `Salin progres & PICA dari ${prevWeekLabel}` : 'Salin dari minggu sebelumnya'}
              >
                <i className="fa-regular fa-copy" aria-hidden="true"></i>
                <span>Salin progres minggu lalu</span>
              </button>
            )}
            {!fromTemplate && onReset && (
              <button
                type="button"
                className="kc-btn text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                onClick={onReset}
                disabled={saving}
              >
                <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
                <span>Reset progres ke template dasar</span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 md:grid-cols-2" style={{ marginBottom: 14 }}>
          <label className="kc-small">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Label persentase</span>
              {shortWorkdays && !value.progress.percentLabel.includes(shortWorkdays) && (
                <button
                  type="button"
                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-[#008187]/10 text-[#008187] hover:bg-[#008187]/20 transition cursor-pointer"
                  onClick={() =>
                    setProgress({
                      percentLabel: `S.d saat ini (${shortWorkdays})`,
                    })
                  }
                >
                  + S.d saat ini ({shortWorkdays})
                </button>
              )}
            </div>
            <input className={fieldClass} style={{ marginTop: 4 }} value={value.progress.percentLabel} onChange={(e) => setProgress({ percentLabel: e.target.value })} />
          </label>
          <label className="kc-small">
            Persentase progres (%)
            <input
              type="number"
              min={0}
              max={100}
              className={fieldClass}
              style={{ marginTop: 4 }}
              value={value.progress.percent}
              onChange={(e) => setProgress({ percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
            />
          </label>
        </div>

        <p className="kc-eyebrow" style={{ margin: '0 0 6px' }}>Aktivitas dan timeline</p>
        <ul className="kc-attn" style={{ margin: 0 }}>
          {rows.map((r, i) => (
            <li key={i} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
              <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                <input className={fieldClass} style={{ flex: 1, minWidth: 200 }} value={r.name} aria-label={`Nama aktivitas ${i + 1}`} onChange={(e) => setRow(i, { name: e.target.value })} />
                <select className="kc-small" value={r.status} aria-label={`Status aktivitas ${i + 1}`} onChange={(e) => setRow(i, { status: e.target.value as StatusKey })}>
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>{o.name}</option>
                  ))}
                </select>
                <button type="button" className="kc-btn" disabled={i === 0} onClick={() => setProgress({ rows: swap(rows, i, i - 1) })} aria-label="Naikkan aktivitas">
                  <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                </button>
                <button type="button" className="kc-btn" disabled={i === rows.length - 1} onClick={() => setProgress({ rows: swap(rows, i, i + 1) })} aria-label="Turunkan aktivitas">
                  <i className="fa-solid fa-arrow-down" aria-hidden="true"></i>
                </button>
                <button type="button" className="kc-btn kc-btn-danger" onClick={() => setProgress({ rows: rows.filter((_, j) => j !== i) })} aria-label="Hapus aktivitas">
                  <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                </button>
              </div>
              {(['target', 'real'] as const).map((kind) => (
                <div key={kind} className="kc-card-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span className="kc-small kc-muted" style={{ width: 54 }}>{kind === 'target' ? 'Target' : 'Real'}</span>
                  {Array.from({ length: WEEKS }, (_, w) => {
                    const c = r[kind][w] ?? 'none';
                    return (
                      <label key={w} className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        M{w + 1}
                        <select
                          className="kc-small"
                          value={c}
                          style={{ background: CELL_OPTIONS.find((o) => o.key === c)?.color }}
                          aria-label={`${kind === 'target' ? 'Target' : 'Real'} aktivitas ${i + 1} minggu ${w + 1}`}
                          onChange={(e) => setCell(i, kind, w, e.target.value as CellColor)}
                        >
                          {CELL_OPTIONS.map((o) => (
                            <option key={o.key} value={o.key}>{o.name}</option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              ))}
            </li>
          ))}
        </ul>
        <div style={{ margin: '8px 0 14px' }}>
          <button type="button" className="kc-btn" onClick={() => setProgress({ rows: [...rows, emptyRow()] })}>
            <i className="fa-solid fa-plus" aria-hidden="true"></i> Tambah aktivitas
          </button>
        </div>

        <p className="kc-eyebrow" style={{ margin: '0 0 6px' }}>Bagian teks (satu poin per baris)</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {value.sections.map((sec, i) => (
            <div key={i} style={{ display: 'grid', gap: 6 }}>
              <input className={fieldClass} value={sec.title} aria-label={`Judul bagian ${i + 1}`} onChange={(e) => setSection(i, { title: e.target.value })} />
              <textarea
                className={fieldClass}
                rows={5}
                value={sec.bullets.join('\n')}
                aria-label={`Poin bagian ${i + 1}`}
                onChange={(e) => setSection(i, { bullets: e.target.value.split('\n') })}
              />
            </div>
          ))}
        </div>

        <div className="kc-card-row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" className="kc-btn" onClick={onClose} disabled={saving}>Batal</button>
          <button type="button" className="kc-btn kc-btn-primary" onClick={() => onSave(value)} disabled={saving}>
            <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i> {saving ? 'Menyimpan…' : 'Simpan untuk minggu ini'}
          </button>
        </div>
      </div>
    </div>
  );
}
