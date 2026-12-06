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
import { applyWeekly, parseWeekly, weekKey, weeklyFromTemplate, type WeeklyProgress } from '@/lib/reports/weekly';
import { WeeklyProgressEditor } from '@/components/reports/WeeklyProgressEditor';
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

  // Isian progres khusus minggu yang sedang dilihat
  const [weekly, setWeekly] = useState<WeeklyProgress | null>(null);
  const [weeklyReady, setWeeklyReady] = useState(true);
  const [weeklyEditing, setWeeklyEditing] = useState(false);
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

      const [{ data: prof }, { data: logbooks }, { data: tpls, error: tplErr }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('logbooks').select('*, attachments(*)').eq('user_id', user.id).order('date', { ascending: true }),
        supabase.from('report_templates').select('id,name,config').order('created_at', { ascending: true }),
      ]);

      if (prof) setProfile(prof as Profile);
      if (logbooks) setLogs(logbooks as Logbook[]);
      if (tplErr) {
        setTemplatesReady(false);
      } else {
        setTemplates((tpls ?? []).map((t) => ({ id: t.id, name: t.name, config: normalizeTemplate(t.config) })));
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

  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    supabase
      .from('report_weekly_progress')
      .select('progress,sections')
      .eq('user_id', profile.id)
      .eq('week_start', currentWeekKey)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        setWeeklyReady(!error);
        setWeekly(error ? null : parseWeekly(data));
      });
    return () => {
      active = false;
    };
  }, [supabase, profile?.id, currentWeekKey]);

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

  const activeConfig = cardItems.find((c) => c.key === activeKey)?.config ?? DEFAULT_TEMPLATE;
  // Mingguan: blok progres memakai isian minggu ini bila ada; tanpa isian, template dipakai apa adanya
  const sheetConfig = tab === 'rentang' ? activeConfig : applyWeekly(activeConfig, weekly);

  const saveWeekly = async (value: WeeklyProgress) => {
    if (!profile?.id) return;
    setSavingWeekly(true);
    const { error } = await supabase.from('report_weekly_progress').upsert(
      {
        user_id: profile.id,
        week_start: currentWeekKey,
        progress: value.progress,
        sections: value.sections,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,week_start' }
    );
    setSavingWeekly(false);
    if (error) {
      toast.error(error.message, 'Progres minggu ini gagal disimpan');
      return;
    }
    setWeekly(value);
    setWeeklyEditing(false);
    toast.success('Progres minggu ini disimpan. Minggu lain tidak berubah.');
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
          <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="kc-btn" onClick={() => shiftWeek(-1)} aria-label="Minggu sebelumnya">
              <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
            </button>
            <span className="kc-small" style={{ fontWeight: 700 }}>{week.label}</span>
            <button type="button" className="kc-btn" onClick={() => shiftWeek(1)} aria-label="Minggu berikutnya" disabled={toIso(week.start) > todayIso()}>
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
            <input type="date" value={anchor} max={todayIso()} onChange={(e) => e.target.value && setAnchor(e.target.value)} aria-label="Pilih tanggal dalam minggu" className="kc-small" />
            <button
              type="button"
              className="kc-btn kc-btn-primary"
              onClick={() => setWeeklyEditing(true)}
              disabled={!weeklyReady || !profile}
              title="Isi persentase, aktivitas, timeline, dan Update/PICA/Next Actions khusus minggu ini"
            >
              <i className="fa-solid fa-sliders" aria-hidden="true"></i> Atur progres minggu ini
            </button>
            <span className="kc-small kc-muted">
              {!weeklyReady
                ? 'Jalankan migrasi 20261206000000_report_weekly_progress.sql untuk menyimpan progres per minggu.'
                : weekly
                  ? 'Progres minggu ini sudah diatur.'
                  : 'Minggu ini memakai isian template.'}
            </span>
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

      {weeklyEditing && (
        <WeeklyProgressEditor
          weekLabel={week.label}
          initial={weekly ?? weeklyFromTemplate(activeConfig)}
          fromTemplate={!weekly}
          saving={savingWeekly}
          onSave={saveWeekly}
          onClose={() => setWeeklyEditing(false)}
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
