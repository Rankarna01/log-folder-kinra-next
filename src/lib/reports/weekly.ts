// Pengaturan laporan per minggu: header (judul & identitas), progres/timeline, serta kolom & tata letak.
// Template dasar menjadi nilai awal; perubahan per minggu disimpan terpisah di tabel report_weekly_progress
// (dalam kolom jsonb progress/sections agar kompatibel penuh tanpa mengubah skema tabel),
// sehingga setiap minggu bersifat dinamis dan independen.

import type {
  HeaderItem,
  ProgressRow,
  TemplateColumn,
  TemplateConfig,
  TextSection,
} from '@/lib/reports/template';

export type WeeklyHeaderConfig = {
  title: string;
  header: HeaderItem[];
};

export type WeeklyLayoutConfig = {
  progressEnabled: boolean;
  columns: TemplateColumn[];
  headings: TemplateConfig['headings'];
  footnote: string;
  signLeft: string;
  signRight: string;
};

export type WeeklyProgress = {
  /** false bila minggu ini baru menyimpan header/tata letak saja tanpa mengubah progres. */
  hasProgress?: boolean;
  progress: { percent: number; percentLabel: string; rows: ProgressRow[] };
  sections: TextSection[];
  /** Pengaturan judul & header khusus minggu ini (terpisah dari progres). */
  headerOverride?: WeeklyHeaderConfig | null;
  /** Pengaturan kolom tabel, judul bagian, catatan kaki & TTD khusus minggu ini. */
  templateOverride?: WeeklyLayoutConfig | null;
  /** Kunci template dasar yang dipilih khusus minggu ini ('standar' | id template). */
  templateKey?: string | null;
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Kunci minggu: tanggal Senin (YYYY-MM-DD) dari minggu yang memuat tanggal ini. */
export function weekKey(d: Date): string {
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`;
}

/** Salinan header & judul dari template, dipakai sebagai titik awal minggu yang belum diatur. */
export function weeklyHeaderFromTemplate(cfg: TemplateConfig): WeeklyHeaderConfig {
  return JSON.parse(
    JSON.stringify({
      title: cfg.title,
      header: cfg.header,
    })
  );
}

/** Salinan pengaturan kolom, judul bagian, catatan kaki, dan TTD dari template. */
export function weeklyLayoutFromTemplate(cfg: TemplateConfig): WeeklyLayoutConfig {
  return JSON.parse(
    JSON.stringify({
      progressEnabled: cfg.progress.enabled,
      columns: cfg.columns,
      headings: cfg.headings,
      footnote: cfg.footnote,
      signLeft: cfg.signLeft,
      signRight: cfg.signRight,
    })
  );
}

/** Salinan isian progres dari template, dipakai sebagai titik awal minggu yang belum diatur. */
export function weeklyFromTemplate(cfg: TemplateConfig): WeeklyProgress {
  return JSON.parse(
    JSON.stringify({
      hasProgress: false,
      progress: { percent: cfg.progress.percent, percentLabel: cfg.progress.percentLabel, rows: cfg.progress.rows },
      sections: cfg.sections,
      headerOverride: null,
      templateOverride: null,
      templateKey: null,
    })
  );
}

/** Menggabungkan template dasar dengan pengaturan dinamis minggu ini (header, progres, dan tata letak). */
export function applyWeekly(cfg: TemplateConfig, weekly: WeeklyProgress | null): TemplateConfig {
  if (!weekly) return cfg;

  const nextTitle = weekly.headerOverride?.title ?? cfg.title;
  const nextHeader = Array.isArray(weekly.headerOverride?.header) ? weekly.headerOverride.header : cfg.header;

  const useWeeklyProgress = weekly.hasProgress !== false;
  const nextProgressEnabled =
    weekly.templateOverride?.progressEnabled !== undefined
      ? weekly.templateOverride.progressEnabled
      : cfg.progress.enabled;

  const nextProgress = useWeeklyProgress
    ? {
        enabled: nextProgressEnabled,
        percent: weekly.progress.percent,
        percentLabel: weekly.progress.percentLabel || cfg.progress.percentLabel,
        rows: weekly.progress.rows,
      }
    : {
        ...cfg.progress,
        enabled: nextProgressEnabled,
      };

  const nextSections = useWeeklyProgress ? weekly.sections : cfg.sections;

  const nextColumns = Array.isArray(weekly.templateOverride?.columns) && weekly.templateOverride.columns.length > 0
    ? weekly.templateOverride.columns
    : cfg.columns;
  const nextHeadings = weekly.templateOverride?.headings
    ? { ...cfg.headings, ...weekly.templateOverride.headings }
    : cfg.headings;
  const nextFootnote =
    weekly.templateOverride?.footnote !== undefined ? weekly.templateOverride.footnote : cfg.footnote;
  const nextSignLeft =
    weekly.templateOverride?.signLeft !== undefined ? weekly.templateOverride.signLeft : cfg.signLeft;
  const nextSignRight =
    weekly.templateOverride?.signRight !== undefined ? weekly.templateOverride.signRight : cfg.signRight;

  return {
    ...cfg,
    title: nextTitle,
    header: nextHeader,
    progress: nextProgress,
    sections: nextSections,
    columns: nextColumns,
    headings: nextHeadings,
    footnote: nextFootnote,
    signLeft: nextSignLeft,
    signRight: nextSignRight,
  };
}

type RawProgressJson = Partial<WeeklyProgress['progress']> & {
  _hasProgress?: boolean;
  _header?: WeeklyHeaderConfig | null;
  _layout?: WeeklyLayoutConfig | null;
  _templateKey?: string | null;
};

/** Membaca baris dari database dengan aman (mendukung data lama maupun pengaturan header/template per minggu). */
export function parseWeekly(row: { progress: unknown; sections: unknown } | null): WeeklyProgress | null {
  if (!row) return null;
  const p = (row.progress ?? {}) as RawProgressJson;
  const hasProgress = typeof p._hasProgress === 'boolean' ? p._hasProgress : true;

  const headerOverride =
    p._header && typeof p._header === 'object' && Array.isArray(p._header.header)
      ? {
          title: typeof p._header.title === 'string' ? p._header.title : '',
          header: p._header.header,
        }
      : null;

  const templateOverride =
    p._layout && typeof p._layout === 'object' && Array.isArray(p._layout.columns)
      ? p._layout
      : null;

  return {
    hasProgress,
    progress: {
      percent: typeof p.percent === 'number' ? p.percent : 0,
      percentLabel: typeof p.percentLabel === 'string' ? p.percentLabel : 'S.d saat ini',
      rows: Array.isArray(p.rows) ? p.rows : [],
    },
    sections: Array.isArray(row.sections) ? (row.sections as TextSection[]) : [],
    headerOverride,
    templateOverride,
    templateKey: typeof p._templateKey === 'string' ? p._templateKey : null,
  };
}

/** Menyiapkan payload JSONB untuk disimpan ke tabel report_weekly_progress. */
export function serializeWeeklyForDb(value: WeeklyProgress) {
  return {
    progress: {
      percent: value.progress.percent,
      percentLabel: value.progress.percentLabel,
      rows: value.progress.rows,
      _hasProgress: value.hasProgress ?? true,
      _header: value.headerOverride ?? null,
      _layout: value.templateOverride ?? null,
      _templateKey: value.templateKey ?? null,
    },
    sections: value.sections,
  };
}
