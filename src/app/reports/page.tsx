'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PageHead, StatTiles, StatTile, Skeleton } from '@/components/ui/Kit';
import { useToast } from '@/components/feedback/FeedbackProvider';
import { ReportSheet, fmtLong, parseIso, toIso } from '@/components/reports/ReportSheet';
import { TemplateCards, type TemplateCardItem } from '@/components/reports/TemplateCards';
import { DateRangeModal } from '@/components/reports/DateRangeModal';
import { DEFAULT_TEMPLATE, normalizeTemplate, weekNumberOfMonth, type TemplateConfig } from '@/lib/reports/template';
import { exportReportToPdf } from '@/lib/reports/exportPdf';
import { exportReportToWord } from '@/lib/reports/exportWord';
import {
  applyWeekly,
  parseWeekly,
  serializeWeeklyForDb,
  weekKey,
  weeklyFromTemplate,
  weeklyHeaderFromTemplate,
  weeklyLayoutFromTemplate,
  type WeeklyHeaderConfig,
  type WeeklyLayoutConfig,
  type WeeklyProgress,
} from '@/lib/reports/weekly';
import { WeeklyProgressEditor } from '@/components/reports/WeeklyProgressEditor';
import { WeeklyHeaderEditor } from '@/components/reports/WeeklyHeaderEditor';
import { WeeklyLayoutEditor } from '@/components/reports/WeeklyLayoutEditor';
import type { Logbook, Profile } from '@/types/database';

type Tab = 'mingguan' | 'rentang' | 'template';

type SavedTemplate = { id: string; name: string; config: TemplateConfig };

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const todayIso = () => toIso(new Date());
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

export default function ReportsPage() {
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [logs, setLogs] = useState<Logbook[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<Tab>('mingguan');
  const [anchor, setAnchor] = useState<string>(todayIso());
  const [rangeStart, setRangeStart] = useState<string>(toIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [rangeEnd, setRangeEnd] = useState<string>(todayIso());

  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [templatesReady, setTemplatesReady] = useState(true);
  const [activeKey, setActiveKey] = useState<string>('standar');
  const [showRangePicker, setShowRangePicker] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);

  // Pengaturan laporan khusus minggu yang sedang dilihat (disimpan per week_start)
  const [weeklyByStart, setWeeklyByStart] = useState<Record<string, WeeklyProgress>>({});
  const [weeklyReady, setWeeklyReady] = useState(true);
  const [weeklyEditing, setWeeklyEditing] = useState<'header' | 'progress' | 'layout' | null>(null);
  const [savingWeekly, setSavingWeekly] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'template' || qTab === 'rentang' || qTab === 'mingguan') {
        setTab(qTab);
      }
    }
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const [{ data: prof }, { data: logbooks }, { data: tpls, error: tplErr }, { data: weeklies, error: weekErr }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('logbooks').select('*, attachments(*)').eq('user_id', user.id).order('date', { ascending: true }),
        supabase.from('report_templates').select('id,name,config').order('created_at', { ascending: true }),
        supabase.from('report_weekly_progress').select('week_start,progress,sections').eq('user_id', user.id).order('week_start', { ascending: true }),
      ]);

      if (prof) setProfile(prof as Profile);
      if (logbooks) setLogs(logbooks as Logbook[]);
      if (tplErr) {
        setTemplatesReady(false);
      } else {
        setTemplates((tpls ?? []).map((t) => ({ id: t.id, name: t.name, config: normalizeTemplate(t.config) })));
      }
      if (weekErr) {
        setWeeklyReady(false);
      } else {
        setWeeklyReady(true);
        const map: Record<string, WeeklyProgress> = {};
        (weeklies ?? []).forEach((row) => {
          const parsed = parseWeekly(row);
          if (parsed && row.week_start) {
            map[row.week_start] = parsed;
          }
        });
        setWeeklyByStart(map);
      }
      setLoading(false);
    },
    [supabase]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadData(true);
      }
    };
    const handleFocus = () => {
      loadData(true);
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadData]);

  // Periode mingguan: Senin–Minggu dari tanggal jangkar
  const week = useMemo(() => {
    const mon = mondayOf(parseIso(anchor));
    const sun = addDays(mon, 6);
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
    return {
      start: mon,
      end: sun,
      days,
      label: `Minggu ke-${weekNumberOfMonth(mon)} · ${fmtLong(mon)} – ${fmtLong(sun)}`,
    };
  }, [anchor]);

  const currentWeekKey = weekKey(week.start);
  const weekly = weeklyByStart[currentWeekKey] ?? null;

  // Minggu tersimpan paling dekat sebelum minggu aktif (untuk "Salin dari minggu lalu")
  const prevWeeklyEntry = useMemo(() => {
    const keys = Object.keys(weeklyByStart)
      .filter((k) => k < currentWeekKey)
      .sort();
    const prevKey = keys[keys.length - 1];
    if (!prevKey) return null;
    const mon = parseIso(prevKey);
    const sun = addDays(mon, 6);
    return {
      key: prevKey,
      label: `Minggu ke-${weekNumberOfMonth(mon)} · ${fmtLong(mon)} – ${fmtLong(sun)}`,
      data: weeklyByStart[prevKey],
    };
  }, [weeklyByStart, currentWeekKey]);

  // Periode rentang bebas
  const range = useMemo(() => {
    const s = parseIso(rangeStart);
    const e = parseIso(rangeEnd);
    const valid = s.getTime() <= e.getTime() && (e.getTime() - s.getTime()) / 86400000 < 366;
    const count = valid ? Math.round((e.getTime() - s.getTime()) / 86400000) + 1 : 0;
    const days = valid ? Array.from({ length: count }, (_, i) => addDays(s, i)) : [];
    return { start: s, end: e, days, valid, label: valid ? `${fmtLong(s)} – ${fmtLong(e)}` : '' };
  }, [rangeStart, rangeEnd]);

  // Periode yang sedang dicetak (tab template ikut menampilkan pratinjau mingguan)
  const active = tab === 'rentang' ? range : week;
  const startIso = toIso(active.start);
  const endIso = toIso(active.end);

  const periodLogs = useMemo(
    () => (active.start && active.end ? logs.filter((l) => l.date >= startIso && l.date <= endIso) : []),
    [logs, startIso, endIso, active.start, active.end]
  );

  const summary = useMemo(() => {
    const count = (s: Logbook['status']) => periodLogs.filter((l) => l.status === s).length;
    return { total: periodLogs.length, approved: count('approved'), submitted: count('submitted'), rejected: count('rejected') };
  }, [periodLogs]);

  const shiftWeek = (dir: -1 | 1) => setAnchor(toIso(addDays(parseIso(anchor), dir * 7)));

  const cardItems: TemplateCardItem[] = useMemo(
    () => [
      { key: 'standar', name: 'Standar', config: DEFAULT_TEMPLATE, builtIn: true },
      ...templates.map((t) => ({ key: t.id, name: t.name, config: t.config })),
    ],
    [templates]
  );

  // Pada tab Mingguan, setiap minggu dapat memiliki template pilihan, header, progres, dan kolomnya sendiri
  const effectiveTemplateKey = tab === 'mingguan' && weekly?.templateKey ? weekly.templateKey : activeKey;
  const activeConfig = cardItems.find((c) => c.key === effectiveTemplateKey)?.config ?? DEFAULT_TEMPLATE;
  // Mingguan: header, progres, dan tata letak memakai pengaturan minggu ini bila ada; tanpa isian, template dasar dipakai
  const sheetConfig = tab === 'rentang' ? activeConfig : applyWeekly(activeConfig, weekly);

  const persistWeekly = async (nextValue: WeeklyProgress, successMessage: string) => {
    if (!profile?.id) return;
    setSavingWeekly(true);
    const payload = serializeWeeklyForDb(nextValue);
    const { error } = await supabase.from('report_weekly_progress').upsert(
      {
        user_id: profile.id,
        week_start: currentWeekKey,
        progress: payload.progress,
        sections: payload.sections,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,week_start' }
    );
    setSavingWeekly(false);
    if (error) {
      toast.error(error.message, 'Pengaturan minggu ini gagal disimpan');
      return false;
    }
    setWeeklyByStart((prev) => ({ ...prev, [currentWeekKey]: nextValue }));
    toast.success(successMessage);
    return true;
  };

  const baseWeeklyForCurrent = (): WeeklyProgress => {
    const base = weeklyFromTemplate(activeConfig);
    if (!weekly) return base;
    return {
      ...base,
      ...weekly,
      progress: weekly.progress,
      sections: weekly.sections,
    };
  };

  const saveWeekly = async (value: WeeklyProgress) => {
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      ...value,
      hasProgress: true,
    };
    const ok = await persistWeekly(next, 'Progres minggu ini disimpan. Minggu lain tidak berubah.');
    if (ok) setWeeklyEditing(null);
  };

  const resetWeeklyProgress = async () => {
    const templateBase = weeklyFromTemplate(activeConfig);
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      hasProgress: false,
      progress: templateBase.progress,
      sections: templateBase.sections,
    };
    const ok = await persistWeekly(next, 'Progres minggu ini dikembalikan ke bawaan template.');
    if (ok) setWeeklyEditing(null);
  };

  const saveWeeklyHeader = async (headerCfg: WeeklyHeaderConfig) => {
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      headerOverride: headerCfg,
    };
    const ok = await persistWeekly(next, 'Header minggu ini disimpan terpisah. Minggu lain tidak berubah.');
    if (ok) setWeeklyEditing(null);
  };

  const resetWeeklyHeader = async () => {
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      headerOverride: null,
    };
    const ok = await persistWeekly(next, 'Header minggu ini dikembalikan ke bawaan template.');
    if (ok) setWeeklyEditing(null);
  };

  const saveWeeklyLayout = async (layoutCfg: WeeklyLayoutConfig) => {
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      templateOverride: layoutCfg,
    };
    const ok = await persistWeekly(next, 'Kolom & tata letak minggu ini disimpan. Minggu lain tidak berubah.');
    if (ok) setWeeklyEditing(null);
  };

  const resetWeeklyLayout = async () => {
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      templateOverride: null,
    };
    const ok = await persistWeekly(next, 'Kolom & tata letak minggu ini dikembalikan ke bawaan template.');
    if (ok) setWeeklyEditing(null);
  };

  const saveWeeklyTemplateKey = async (tplKey: string) => {
    const next: WeeklyProgress = {
      ...baseWeeklyForCurrent(),
      templateKey: tplKey,
    };
    await persistWeekly(next, 'Template dasar untuk minggu ini diperbarui.');
  };
  const cloneDefault = (): TemplateConfig => JSON.parse(JSON.stringify(DEFAULT_TEMPLATE));

  const openEditor = (key: string) => {
    if (key === 'standar') {
      router.push('/reports/templates/new?from=standar');
    } else {
      router.push(`/reports/templates/${key}`);
    }
  };

  const newTemplate = () => {
    router.push('/reports/templates/new');
  };

  const activate = (key: string, on: boolean) => setActiveKey(on ? key : 'standar');

  const tabBtn = (key: Tab, label: string) => {
    const active = tab === key;
    return (
      <button
        type="button"
        className={`kc-btn transition-all duration-150 cursor-pointer ${
          active
            ? 'kc-btn-primary shadow-xs font-bold !text-white !bg-[#008187] hover:!bg-[#006e73]'
            : 'hover:border-[#008187] hover:text-[#008187] hover:bg-[#008187]/10'
        }`}
        aria-pressed={active}
        onClick={() => setTab(key)}
      >
        {label}
      </button>
    );
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    try {
      const nameSafe = (profile?.name || 'Peserta').trim().replace(/[\s/\\?%*:|"<>]+/g, '_');
      await exportReportToWord({
        config: sheetConfig,
        profile,
        logs: periodLogs,
        daysCount: active.days.length,
        days: active.days,
        periodText: tab === 'rentang' ? range.label : `${fmtLong(week.start)} – ${fmtLong(week.end)}`,
        kindText: tab === 'rentang' ? 'Rentang tanggal' : 'Mingguan',
        filename: `Laporan_Logbook_${nameSafe}_${startIso}_sd_${endIso}.docx`,
      });
      toast.success('File Word laporan berhasil dibuat dan diunduh.');
    } catch (err) {
      console.error('Gagal export Word:', err);
      toast.error('Gagal membuat file Word. Coba lagi.');
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportPdf = async () => {
    const el = document.getElementById('print-area');
    if (!el) return;
    setExportingPdf(true);
    try {
      const nameSafe = (profile?.name || 'Peserta').trim().replace(/[\s/\\?%*:|"<>]+/g, '_');
      const filename = `Laporan_Logbook_${nameSafe}_${startIso}_sd_${endIso}.pdf`;
      await exportReportToPdf(el, filename);
      toast.success('File PDF laporan berhasil dibuat dan diunduh.');
    } catch (err) {
      console.error('Gagal export PDF:', err);
      toast.error('Gagal mengekspor PDF langsung. Anda tetap dapat menggunakan tombol Cetak.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHead
        eyebrow="Laporan"
        title="Cetak laporan"
        lead="Pilih periode dan template, lalu unduh PDF atau cetak langsung."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="kc-btn hover:border-[#008187] hover:text-[#008187]"
              onClick={() => loadData(false)}
              disabled={loading || exportingPdf}
              title="Perbarui data logbook dan lampiran terbaru"
            >
              <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`} aria-hidden="true"></i>
              <span className="hidden sm:inline">Segarkan</span>
            </button>
            <button
              type="button"
              className="kc-btn kc-btn-primary !bg-[#008187] hover:!bg-[#006e73] text-white shadow-2xs font-bold"
              onClick={handleExportPdf}
              disabled={loading || exportingPdf || (tab === 'rentang' && !range.valid)}
              title="Unduh langsung file PDF A4 Landscape kualitas tinggi yang identik dengan pratinjau"
            >
              <i className={`fa-solid ${exportingPdf ? 'fa-circle-notch fa-spin' : 'fa-file-pdf'}`} aria-hidden="true"></i>
              <span>{exportingPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              className="kc-btn hover:border-[#2b579a] hover:text-[#2b579a]"
              onClick={handleExportWord}
              disabled={loading || exportingPdf || exportingWord || (tab === 'rentang' && !range.valid)}
              title="Unduh laporan dalam format Word (.docx)"
            >
              <i className={`fa-solid ${exportingWord ? 'fa-circle-notch fa-spin' : 'fa-file-word'}`} aria-hidden="true"></i>
              <span>{exportingWord ? 'Membuat Word...' : 'Unduh Word'}</span>
            </button>
            <button
              type="button"
              className="kc-btn hover:border-zinc-300"
              onClick={() => window.print()}
              disabled={loading || exportingPdf || (tab === 'rentang' && !range.valid)}
              title="Cetak via dialog browser"
            >
              <i className="fa-solid fa-print" aria-hidden="true"></i>
              <span className="hidden sm:inline">Cetak</span>
            </button>
          </div>
        }
      />

      <section className="kc-card print:hidden" style={{ gap: 12 }}>
        <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {tabBtn('mingguan', 'Mingguan')}
          {tabBtn('rentang', 'Rentang tanggal')}
          {tabBtn('template', 'Template')}
          <span style={{ flex: 1 }} />
        </div>

        {!templatesReady && (
          <p className="kc-small kc-muted" style={{ margin: 0 }}>
            Penyimpanan template belum aktif. Jalankan migrasi <code>20261122000000_report_templates.sql</code> di Supabase. Template standar tetap bisa dipakai.
          </p>
        )}

        {tab === 'mingguan' && (
          <div className="space-y-3">
            <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="kc-btn" onClick={() => shiftWeek(-1)} aria-label="Minggu sebelumnya">
                <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
              </button>
              <span className="kc-small" style={{ fontWeight: 700 }}>{week.label}</span>
              <button type="button" className="kc-btn" onClick={() => shiftWeek(1)} aria-label="Minggu berikutnya" disabled={toIso(week.start) > todayIso()}>
                <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </button>
              <input type="date" value={anchor} max={todayIso()} onChange={(e) => e.target.value && setAnchor(e.target.value)} aria-label="Pilih tanggal dalam minggu" className="kc-small" />
            </div>

            {/* Panel Pengaturan Dinamis Per Minggu (Header terpisah, Progres, dan Template/Kolom) */}
            <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--line-2)] p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-calendar-week text-[#008187] text-xs" aria-hidden="true"></i>
                  <span className="text-xs font-bold text-[var(--ink)]">Pengaturan Laporan Minggu Ini</span>
                </div>
                {!weeklyReady ? (
                  <span className="text-[11px] text-amber-700 font-medium">
                    Tabel progres mingguan belum aktif.
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] text-[var(--ink-2)] flex items-center gap-1.5">
                      <span>Template dasar:</span>
                      <select
                        className="kc-small !py-1 !px-2 text-xs font-semibold"
                        value={effectiveTemplateKey}
                        disabled={savingWeekly || !profile}
                        onChange={(e) => saveWeeklyTemplateKey(e.target.value)}
                      >
                        {cardItems.map((c) => (
                          <option key={c.key} value={c.key}>{c.name}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="text-[11px] font-semibold text-[#008187] hover:underline cursor-pointer"
                      onClick={() => setTab('template')}
                    >
                      Kelola template
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setWeeklyEditing('header')}
                  disabled={!weeklyReady || !profile}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-[#008187] transition text-left cursor-pointer disabled:opacity-50"
                  title="Atur Judul, Program Strategis, PIC, Deskripsi, dan Target khusus minggu ini"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0f2629] flex items-center gap-1.5">
                      <i className="fa-solid fa-heading text-[#008187] text-[11px]" aria-hidden="true"></i>
                      <span>Header &amp; Judul</span>
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {weekly?.headerOverride ? 'Diatur khusus minggu ini' : 'Mengikuti template dasar'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      weekly?.headerOverride ? 'bg-[#008187]/12 text-[#008187]' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {weekly?.headerOverride ? 'Khusus' : 'Default'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWeeklyEditing('progress')}
                  disabled={!weeklyReady || !profile}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-[#008187] transition text-left cursor-pointer disabled:opacity-50"
                  title="Atur persentase, aktivitas, timeline Target/Real, Update, PICA, dan Next Actions minggu ini"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0f2629] flex items-center gap-1.5">
                      <i className="fa-solid fa-bars-progress text-[#008187] text-[11px]" aria-hidden="true"></i>
                      <span>Progres &amp; PICA</span>
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {weekly && weekly.hasProgress !== false
                        ? `Diatur (${weekly.progress.percent}%)`
                        : 'Mengikuti template dasar'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      weekly && weekly.hasProgress !== false ? 'bg-[#008187]/12 text-[#008187]' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {weekly && weekly.hasProgress !== false ? 'Khusus' : 'Default'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWeeklyEditing('layout')}
                  disabled={!weeklyReady || !profile}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-[#008187] transition text-left cursor-pointer disabled:opacity-50"
                  title="Atur kolom tabel logbook, judul bagian, catatan kaki, dan tanda tangan khusus minggu ini"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0f2629] flex items-center gap-1.5">
                      <i className="fa-solid fa-table-columns text-[#008187] text-[11px]" aria-hidden="true"></i>
                      <span>Kolom &amp; TTD</span>
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {weekly?.templateOverride ? 'Diatur khusus minggu ini' : 'Mengikuti template dasar'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      weekly?.templateOverride ? 'bg-[#008187]/12 text-[#008187]' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {weekly?.templateOverride ? 'Khusus' : 'Default'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'rentang' && (
          <div className="flex flex-wrap items-center gap-3">
            {/* Primary Date Range Trigger Button */}
            <button
              type="button"
              onClick={() => setShowRangePicker(true)}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-[14px] bg-white border border-zinc-200 hover:border-[#008187] text-[#0f2629] text-xs font-bold shadow-2xs hover:shadow-xs transition group cursor-pointer"
            >
              <i className="fa-regular fa-calendar-days text-[#008187] text-sm group-hover:scale-110 transition-transform"></i>
              <span>{range.label}</span>
              <span className="text-[11px] font-medium text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full">
                {Math.round((range.end.getTime() - range.start.getTime()) / 86400000) + 1} hari
              </span>
              <i className="fa-solid fa-chevron-down text-[10px] text-zinc-400 group-hover:text-[#008187] transition-colors ml-0.5"></i>
            </button>

            {/* Quick shortcuts */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                className="kc-btn text-xs hover:border-[#008187] hover:text-[#008187]"
                onClick={() => {
                  setRangeStart(toIso(mondayOf(new Date())));
                  setRangeEnd(todayIso());
                }}
              >
                Minggu ini
              </button>
              <button
                type="button"
                className="kc-btn text-xs hover:border-[#008187] hover:text-[#008187]"
                onClick={() => {
                  setRangeStart(toIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
                  setRangeEnd(todayIso());
                }}
              >
                Bulan ini
              </button>
            </div>

            {!range.valid && (
              <span className="kc-small kc-field-error">
                Rentang tidak valid: tanggal awal harus sebelum tanggal akhir (maks. 1 tahun).
              </span>
            )}
          </div>
        )}

        <StatTiles>
          <StatTile icon="fa-solid fa-book" label="Logbook" value={summary.total} />
          <StatTile icon="fa-solid fa-circle-check" label="Disetujui" value={summary.approved} />
          <StatTile icon="fa-regular fa-clock" label="Menunggu" value={summary.submitted} />
          <StatTile icon="fa-solid fa-rotate-left" label="Revisi" value={summary.rejected} />
        </StatTiles>
      </section>

      {tab === 'template' && (
        <div className="space-y-4 print:hidden">
          <TemplateCards
            items={cardItems}
            activeKey={activeKey}
            editingKey={null}
            onActivate={activate}
            onEdit={openEditor}
            onNew={newTemplate}
          />
          <p className="kc-eyebrow" style={{ margin: 0 }}>
            Pratinjau (template aktif, minggu berjalan)
          </p>
        </div>
      )}

      {loading ? (
        <Skeleton height={420} />
      ) : tab === 'rentang' && !range.valid ? null : (
        <ReportSheet
          config={sheetConfig}
          profile={profile}
          logs={periodLogs}
          days={active.days}
          periodText={tab === 'rentang' ? range.label : `${fmtLong(week.start)} – ${fmtLong(week.end)}`}
          kindText={tab === 'rentang' ? 'Rentang tanggal' : 'Mingguan'}
        />
      )}

      {weeklyEditing === 'header' && (
        <WeeklyHeaderEditor
          weekLabel={week.label}
          days={week.days}
          profile={profile}
          periodText={`${fmtLong(week.start)} – ${fmtLong(week.end)}`}
          initial={weekly?.headerOverride ?? weeklyHeaderFromTemplate(activeConfig)}
          isCustom={!!weekly?.headerOverride}
          hasPrevWeek={!!prevWeeklyEntry}
          prevWeekLabel={prevWeeklyEntry?.label ?? null}
          onCopyPrev={() => {
            if (!prevWeeklyEntry) return null;
            return prevWeeklyEntry.data.headerOverride ?? weeklyHeaderFromTemplate(activeConfig);
          }}
          onReset={resetWeeklyHeader}
          saving={savingWeekly}
          onSave={saveWeeklyHeader}
          onClose={() => setWeeklyEditing(null)}
        />
      )}

      {weeklyEditing === 'progress' && (
        <WeeklyProgressEditor
          weekLabel={week.label}
          days={week.days}
          initial={weekly && weekly.hasProgress !== false ? weekly : weeklyFromTemplate(activeConfig)}
          fromTemplate={!weekly || weekly.hasProgress === false}
          hasPrevWeek={!!prevWeeklyEntry && prevWeeklyEntry.data.hasProgress !== false}
          prevWeekLabel={prevWeeklyEntry?.label ?? null}
          onCopyPrev={() => {
            if (!prevWeeklyEntry) return null;
            return { progress: prevWeeklyEntry.data.progress, sections: prevWeeklyEntry.data.sections };
          }}
          onReset={resetWeeklyProgress}
          saving={savingWeekly}
          onSave={saveWeekly}
          onClose={() => setWeeklyEditing(null)}
        />
      )}

      {weeklyEditing === 'layout' && (
        <WeeklyLayoutEditor
          weekLabel={week.label}
          initial={weekly?.templateOverride ?? weeklyLayoutFromTemplate(activeConfig)}
          isCustom={!!weekly?.templateOverride}
          onReset={resetWeeklyLayout}
          saving={savingWeekly}
          onSave={saveWeeklyLayout}
          onClose={() => setWeeklyEditing(null)}
        />
      )}

      <DateRangeModal
        isOpen={showRangePicker}
        onClose={() => setShowRangePicker(false)}
        startDate={rangeStart}
        endDate={rangeEnd}
        onApply={(start, end) => {
          setRangeStart(start);
          setRangeEnd(end);
        }}
      />
    </div>
  );
}
