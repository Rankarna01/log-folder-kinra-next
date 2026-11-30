'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/feedback/FeedbackProvider';
import { PageHead, Skeleton, EmptyState } from '@/components/ui/Kit';
import { ReportSheet, NAMES_ID, fmtLong, parseIso, toIso } from '@/components/reports/ReportSheet';
import { DEFAULT_TEMPLATE, normalizeTemplate, weekNumberOfMonth, type TemplateConfig } from '@/lib/reports/template';
import type { Logbook, Mentor, Profile } from '@/types/database';

type SavedTemplate = { id: string; name: string; config: TemplateConfig };
type Period = { start: Date; end: Date; days: Date[]; label: string; kind: string; valid: boolean };
type Week = { no: number; start: Date; end: Date; workdays: string[] };

const norm = (s?: string | null) => (s || '').trim().toLowerCase();
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const isWorkday = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;
const todayIso = () => toIso(new Date());
const shortDate = (iso?: string | null) => {
  if (!iso) return '–';
  const d = parseIso(iso);
  return `${d.getDate()} ${NAMES_ID[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
};

/** Minggu ke-1..n dalam satu bulan (Senin–Minggu), dipotong pada batas bulan. */
function weeksOfMonth(year: number, month: number): Week[] {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const weeks: Week[] = [];
  for (let mon = mondayOf(first); mon <= last; mon = addDays(mon, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((d) => d.getMonth() === month);
    const workdays = days.filter(isWorkday).map(toIso);
    if (workdays.length === 0) continue;
    weeks.push({ no: weekNumberOfMonth(mon < first ? first : mon), start: days[0], end: days[days.length - 1], workdays });
  }
  return weeks;
}

const rangeDays = (s: Date, e: Date) => {
  const count = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(s, i));
};

/**
 * Review logbook untuk mentor:
 * - daftar anak magang bimbingan sebagai kartu, dengan rekap pengisian per minggu;
 * - klik kartu: pratinjau laporan sesuai template, bisa ganti minggu ke-berapa atau rentang tanggal.
 */
export default function MentorReviewPage() {
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<Profile | null>(null);
  const [interns, setInterns] = useState<Profile[]>([]);
  const [logs, setLogs] = useState<Logbook[]>([]);
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);

  const [month, setMonth] = useState(() => {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth() };
  });

  // Anak magang yang sedang dibuka (dari kartu atau ?peserta=)
  const [internId, setInternId] = useState<string>(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('peserta') ?? ''
  );
  const [weekNo, setWeekNo] = useState<number | null>(null);
  const [useRange, setUseRange] = useState(false);
  const [rangeStart, setRangeStart] = useState<string>(toIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [rangeEnd, setRangeEnd] = useState<string>(todayIso());
  const [templateKey, setTemplateKey] = useState<string>('standar');

  // Minta revisi
  const [revisingId, setRevisingId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [savingRevision, setSavingRevision] = useState(false);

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

      const [{ data: prof }, { data: mentorRows }, { data: people }, { data: tpls }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('mentors').select('*'),
        supabase.from('profiles').select('*').eq('role', 'participant').order('name'),
        supabase.from('report_templates').select('id,name,config').order('created_at', { ascending: true }),
      ]);

      // Anak magang bimbingan: cocokkan lewat mentor_id atau nama mentor (sama dengan halaman mentor lain)
      const all = (people as Profile[]) || [];
      const myName = norm(prof?.name);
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
      setMe((prof as Profile) ?? null);
      setInterns(scoped);
      setLogs(rows);
      setTemplates((tpls ?? []).map((t) => ({ id: t.id, name: t.name, config: normalizeTemplate(t.config) })));
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  const today = todayIso();
  const weeks = useMemo(() => weeksOfMonth(month.y, month.m), [month]);

  const datesByUser = useMemo(() => {
    const map = new Map<string, Set<string>>();
    logs.forEach((l) => {
      if (!map.has(l.user_id)) map.set(l.user_id, new Set());
      map.get(l.user_id)!.add(l.date);
    });
    return map;
  }, [logs]);

  // Rekap pengisian minggu ke-1..n per anak magang
  const recap = useMemo(
    () =>
      interns.map((p) => {
        const dates = datesByUser.get(p.id) ?? new Set<string>();
        const cells = weeks.map((w) => {
          const due = w.workdays.filter((d) => d <= today).length;
          const filled = w.workdays.filter((d) => dates.has(d)).length;
          const future = due === 0;
          const tone = future ? 'ml-future' : filled === 0 ? 'ml-miss' : filled >= due ? 'ml-ok' : 'ml-part';
          return { no: w.no, filled, total: w.workdays.length, future, tone };
        });
        return { profile: p, cells };
      }),
    [interns, datesByUser, weeks, today]
  );

  const missingByWeek = useMemo(
    () =>
      weeks.map((w, i) => ({
        no: w.no,
        future: recap.every((r) => r.cells[i].future),
        names: recap.filter((r) => !r.cells[i].future && r.cells[i].filled === 0).map((r) => r.profile.name),
      })),
    [weeks, recap]
  );

  // Ringkasan per kartu
  const cardStats = useMemo(() => {
    const out: Record<string, { total: number; bukti: number; minutes: number; last: string | null }> = {};
    logs.forEach((l) => {
      const s = (out[l.user_id] ??= { total: 0, bukti: 0, minutes: 0, last: null });
      s.total += 1;
      s.bukti += l.attachments?.length ?? 0;
      s.minutes += l.duration_minutes || 0;
      if (!s.last || l.date > s.last) s.last = l.date;
    });
    return out;
  }, [logs]);

  const shiftMonth = (dir: -1 | 1) => {
    setWeekNo(null);
    setMonth(({ y, m }) => {
      const d = new Date(y, m + dir, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };

  const openIntern = (id: string) => {
    setInternId(id);
    setRevisingId(null);
    window.history.replaceState(null, '', id ? `/mentor/review?peserta=${id}` : '/mentor/review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Minggu yang dipilih: default minggu berjalan, atau minggu terakhir di bulan itu
  const activeWeek =
    weeks.find((w) => w.no === weekNo) ??
    weeks.find((w) => toIso(w.start) <= today && today <= toIso(w.end)) ??
    weeks[weeks.length - 1];

  const period: Period = useMemo(() => {
    if (useRange) {
      const s = parseIso(rangeStart);
      const e = parseIso(rangeEnd);
      const valid = s <= e && (e.getTime() - s.getTime()) / 86400000 < 366;
      return { start: s, end: e, days: valid ? rangeDays(s, e) : [], label: valid ? `${fmtLong(s)} – ${fmtLong(e)}` : '', kind: 'Rentang tanggal', valid };
    }
    const w = activeWeek;
    return {
      start: w.start,
      end: w.end,
      days: rangeDays(w.start, w.end),
      label: `Minggu ke-${w.no} ${NAMES_ID[month.m]} ${month.y} · ${fmtLong(w.start)} – ${fmtLong(w.end)}`,
      kind: `Mingguan (minggu ke-${w.no})`,
      valid: true,
    };
  }, [useRange, rangeStart, rangeEnd, activeWeek, month]);

  const intern = interns.find((p) => p.id === internId) ?? null;
  const internLogs = useMemo(() => {
    const s = toIso(period.start);
    const e = toIso(period.end);
    return logs.filter((l) => l.user_id === internId && l.date >= s && l.date <= e);
  }, [logs, internId, period]);

  const templateConfig =
    templateKey === 'standar' ? DEFAULT_TEMPLATE : templates.find((t) => t.id === templateKey)?.config ?? DEFAULT_TEMPLATE;

  const sendRevision = async (logId: string) => {
    setSavingRevision(true);
    const reviewer = me?.name || 'Mentor Pembimbing';
    const note = revisionNote.trim() || 'Perlu perbaikan deskripsi kegiatan.';
    const reviewedAt = new Date().toISOString();
    const { error } = await supabase
      .from('logbooks')
      .update({ status: 'rejected', review_notes: note, reviewed_at: reviewedAt, reviewed_by: reviewer })
      .eq('id', logId);
    setSavingRevision(false);
    if (error) {
      toast.error(error.message, 'Catatan revisi gagal dikirim');
      return;
    }
    setLogs((list) =>
      list.map((l) => (l.id === logId ? { ...l, status: 'rejected', review_notes: note, reviewed_at: reviewedAt, reviewed_by: reviewer } : l))
    );
    setRevisingId(null);
    setRevisionNote('');
    toast.success('Catatan revisi dikirim ke anak magang.');
  };

  if (loading) return <Skeleton height={420} />;

  // ---------------- Detail: laporan satu anak magang ----------------
  if (intern) {
    return (
      <div className="space-y-5">
        <PageHead
          eyebrow="Review logbook"
          title={intern.name}
          lead={`${intern.division || '–'} · NIK ${intern.nim_nik || '–'}`}
          actions={
            <>
              <button type="button" className="kc-btn" onClick={() => openIntern('')}>
                <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> Semua anak magang
              </button>
              <button type="button" className="kc-btn kc-btn-primary" onClick={() => window.print()} disabled={!period.valid}>
                <i className="fa-solid fa-print" aria-hidden="true"></i> Cetak PDF
              </button>
            </>
          }
        />

        <section className="kc-card print:hidden" style={{ gap: 12 }}>
          <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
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
            <label className="kc-small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              Template
              <select className="kc-small" value={templateKey} onChange={(e) => setTemplateKey(e.target.value)}>
                <option value="standar">Standar</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8 }}>
            {weeks.map((w) => {
              const filled = w.workdays.filter((d) => datesByUser.get(intern.id)?.has(d)).length;
              const selected = !useRange && w.no === activeWeek.no;
              return (
                <button
                  key={w.no}
                  type="button"
                  className={`kc-btn ${selected ? 'kc-btn-primary' : ''}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setUseRange(false);
                    setWeekNo(w.no);
                  }}
                >
                  Minggu {w.no}
                  <small style={{ opacity: 0.8, marginLeft: 4 }}>
                    {w.start.getDate()}–{w.end.getDate()} · {filled}/{w.workdays.length}
                  </small>
                </button>
              );
            })}
            <button type="button" className={`kc-btn ${useRange ? 'kc-btn-primary' : ''}`} aria-pressed={useRange} onClick={() => setUseRange(true)}>
              Rentang tanggal
            </button>
          </div>

          {useRange && (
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

          <p className="kc-small" style={{ margin: 0, fontWeight: 700 }}>{period.label}</p>
        </section>

        {period.valid && (
          <ReportSheet
            config={templateConfig}
            profile={intern}
            logs={internLogs}
            days={period.days}
            periodText={`${fmtLong(period.start)} – ${fmtLong(period.end)}`}
            kindText={period.kind}
          />
        )}

        {internLogs.length > 0 && (
          <section className="kc-card print:hidden" style={{ gap: 10 }}>
            <p className="kc-eyebrow" style={{ margin: 0 }}>Tinjau logbook periode ini</p>
            <ul className="kc-attn" style={{ margin: 0 }}>
              {internLogs.map((l) => (
                <li key={l.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                  <div className="kc-card-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <b>{shortDate(l.date)} · {l.title}</b>
                      {l.status === 'rejected' && l.review_notes && (
                        <small style={{ display: 'block', color: '#b91c1c' }}>Revisi diminta: {l.review_notes}</small>
                      )}
                    </div>
                    {revisingId !== l.id && (
                      <button type="button" className="kc-btn" onClick={() => { setRevisingId(l.id); setRevisionNote(''); }}>
                        <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Minta revisi
                      </button>
                    )}
                  </div>
                  {revisingId === l.id && (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <textarea
                        rows={2}
                        value={revisionNote}
                        onChange={(e) => setRevisionNote(e.target.value)}
                        placeholder="Tulis catatan revisi untuk anak magang"
                        className="w-full rounded-[12px] bg-[#F4F7F6] border-0 px-3 py-2 text-xs text-[#111827]"
                      />
                      <div className="kc-card-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                        <button type="button" className="kc-btn" onClick={() => setRevisingId(null)} disabled={savingRevision}>Batal</button>
                        <button type="button" className="kc-btn kc-btn-danger" onClick={() => sendRevision(l.id)} disabled={savingRevision}>
                          {savingRevision ? 'Mengirim…' : 'Kirim revisi'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <MentorStyles />
      </div>
    );
  }

  // ---------------- Daftar: kartu anak magang + rekap mingguan ----------------
  return (
    <div className="space-y-5">
      <PageHead
        eyebrow="Portal mentor"
        title="Review Logbook"
        lead="Pilih anak magang untuk melihat laporan logbooknya sesuai template, per minggu atau rentang tanggal."
      />

      {interns.length === 0 ? (
        <EmptyState>Belum ada anak magang bimbingan.</EmptyState>
      ) : (
        <>
          <section className="kc-card" style={{ gap: 12 }}>
            <div className="kc-card-row" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
              <div>
                <p className="kc-eyebrow" style={{ margin: 0 }}>Rekap pengisian per minggu</p>
                <p className="kc-small kc-muted" style={{ margin: '4px 0 0' }}>
                  Hari kerja (Senin–Jumat) yang sudah terisi. Merah berarti belum mengisi sama sekali.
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

          <div className="kc-grid">
            {recap.map(({ profile: p, cells }) => {
              const s = cardStats[p.id] ?? { total: 0, bukti: 0, minutes: 0, last: null };
              return (
                <article key={p.id} className="kc-card" style={{ cursor: 'pointer' }} onClick={() => openIntern(p.id)}>
                  <div className="kc-card-head">
                    <div className="kc-avatar" aria-hidden="true">{p.name.charAt(0).toUpperCase()}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <h3>{p.name}</h3>
                      <p>{p.position || 'Peserta Magang'}</p>
                    </div>
                  </div>

                  <ul className="kc-info">
                    <li>
                      <i className="fa-solid fa-building" aria-hidden="true"></i>
                      <span>{p.division || '–'}</span>
                    </li>
                    <li>
                      <i className="fa-regular fa-id-card" aria-hidden="true"></i>
                      <span>NIK {p.nim_nik || '–'}</span>
                    </li>
                  </ul>

                  <div className="ml-weeks" aria-label={`Pengisian ${NAMES_ID[month.m]} ${month.y}`}>
                    {cells.map((c) => (
                      <span key={c.no} className={`ml-cell ${c.tone}`} title={`Minggu ${c.no}`}>
                        M{c.no} {c.future ? '–' : `${c.filled}/${c.total}`}
                      </span>
                    ))}
                  </div>

                  <div className="kc-stats">
                    <div><span>Logbook</span><b>{s.total}</b></div>
                    <div><span>Bukti</span><b>{s.bukti}</b></div>
                    <div><span>Jam</span><b>{Math.round(s.minutes / 60)}</b></div>
                  </div>

                  <div className="kc-card-foot">
                    <span className="kc-small kc-muted">Terakhir mengisi: {shortDate(s.last)}</span>
                    <button
                      type="button"
                      className="kc-btn kc-btn-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        openIntern(p.id);
                      }}
                    >
                      Lihat laporan <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
      <MentorStyles />
    </div>
  );
}

function MentorStyles() {
  return (
    <style>{`
      .ml-weeks { display: flex; flex-wrap: wrap; gap: 6px; }
      .ml-cell { display: inline-block; padding: 3px 9px; border-radius: 999px; font-weight: 700; font-size: 11.5px; }
      .ml-ok { background: #dcfce7; color: #166534; }
      .ml-part { background: #fef3c7; color: #92400e; }
      .ml-miss { background: #fee2e2; color: #b91c1c; }
      .ml-future { background: #f3f4f6; color: #9ca3af; }
      .ml-missing { display: grid; gap: 4px; font-size: 12px; }
      .ml-good-text { color: #166534; }
      .ml-bad-text { color: #b91c1c; }
    `}</style>
  );
}
