'use client';

import { useEffect, useState } from 'react';
import {
  COLUMN_OPTIONS,
  type TemplateColumn,
} from '@/lib/reports/template';
import type { WeeklyLayoutConfig } from '@/lib/reports/weekly';

type Props = {
  weekLabel: string;
  initial: WeeklyLayoutConfig;
  isCustom: boolean;
  onReset: () => void;
  saving: boolean;
  onSave: (value: WeeklyLayoutConfig) => void;
  onClose: () => void;
};

const fieldClass = 'w-full rounded-[12px] bg-[#F4F7F6] border-0 px-3 py-2 text-xs text-[#111827]';

const swap = <T,>(list: T[], a: number, b: number): T[] => {
  if (b < 0 || b >= list.length) return list;
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

/** Pengaturan kolom tabel, blok progres, judul bagian, catatan kaki & TTD khusus satu minggu. */
export function WeeklyLayoutEditor({
  weekLabel,
  initial,
  isCustom,
  onReset,
  saving,
  onSave,
  onClose,
}: Props) {
  const [value, setValue] = useState<WeeklyLayoutConfig>(() => JSON.parse(JSON.stringify(initial)));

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

  const updateColumn = (index: number, patch: Partial<TemplateColumn>) => {
    setValue((v) => ({
      ...v,
      columns: v.columns.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    }));
  };

  const addColumn = (key: TemplateColumn['key']) => {
    if (value.columns.some((c) => c.key === key)) return;
    const option = COLUMN_OPTIONS.find((o) => o.key === key);
    setValue((v) => ({
      ...v,
      columns: [...v.columns, { key, label: option?.name ?? key, width: 10, visible: true }],
    }));
  };

  const unused = COLUMN_OPTIONS.filter((o) => !value.columns.some((c) => c.key === o.key));

  return (
    <div className="kc-modal-backdrop" role="presentation" onClick={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <div className="kc-modal kc-modal-wide" role="dialog" aria-modal="true" aria-labelledby="wl-title" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="kc-modal-head">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="kc-eyebrow" style={{ margin: 0 }}>Kolom &amp; tata letak per minggu</p>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                  isCustom ? 'bg-[#008187]/12 text-[#008187]' : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                {isCustom ? 'Khusus minggu ini' : 'Mengikuti template dasar'}
              </span>
            </div>
            <h2 id="wl-title">{weekLabel}</h2>
            <p className="kc-small kc-muted" style={{ margin: '4px 0 0' }}>
              Sesuaikan kolom logbook, tampilan blok progres, catatan kaki, dan tanda tangan khusus untuk minggu ini.
            </p>
          </div>
          <button type="button" className="kc-icon-btn" onClick={onClose} aria-label="Tutup" disabled={saving}>
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>

        {isCustom && (
          <div className="flex flex-wrap items-center gap-2 mb-4 p-2.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--line-2)]">
            <button
              type="button"
              className="kc-btn text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
              onClick={onReset}
              disabled={saving}
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
              <span>Reset kolom &amp; tata letak ke template dasar</span>
            </button>
          </div>
        )}

        <div className="space-y-4">
          <div className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--line-2)]">
            <label className="kc-small font-bold flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={value.progressEnabled}
                onChange={(e) => setValue((v) => ({ ...v, progressEnabled: e.target.checked }))}
              />
              <span>Tampilkan blok progres &amp; timeline pada laporan minggu ini</span>
            </label>
          </div>

          <div>
            <p className="kc-eyebrow" style={{ margin: '0 0 6px' }}>Kolom tabel logbook</p>
            <ul className="kc-attn" style={{ margin: 0 }}>
              {value.columns.map((c, i) => (
                <li key={`${c.key}-${i}`} style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={c.visible} onChange={(e) => updateColumn(i, { visible: e.target.checked })} />
                    Tampil
                  </label>
                  <input
                    className={fieldClass}
                    style={{ flex: 1, minWidth: 140 }}
                    value={c.label}
                    aria-label={`Judul kolom ${c.key}`}
                    onChange={(e) => updateColumn(i, { label: e.target.value })}
                  />
                  <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    Lebar
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={c.width}
                      onChange={(e) => updateColumn(i, { width: Math.max(1, Number(e.target.value) || 1) })}
                      className={fieldClass}
                      style={{ width: 70 }}
                    />
                  </label>
                  <span className="kc-small kc-muted" style={{ minWidth: 110 }}>
                    {COLUMN_OPTIONS.find((o) => o.key === c.key)?.name ?? c.key}
                  </span>
                  <button
                    type="button"
                    className="kc-btn"
                    onClick={() => setValue((v) => ({ ...v, columns: swap(v.columns, i, i - 1) }))}
                    aria-label="Naikkan kolom"
                    disabled={i === 0 || saving}
                  >
                    <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    className="kc-btn"
                    onClick={() => setValue((v) => ({ ...v, columns: swap(v.columns, i, i + 1) }))}
                    aria-label="Turunkan kolom"
                    disabled={i === value.columns.length - 1 || saving}
                  >
                    <i className="fa-solid fa-arrow-down" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    className="kc-btn kc-btn-danger"
                    onClick={() => setValue((v) => ({ ...v, columns: v.columns.filter((_, j) => j !== i) }))}
                    aria-label="Hapus kolom"
                    disabled={value.columns.length <= 1 || saving}
                  >
                    <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                  </button>
                </li>
              ))}
            </ul>
            {unused.length > 0 && (
              <div className="kc-card-row mt-2" style={{ flexWrap: 'wrap', gap: 6 }}>
                <span className="kc-small kc-muted">Tambah kolom:</span>
                {unused.map((o) => (
                  <button key={o.key} type="button" className="kc-btn text-xs" onClick={() => addColumn(o.key)}>
                    <i className="fa-solid fa-plus" aria-hidden="true"></i> {o.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="kc-eyebrow" style={{ margin: '0 0 6px' }}>Judul bagian &amp; tanda tangan</p>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3 mb-2">
              <label className="kc-small">
                Bagian ringkasan
                <input
                  className={fieldClass}
                  style={{ marginTop: 4 }}
                  value={value.headings.summary}
                  onChange={(e) => setValue((v) => ({ ...v, headings: { ...v.headings, summary: e.target.value } }))}
                />
              </label>
              <label className="kc-small">
                Bagian kendala
                <input
                  className={fieldClass}
                  style={{ marginTop: 4 }}
                  value={value.headings.obstacles}
                  onChange={(e) => setValue((v) => ({ ...v, headings: { ...v.headings, obstacles: e.target.value } }))}
                />
              </label>
              <label className="kc-small">
                Bagian catatan mentor
                <input
                  className={fieldClass}
                  style={{ marginTop: 4 }}
                  value={value.headings.mentorNotes}
                  onChange={(e) => setValue((v) => ({ ...v, headings: { ...v.headings, mentorNotes: e.target.value } }))}
                />
              </label>
            </div>
            <label className="block kc-small mb-2">
              Catatan kaki (opsional)
              <textarea
                className={fieldClass}
                style={{ marginTop: 4 }}
                rows={2}
                value={value.footnote}
                onChange={(e) => setValue((v) => ({ ...v, footnote: e.target.value }))}
              />
            </label>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <label className="kc-small">
                Label tanda tangan kiri
                <input
                  className={fieldClass}
                  style={{ marginTop: 4 }}
                  value={value.signLeft}
                  onChange={(e) => setValue((v) => ({ ...v, signLeft: e.target.value }))}
                />
              </label>
              <label className="kc-small">
                Label tanda tangan kanan
                <input
                  className={fieldClass}
                  style={{ marginTop: 4 }}
                  value={value.signRight}
                  onChange={(e) => setValue((v) => ({ ...v, signRight: e.target.value }))}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="kc-card-row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button type="button" className="kc-btn" onClick={onClose} disabled={saving}>Batal</button>
          <button type="button" className="kc-btn kc-btn-primary" onClick={() => onSave(value)} disabled={saving}>
            <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i> {saving ? 'Menyimpan…' : 'Simpan pengaturan minggu ini'}
          </button>
        </div>
      </div>
    </div>
  );
}
