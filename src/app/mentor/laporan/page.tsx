'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PageHead, Skeleton, EmptyState } from '@/components/ui/Kit';
import { ReportSheet, NAMES_ID, fmtLong, parseIso, toIso } from '@/components/reports/ReportSheet';
import { DEFAULT_TEMPLATE, normalizeTemplate, weekNumberOfMonth, type TemplateConfig } from '@/lib/reports/template';
import type { Logbook, Mentor, Profile } from '@/types/database';

type Mode = 'mingguan' | 'rentang';
type SavedTemplate = { id: string; name: string; config: TemplateConfig };

const norm = (s?: string | null) => (s || '').trim().toLowerCase();
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const todayIso = () => toIso(new Date());
const isWorkday = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;

/** Minggu-minggu dalam satu bulan (Senin–Minggu), hanya hari kerja yang masuk bulan itu. */
function weeksOfMonth(year: number, month: number) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const weeks: { no: number; start: Date; end: Date; workdays: string[] }[] = [];
  for (let mon = mondayOf(first); mon <= last; mon = addDays(mon, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((d) => d.getMonth() === month);
    const workdays = days.filter(isWorkday).map(toIso);
    if (workdays.length === 0) continue;
    weeks.push({ no: weekNumberOfMonth(mon < first ? first : mon), start: days[0], end: days[days.length - 1], workdays });
  }
  return weeks;
}

/** Laporan logbook per anak magang untuk mentor: rekap pengisian mingguan dan pratinjau cetak. */
export default function MentorLaporanPage() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [interns, setInterns] = useState<Profile[]>([]);
  const [logs, setLogs] = useState<Logbook[]>([]);
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);

  // Rekap bulanan
  const [month, setMonth] = useState(() => {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth() };
  });

  // Pratinjau per anak magang
  const [internId, setInternId] = useState<string>('');
  const [mode, setMode] = useState<Mode>('mingguan');
  const [anchor, setAnchor] = useState<string>(todayIso());
  const [rangeStart, setRangeStart] = useState<string>(toIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [rangeEnd, setRangeEnd] = useState<string>(todayIso());
  const [templateKey, setTemplateKey] = useState<string>('standar');

  useEffect(() => {
    let active = true;
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }

      const [{ data: me }, { data: mentorRows }, { data: people }, { data: tpls }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('mentors').select('*'),
        supabase.from('profiles').select('*').eq('role', 'participant').order('name'),
        supabase.from('report_templates').select('id,name,config').order('created_at', { ascending: true }),
      ]);

      // Anak magang bimbingan: cocokkan lewat mentor_id atau nama mentor (sama dengan halaman mentor lain)
      const all = (people as Profile[]) || [];
      const myName = norm(me?.name);
      const myMentor = ((mentorRows as Mentor[]) || []).find(
        (m) => norm(m.email) === norm(user.email) || norm(m.name) === myName
      );
      const mine = all.filter(
        (p) =>
          (myMentor && p.mentor_id === myMentor.id) ||
          (p.mentor_name && (norm(p.mentor_name) === myName || norm(p.mentor_name) === norm(myMentor?.name)))
      );
      const scoped = mine.length > 0 ? mine : all;

      let rows: Logbook[] = [];
      if (scoped.length > 0) {
        const { data } = await supabase
          .from('logbooks')
          .select('*, attachments(*)')
          .in('user_id', scoped.map((p) => p.id))
          .order('date', { ascending: true });
        rows = (data as Logbook[]) || [];
      }

      if (!active) return;
      setInterns(scoped);
      setLogs(rows);
      setTemplates((tpls ?? []).map((t) => ({ id: t.id, name: t.name, config: normalizeTemplate(t.config) })));
      setInternId((cur) => cur || scoped[0]?.id || '');
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  // ---- Rekap pengisian minggu ke-1..n dalam bulan
  const weeks = useMemo(() => weeksOfMonth(month.y, month.m), [month]);
  const today = todayIso();

  const recap = useMemo(() => {
    const datesByUser = new Map<string, Set<string>>();
    logs.forEach((l) => {
      if (!datesByUser.has(l.user_id)) datesByUser.set(l.user_id, new Set());
      datesByUser.get(l.user_id)!.add(l.date);
    });
    return interns.map((p) => {
      const dates = datesByUser.get(p.id) ?? new Set<string>();
      const cells = weeks.map((w) => {
        const due = w.workdays.filter((d) => d <= today);
        const filled = w.workdays.filter((d) => dates.has(d)).length;
        const future = due.length === 0;
        return { no: w.no, filled, total: w.workdays.length, due: due.length, future };
      });
      const missingWeeks = cells.filter((c) => !c.future && c.filled === 0).map((c) => c.no);
      return { profile: p, cells, missingWeeks };
    });
  }, [interns, logs, weeks, today]);

  const missingByWeek = useMemo(
    () =>
      weeks.map((w, i) => ({
        no: w.no,
        names: recap.filter((r) => !r.cells[i].future && r.cells[i].filled === 0).map((r) => r.profile.name),
        future: recap.every((r) => r.cells[i].future),
      })),
    [weeks, recap]
  );

  const shiftMonth = (dir: -1 | 1) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + dir, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  // ---- Pratinjau laporan per anak magang
  const intern = interns.find((p) => p.id === internId) ?? null;

  const period = useMemo(() => {
    if (mode === 'mingguan') {
      const mon = mondayOf(parseIso(anchor));
      const sun = addDays(mon, 6);
      return {
        start: mon,
        end: sun,
        days: Array.from({ length: 7 }, (_, i) => addDays(mon, i)),
        label: `Minggu ke-${weekNumberOfMonth(mon)} · ${fmtLong(mon)} – ${fmtLong(sun)}`,
        valid: true,
      };
    }
    const s = parseIso(rangeStart);
    const e = parseIso(rangeEnd);
    const valid = s.getTime() <= e.getTime() && (e.getTime() - s.getTime()) / 86400000 < 366;
    const count = valid ? Math.round((e.getTime() - s.getTime()) / 86400000) + 1 : 0;
    return {
      start: s,
      end: e,
      days: valid ? Array.from({ length: count }, (_, i) => addDays(s, i)) : [],
      label: valid ? `${fmtLong(s)} – ${fmtLong(e)}` : '',
      valid,
    };
  }, [mode, anchor, rangeStart, rangeEnd]);

  const internLogs = useMemo(() => {
    const s = toIso(period.start);
    const e = toIso(period.end);
    return logs.filter((l) => l.user_id === internId && l.date >= s && l.date <= e);
  }, [logs, internId, period]);

  const templateConfig =
    templateKey === 'standar' ? DEFAULT_TEMPLATE : templates.find((t) => t.id === templateKey)?.config ?? DEFAULT_TEMPLATE;

  if (loading) return <Skeleton height={420} />;

  return (
    <div className="space-y-5">
      <PageHead
        eyebrow="Portal Mentor"
        title="Laporan Anak Magang"
        lead="Pantau pengisian logbook per minggu dan cetak laporan tiap anak magang bimbingan."
        actions={
          <button
            type="button"
            className="kc-btn kc-btn-primary"
            onClick={() => window.print()}
            disabled={!intern || !period.valid}
          >
            <i className="fa-solid fa-print" aria-hidden="true"></i> Cetak PDF
          </button>
        }
      />

      {interns.length === 0 ? (
        <EmptyState>Belum ada anak magang bimbingan.</EmptyState>
      ) : (
        <>
          {/* Rekap pengisian mingguan */}
          <section className="kc-card print:hidden" style={{ gap: 12 }}>
            <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
              <div>
                <p className="kc-eyebrow" style={{ margin: 0 }}>Rekap pengisian logbook</p>
                <p className="kc-small kc-muted" style={{ margin: '4px 0 0' }}>
                  Hari kerja (Senin–Jumat) yang sudah terisi per minggu. Merah berarti belum mengisi sama sekali.
                </p>
              </div>
              <div className="kc-card-row" style={{ gap: 8 }}>
                <button type="button" className="kc-btn" onClick={() => shiftMonth(-1)} aria-label="Bulan sebelumnya">
                  <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
                </button>
                <span className="kc-small" style={{ fontWeight: 700, minWidth: 130, textAlign: 'center' }}>
                  {NAMES_ID[month.m]} {month.y}
                </span>
                <button type="button" className="kc-btn" onClick={() => shiftMonth(1)} aria-label="Bulan berikutnya">
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="ml-table">
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>Anak magang</th>
                    {weeks.map((w) => (
                      <th key={w.no}>
                        Minggu {w.no}
                        <small>{w.start.getDate()}–{w.end.getDate()} {NAMES_ID[w.end.getMonth()].slice(0, 3)}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recap.map((r) => (
                    <tr key={r.profile.id}>
                      <td style={{ textAlign: 'left' }}>
                        <button type="button" className="ml-name" onClick={() => setInternId(r.profile.id)}>
                          {r.profile.name}
                        </button>
                        <small>NIK {r.profile.nim_nik || '–'}</small>
                      </td>
                      {r.cells.map((c) => {
                        const cls = c.future ? 'ml-future' : c.filled === 0 ? 'ml-miss' : c.filled >= c.due ? 'ml-ok' : 'ml-part';
                        return (
                          <td key={c.no}>
                            <span className={`ml-cell ${cls}`}>{c.future ? '–' : `${c.filled}/${c.total}`}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ml-missing">
              {missingByWeek.map((m) => (
                <div key={m.no}>
                  <b>Minggu {m.no}:</b>{' '}
                  {m.future ? (
                    <span className="kc-muted">belum berjalan</span>
                  ) : m.names.length === 0 ? (
                    <span className="ml-good-text">semua sudah mengisi</span>
                  ) : (
                    <span className="ml-bad-text">belum mengisi — {m.names.join(', ')}</span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Pratinjau laporan per anak magang */}
          <section className="kc-card print:hidden" style={{ gap: 12 }}>
            <p className="kc-eyebrow" style={{ margin: 0 }}>Pratinjau laporan per anak magang</p>
            <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 10 }}>
              <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                Anak magang
                <select className="kc-small" value={internId} onChange={(e) => setInternId(e.target.value)}>
                  {interns.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                Template
                <select className="kc-small" value={templateKey} onChange={(e) => setTemplateKey(e.target.value)}>
                  <option value="standar">Standar</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
              <button type="button" className="kc-btn" aria-pressed={mode === 'mingguan'} onClick={() => setMode('mingguan')}>
                Mingguan
              </button>
              <button type="button" className="kc-btn" aria-pressed={mode === 'rentang'} onClick={() => setMode('rentang')}>
                Rentang tanggal
              </button>
            </div>

            {mode === 'mingguan' ? (
              <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="kc-btn" onClick={() => setAnchor(toIso(addDays(parseIso(anchor), -7)))} aria-label="Minggu sebelumnya">
                  <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
                </button>
                <span className="kc-small" style={{ fontWeight: 700 }}>{period.label}</span>
                <button
                  type="button"
                  className="kc-btn"
                  onClick={() => setAnchor(toIso(addDays(parseIso(anchor), 7)))}
                  aria-label="Minggu berikutnya"
                  disabled={toIso(addDays(period.start, 7)) > today}
                >
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
                </button>
                <input type="date" value={anchor} max={today} onChange={(e) => e.target.value && setAnchor(e.target.value)} className="kc-small" aria-label="Pilih tanggal dalam minggu" />
              </div>
            ) : (
              <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  Dari
                  <input type="date" value={rangeStart} max={rangeEnd} onChange={(e) => e.target.value && setRangeStart(e.target.value)} className="kc-small" />
                </label>
                <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  Sampai
                  <input type="date" value={rangeEnd} min={rangeStart} max={today} onChange={(e) => e.target.value && setRangeEnd(e.target.value)} className="kc-small" />
                </label>
                {!period.valid && <span className="kc-small kc-field-error">Rentang tidak valid (maks. 1 tahun).</span>}
              </div>
            )}
          </section>

          {intern && period.valid && (
            <ReportSheet
              config={templateConfig}
              profile={intern}
              logs={internLogs}
              days={period.days}
              periodText={mode === 'mingguan' ? `${fmtLong(period.start)} – ${fmtLong(period.end)}` : period.label}
              kindText={mode === 'mingguan' ? 'Mingguan' : 'Rentang tanggal'}
            />
          )}
        </>
      )}

      <style>{`
        .ml-table { width: 100%; border-collapse: collapse; font-size: 12px; }
        .ml-table th, .ml-table td { border-bottom: 1px solid var(--line-2, #e5e7eb); padding: 8px 10px; text-align: center; vertical-align: middle; }
        .ml-table th { font-weight: 700; white-space: nowrap; }
        .ml-table th small, .ml-table td small { display: block; font-weight: 400; opacity: .7; font-size: 10.5px; }
        .ml-name { background: none; border: 0; padding: 0; font-weight: 700; cursor: pointer; text-align: left; color: inherit; }
        .ml-name:hover { text-decoration: underline; }
        .ml-cell { display: inline-block; min-width: 46px; padding: 3px 8px; border-radius: 999px; font-weight: 700; font-size: 11.5px; }
        .ml-ok { background: #dcfce7; color: #166534; }
        .ml-part { background: #fef3c7; color: #92400e; }
        .ml-miss { background: #fee2e2; color: #b91c1c; }
        .ml-future { background: transparent; color: #9ca3af; }
        .ml-missing { display: grid; gap: 4px; font-size: 12px; }
        .ml-good-text { color: #166534; }
        .ml-bad-text { color: #b91c1c; }
      `}</style>
    </div>
  );
}
