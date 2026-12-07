'use client';

import { useEffect, useState } from 'react';
import {
  IDENTITY_OPTIONS,
  resolveIdentityValue,
  type HeaderItem,
} from '@/lib/reports/template';
import type { WeeklyHeaderConfig } from '@/lib/reports/weekly';
import type { Profile } from '@/types/database';

type Props = {
  weekLabel: string;
  days: Date[];
  profile: Profile | null;
  periodText: string;
  initial: WeeklyHeaderConfig;
  isCustom: boolean;
  hasPrevWeek?: boolean;
  prevWeekLabel?: string | null;
  onCopyPrev?: () => WeeklyHeaderConfig | null;
  onReset: () => void;
  saving: boolean;
  onSave: (value: WeeklyHeaderConfig) => void;
  onClose: () => void;
};

const fieldClass = 'w-full rounded-[12px] bg-[#F4F7F6] border-0 px-3 py-2 text-xs text-[#111827]';

const swap = <T,>(list: T[], a: number, b: number): T[] => {
  if (b < 0 || b >= list.length) return list;
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function fridayTextOf(days: Date[]): string {
  if (!days.length) return '';
  const fri = days.find((d) => d.getDay() === 5) ?? days[days.length - 1];
  return `${fri.getDate()} ${MONTHS_ID[fri.getMonth()]} ${fri.getFullYear()}`;
}

/** Editor khusus untuk Judul & Header laporan per minggu, terpisah dari blok progres dan template global. */
export function WeeklyHeaderEditor({
  weekLabel,
  days,
  profile,
  periodText,
  initial,
  isCustom,
  hasPrevWeek,
  prevWeekLabel,
  onCopyPrev,
  onReset,
  saving,
  onSave,
  onClose,
}: Props) {
  const [value, setValue] = useState<WeeklyHeaderConfig>(() => JSON.parse(JSON.stringify(initial)));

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

  const updateItem = (index: number, patch: Partial<HeaderItem>) => {
    setValue((v) => ({
      ...v,
      header: v.header.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  };

  const handleCopyPrev = () => {
    if (!onCopyPrev) return;
    const copied = onCopyPrev();
    if (copied) {
      setValue(JSON.parse(JSON.stringify(copied)));
    }
  };

  const fridaySuggestion = fridayTextOf(days);
  const availableSources = IDENTITY_OPTIONS.filter((o) => !value.header.some((h) => h.source === o.source));

  return (
    <div className="kc-modal-backdrop" role="presentation" onClick={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <div className="kc-modal kc-modal-wide" role="dialog" aria-modal="true" aria-labelledby="wh-title" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="kc-modal-head">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="kc-eyebrow" style={{ margin: 0 }}>Header laporan per minggu</p>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                  isCustom ? 'bg-[#008187]/12 text-[#008187]' : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                {isCustom ? 'Khusus minggu ini' : 'Mengikuti template dasar'}
              </span>
            </div>
            <h2 id="wh-title">{weekLabel}</h2>
            <p className="kc-small kc-muted" style={{ margin: '4px 0 0' }}>
              Pengaturan judul &amp; header ini terpisah dan hanya berlaku untuk minggu ini. Minggu lain tidak ikut berubah.
            </p>
          </div>
          <button type="button" className="kc-icon-btn" onClick={onClose} aria-label="Tutup" disabled={saving}>
            <i className="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>

        {(hasPrevWeek || isCustom) && (
          <div className="flex flex-wrap items-center gap-2 mb-4 p-2.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--line-2)]">
            {hasPrevWeek && onCopyPrev && (
              <button
                type="button"
                className="kc-btn text-xs hover:border-[#008187] hover:text-[#008187]"
                onClick={handleCopyPrev}
                disabled={saving}
                title={prevWeekLabel ? `Salin judul dan baris header dari ${prevWeekLabel}` : 'Salin dari minggu sebelumnya'}
              >
                <i className="fa-regular fa-copy" aria-hidden="true"></i>
                <span>Salin header minggu lalu</span>
              </button>
            )}
            {isCustom && (
              <button
                type="button"
                className="kc-btn text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                onClick={onReset}
                disabled={saving}
                title="Hapus header khusus minggu ini dan kembali mengikuti template dasar"
              >
                <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
                <span>Reset ke template dasar</span>
              </button>
            )}
          </div>
        )}

        <div className="space-y-4">
          <label className="block kc-small">
            <span className="font-bold text-[#111827]">Judul laporan minggu ini</span>
            <input
              className={fieldClass}
              style={{ marginTop: 4 }}
              value={value.title}
              placeholder="Contoh: Laporan Logbook Harian Peserta Magang"
              onChange={(e) => setValue((v) => ({ ...v, title: e.target.value }))}
            />
          </label>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="kc-eyebrow" style={{ margin: 0 }}>Baris header (2 kolom per baris: Kiri &amp; Kanan)</p>
              <span className="kc-small kc-muted">Urutan 1–2 tampil di baris 1, urutan 3–4 di baris 2, dst.</span>
            </div>

            <ul className="kc-attn" style={{ margin: 0 }}>
              {value.header.map((item, i) => {
                const isRightCol = i % 2 === 1;
                const rowNum = Math.floor(i / 2) + 1;
                const isTargetField = !item.source && item.label.trim().toLowerCase().includes('target');
                const dynamicPreview = item.source
                  ? resolveIdentityValue(item.source, profile, periodText, 'Mingguan', days)
                  : null;

                return (
                  <li key={i} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-zinc-500">
                        Baris {rowNum} · Kolom {isRightCol ? 'Kanan' : 'Kiri'}
                      </span>
                      <div className="flex items-center gap-1">
                        {isTargetField && fridaySuggestion && (
                          <button
                            type="button"
                            className="px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-[#008187]/10 text-[#008187] hover:bg-[#008187]/20 transition cursor-pointer"
                            onClick={() => updateItem(i, { value: fridaySuggestion })}
                          >
                            + Isi {fridaySuggestion}
                          </button>
                        )}
                        <button
                          type="button"
                          className="kc-btn"
                          disabled={i === 0 || saving}
                          onClick={() => setValue((v) => ({ ...v, header: swap(v.header, i, i - 1) }))}
                          aria-label="Naikkan baris header"
                        >
                          <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                        </button>
                        <button
                          type="button"
                          className="kc-btn"
                          disabled={i === value.header.length - 1 || saving}
                          onClick={() => setValue((v) => ({ ...v, header: swap(v.header, i, i + 1) }))}
                          aria-label="Turunkan baris header"
                        >
                          <i className="fa-solid fa-arrow-down" aria-hidden="true"></i>
                        </button>
                        <button
                          type="button"
                          className="kc-btn kc-btn-danger"
                          disabled={saving}
                          onClick={() => setValue((v) => ({ ...v, header: v.header.filter((_, j) => j !== i) }))}
                          aria-label="Hapus baris header"
                        >
                          <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[190px_minmax(0,1fr)] items-start">
                      <input
                        className={fieldClass}
                        value={item.label}
                        placeholder="Label kolom"
                        aria-label={`Label header ${i + 1}`}
                        onChange={(e) => updateItem(i, { label: e.target.value })}
                      />
                      {item.source ? (
                        <div className="rounded-[12px] bg-[#F4F7F6] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] mr-2">
                              Dinamis ({IDENTITY_OPTIONS.find((o) => o.source === item.source)?.name ?? item.source})
                            </span>
                            <span className="text-[#111827] font-medium">{dynamicPreview}</span>
                          </div>
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-[#008187] hover:underline cursor-pointer"
                            onClick={() => updateItem(i, { source: undefined, value: dynamicPreview || '' })}
                            title="Ubah menjadi teks manual agar bisa diketik bebas"
                          >
                            Edit manual
                          </button>
                        </div>
                      ) : (
                        <textarea
                          className={fieldClass}
                          rows={item.value.length > 75 || item.value.includes('\n') ? 2 : 1}
                          value={item.value}
                          placeholder="Isi keterangan untuk minggu ini (kosongkan untuk tampil '–')"
                          aria-label={`Nilai header ${i + 1}`}
                          onChange={(e) => updateItem(i, { value: e.target.value })}
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="kc-card-row mt-2.5" style={{ flexWrap: 'wrap', gap: 6 }}>
              <button
                type="button"
                className="kc-btn text-xs"
                onClick={() => setValue((v) => ({ ...v, header: [...v.header, { label: 'Keterangan', value: '' }] }))}
              >
                <i className="fa-solid fa-plus" aria-hidden="true"></i> Tambah baris teks
              </button>
              {availableSources.map((o) => (
                <button
                  key={o.source}
                  type="button"
                  className="kc-btn text-xs"
                  onClick={() => setValue((v) => ({ ...v, header: [...v.header, { label: o.name, value: '', source: o.source }] }))}
                >
                  <i className="fa-solid fa-bolt text-[10px] text-[#008187]" aria-hidden="true"></i> {o.name} (otomatis)
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="kc-card-row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button type="button" className="kc-btn" onClick={onClose} disabled={saving}>Batal</button>
          <button type="button" className="kc-btn kc-btn-primary" onClick={() => onSave(value)} disabled={saving}>
            <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i> {saving ? 'Menyimpan…' : 'Simpan header minggu ini'}
          </button>
        </div>
      </div>
    </div>
  );
}
