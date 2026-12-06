// Isian blok progres per minggu. Template menjadi nilai awal; isian minggu tertentu
// disimpan terpisah di tabel report_weekly_progress, sehingga tiap minggu bisa berbeda.

import type { ProgressRow, TemplateConfig, TextSection } from '@/lib/reports/template';

export type WeeklyProgress = {
  progress: { percent: number; percentLabel: string; rows: ProgressRow[] };
  sections: TextSection[];
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Kunci minggu: tanggal Senin (YYYY-MM-DD) dari minggu yang memuat tanggal ini. */
export function weekKey(d: Date): string {
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`;
}

/** Salinan isian progres dari template, dipakai sebagai titik awal minggu yang belum diatur. */
export function weeklyFromTemplate(cfg: TemplateConfig): WeeklyProgress {
  return JSON.parse(
    JSON.stringify({
      progress: { percent: cfg.progress.percent, percentLabel: cfg.progress.percentLabel, rows: cfg.progress.rows },
      sections: cfg.sections,
    })
  );
}

/** Template dengan isian progres minggu ini. Tanpa isian minggu, template dipakai apa adanya. */
export function applyWeekly(cfg: TemplateConfig, weekly: WeeklyProgress | null): TemplateConfig {
  if (!weekly) return cfg;
  return {
    ...cfg,
    progress: {
      ...cfg.progress,
      percent: weekly.progress.percent,
      percentLabel: weekly.progress.percentLabel || cfg.progress.percentLabel,
      rows: weekly.progress.rows,
    },
    sections: weekly.sections,
  };
}

/** Membaca baris dari database dengan aman (kolom kosong diisi nilai bawaan). */
export function parseWeekly(row: { progress: unknown; sections: unknown } | null): WeeklyProgress | null {
  if (!row) return null;
  const p = (row.progress ?? {}) as Partial<WeeklyProgress['progress']>;
  return {
    progress: {
      percent: typeof p.percent === 'number' ? p.percent : 0,
      percentLabel: typeof p.percentLabel === 'string' ? p.percentLabel : 'S.d saat ini',
      rows: Array.isArray(p.rows) ? p.rows : [],
    },
    sections: Array.isArray(row.sections) ? (row.sections as TextSection[]) : [],
  };
}
