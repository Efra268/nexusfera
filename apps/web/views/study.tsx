'use client';
import { AlertTriangle, BellRing, BookText, CalendarClock, CalendarDays, Check, Copy, Download, FileDown, Flame, GraduationCap, ListTodo, MapPin, Pause, Pencil, Play, Plus, RotateCcw, Search, Sparkles, Timer, Trash2, Video } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, memo, useMemo } from 'react';
import { Dialog, Empty, Load } from '@/components/ui';
import { api, useApi, useApp } from '@/lib/client';
import { removeOffline, saveOffline, sendOrQueue, useSaved } from '@/lib/offline';
import type { Key } from '@/lib/i18n';
import { TOPICS, topicColor } from '@/lib/topics';
import { download, noteMarkdown, scheduleCsv, scheduleIcs } from '@/lib/export';

type Note = { id: string; title: string; body: string; material_id: string | null; updated_at: string };
type Task = { id: string; title: string; subject: string; priority: 'low' | 'med' | 'high'; kind: 'task' | 'exam'; due_at: string | null; done: boolean; remind: boolean };
type Mat = { id: string; title: string };
type Klass = { id: string; subject: string; title: string; weekday: number; start_min: number; end_min: number; location: string; modality: 'virtual' | 'presential'; teacher: string; start_date: string | null; end_date: string | null };
type Exam = { id: string; class_id: string | null; title: string; subject: string; at: string; location: string; note: string; remind: boolean; offsets: number[]; reminded: number[] };
const OFFSETS: [number, Key][] = [[10080, 'off_7d'], [4320, 'off_3d'], [1440, 'off_24h']];
const ymd = (d: string | null) => (d ? d.slice(0, 10) : '');
const PRIOS: ['low' | 'med' | 'high', Key][] = [['high', 'prio_high'], ['med', 'prio_med'], ['low', 'prio_low']];
const DAYS: Key[] = ['day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat', 'day_sun'];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
type Tab = 'notes' | 'tasks' | 'schedule' | 'focus';
const TABS: [Tab, Key][] = [['notes', 'tab_notes'], ['tasks', 'tab_tasks'], ['schedule', 'tab_schedule'], ['focus', 'tab_focus']];

/** Productividad Estudiantil: a private notebook, to-do list, weekly schedule and Pomodoro, part of Aprender. */
export function Study() {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>('notes');
  return <>
    <div className="pad" style={{ paddingBottom: '.4rem' }}><h1>{t('study_title')}</h1></div>
    <StudySearch go={setTab} />
    <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(l)}</button>)}</div>
    {tab === 'notes' ? <Notes /> : tab === 'tasks' ? <Tasks /> : tab === 'schedule' ? <Schedule /> : <Pomodoro />}
  </>;
}

type SearchHits = {
  notes: { id: string; title: string }[]; classes: { id: string; title: string; subject: string }[];
  exams: { id: string; title: string }[]; tasks: { id: string; title: string }[];
  decks: { id: string; title: string }[]; cards: { id: string; deck_id: string; front: string }[];
  materials: { id: string; title: string }[];
};
/** One search box over the whole personal space (notes, schedule, exams, tasks, decks, cards, materials).
 *  A hit jumps to the tab or page where it lives. Debounced; only queries for 2+ characters. */
function StudySearch({ go }: { go: (t: Tab) => void }) {
  const { t } = useApp();
  const router = useRouter();
  const [qy, setQy] = useState('');
  const [res, setRes] = useState<SearchHits | null>(null);
  useEffect(() => {
    const term = qy.trim();
    if (term.length < 2) { setRes(null); return; }
    let live = true; const id = setTimeout(async () => {
      try { const r = await api<SearchHits>('GET', `/study/search?q=${encodeURIComponent(term)}`); if (live) setRes(r); } catch { if (live) setRes(null); }
    }, 250);
    return () => { live = false; clearTimeout(id); };
  }, [qy]);
  const all: [Key, { id: string; label: string }[], () => void][] = res ? [
    ['tab_notes', res.notes.map((n) => ({ id: n.id, label: n.title || t('note_untitled') })), () => go('notes')],
    ['tab_schedule', res.classes.map((c) => ({ id: c.id, label: c.title || t(('t_' + c.subject) as Key) })), () => go('schedule')],
    ['exams_upcoming', res.exams.map((e) => ({ id: e.id, label: e.title })), () => go('schedule')],
    ['tab_tasks', res.tasks.map((x) => ({ id: x.id, label: x.title })), () => go('tasks')],
    ['decks_label', res.decks.map((d) => ({ id: d.id, label: d.title })), () => router.push('/cards')],
    ['cards_label', res.cards.map((c) => ({ id: c.id, label: c.front.slice(0, 60) })), () => router.push('/cards')],
    ['materials_label', res.materials.map((m) => ({ id: m.id, label: m.title })), () => router.push('/cards')],
  ] : [];
  const groups = all.filter(([, items]) => items.length);
  return <div className="pad" style={{ paddingTop: 0, paddingBottom: '.4rem' }}>
    <label className="row" style={{ gap: '.4rem', alignItems: 'center' }}>
      <Search size={16} className="mute" />
      <input className="grow" style={{ width: '100%' }} value={qy} placeholder={t('study_search_ph')} aria-label={t('study_search_ph')} onChange={(e) => setQy(e.target.value)} />
    </label>
    {qy.trim().length >= 2 && <div className="inner stack" style={{ gap: '.4rem', marginTop: '.4rem' }}>
      {groups.length ? groups.map(([label, items, open]) => <div key={label as string} className="stack" style={{ gap: '.2rem' }}>
        <span className="small mute">{t(label)}</span>
        <div className="row wrap" style={{ gap: '.3rem' }}>{items.map((it) => <button key={it.id} className="chip small" onClick={open}>{it.label}</button>)}</div>
      </div>) : <p className="note small mute">{t('search_empty')}</p>}
    </div>}
  </div>;
}

type Focus = { today: number; total: number; streak: { current: number; longest: number } };
/** A 25/5 (configurable) Pomodoro timer. Each completed focus block is logged and adds to the daily study streak. */
function Pomodoro() {
  const { t, fail } = useApp();
  const stats = useApi<Focus>('/study/focus');
  const [cfg, setCfg] = useState({ focus: 25, brk: 5 });
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const endsAt = useRef(0);

  const total = (mode === 'focus' ? cfg.focus : cfg.brk) * 60;
  const reset = (m: 'focus' | 'break' = mode) => { setRunning(false); setMode(m); setLeft((m === 'focus' ? cfg.focus : cfg.brk) * 60); };

  // A new length or mode starts the block over; pausing keeps the time left.
  useEffect(() => { setLeft((mode === 'focus' ? cfg.focus : cfg.brk) * 60); }, [cfg, mode]);

  useEffect(() => {
    if (!running) return;
    // Count against the clock, not the ticks: phones slow timers down when the screen is off or the tab is hidden.
    endsAt.current = Date.now() + left * 1000;
    const sync = () => setLeft(Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000)));
    const tick = setInterval(sync, 1000);
    document.addEventListener('visibilitychange', sync);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', sync); };
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (left > 0) return;
    // block finished
    if (mode === 'focus') {
      (async () => { try { stats.set(await api<Focus>('POST', '/study/focus', { minutes: cfg.focus })); } catch (e) { fail(e); } })();
      reset('break');
    } else reset('focus');
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const mm = String(Math.floor(Math.max(left, 0) / 60)).padStart(2, '0');
  const ss = String(Math.max(left, 0) % 60).padStart(2, '0');
  const pct = total > 0 ? Math.round(((total - Math.max(left, 0)) / total) * 100) : 0;

  return <div className="pad stack" style={{ gap: '1.1rem', alignItems: 'center', textAlign: 'center' }}>
    <div className="row" style={{ gap: '.5rem', justifyContent: 'center' }}>
      <button className="btn slim" aria-pressed={mode === 'focus'} onClick={() => reset('focus')}>{t('focus_mode')}</button>
      <button className="btn slim" aria-pressed={mode === 'break'} onClick={() => reset('break')}>{t('break_mode')}</button>
    </div>
    <div style={{ fontSize: '4rem', fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }} aria-live="off">{mm}:{ss}</div>
    <div style={{ width: '100%', maxWidth: 320, height: 6, background: 'var(--line)', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: mode === 'focus' ? 'var(--accent, #c0392b)' : 'var(--mute, #888)', transition: 'width .3s' }} /></div>
    <div className="row" style={{ gap: '.6rem', justifyContent: 'center' }}>
      <button className="btn main" onClick={() => setRunning((r) => !r)} aria-label={running ? t('pause') : t('start')}>{running ? <Pause size={18} /> : <Play size={18} />}{running ? t('pause') : t('start')}</button>
      <button className="btn" onClick={() => reset()} aria-label={t('reset')}><RotateCcw size={16} /></button>
    </div>
    <div className="row wrap" style={{ gap: '1rem', justifyContent: 'center' }}>
      <label className="small mute">{t('focus_min')}<br /><input type="number" min={1} max={120} disabled={running} value={cfg.focus} style={{ width: 70 }} onChange={(e) => setCfg({ ...cfg, focus: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })} /></label>
      <label className="small mute">{t('break_min')}<br /><input type="number" min={1} max={60} disabled={running} value={cfg.brk} style={{ width: 70 }} onChange={(e) => setCfg({ ...cfg, brk: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })} /></label>
    </div>
    <Load q={stats}>{(d) => <div className="row" style={{ gap: '1.4rem', justifyContent: 'center' }}>
      <span className="stack" style={{ gap: 0 }}><strong style={{ fontSize: '1.3rem' }}><Timer size={16} /> {d.today}</strong><span className="small mute">{t('today_focus')}</span></span>
      <span className="stack" style={{ gap: 0 }}><strong style={{ fontSize: '1.3rem' }}><Flame size={16} /> {d.streak.current}</strong><span className="small mute">{t('streak')}</span></span>
    </div>}</Load>
    <p className="note small">{t('focus_help')}</p>
  </div>;
}

const TODAY = () => new Date().toISOString().slice(0, 10);
/** Validity of a class against today's local date: expired, upcoming (cycle not started) or active. */
function cycleState(c: Klass): 'expired' | 'upcoming' | 'active' {
  const d = TODAY();
  if (c.end_date && ymd(c.end_date) < d) return 'expired';
  if (c.start_date && ymd(c.start_date) > d) return 'upcoming';
  return 'active';
}
const jsToWeekday = (iso: string) => (new Date(iso).getDay() + 6) % 7; // 0=Mon … 6=Sun
const blankClass = () => ({ subject: 'general', title: '', days: [false, false, false, false, false, false, false], start: '08:00', end: '09:00', location: '', modality: 'presential' as 'virtual' | 'presential', teacher: '', startDate: '', endDate: '' });
const blankExam = (classId = '', subject = 'general', location = '') => ({ id: '', classId, title: '', subject, date: TODAY(), time: '09:00', location, note: '', remind: true, offsets: [10080, 4320, 1440] });

type CardActions = { edit(c: Klass): void; duplicate(c: Klass): void; remove(id: string): void; mark(c: Klass): void };
const CYCLE: Record<string, Key> = { expired: 'cycle_expired', upcoming: 'cycle_upcoming', active: 'cycle_active' };
const ClassCard = memo(function ClassCard({ c, actions, t }: { c: Klass; actions: React.RefObject<CardActions>; t: ReturnType<typeof useApp>['t'] }) {
  const st = cycleState(c);
  return <div className="card" style={{ borderInlineStart: `4px solid ${topicColor(c.subject)}`, padding: '.45rem .55rem', opacity: st === 'expired' ? 0.6 : 1 }}>
    <strong className="small" style={{ display: 'block' }}>{c.title || t(('t_' + c.subject) as Key)}</strong>
    <span className="small mute" style={{ display: 'block' }}>{hhmm(c.start_min)}–{hhmm(c.end_min)}</span>
    <span className="small mute" style={{ display: 'flex', alignItems: 'center', gap: '.25rem', flexWrap: 'wrap' }}>
      {c.modality === 'virtual' ? <Video size={12} /> : <MapPin size={12} />}{c.location || t(c.modality === 'virtual' ? 'mod_virtual' : 'mod_presential')}
    </span>
    {c.teacher && <span className="small mute" style={{ display: 'block' }}>{c.teacher}</span>}
    {st !== 'active' && <span className="chip small" style={{ fontSize: '.7rem' }}>{t(CYCLE[st])}</span>}
    <div className="row" style={{ gap: '.15rem', marginTop: '.3rem' }}>
      <button className="icon" aria-label={t('edit')} onClick={() => actions.current!.edit(c)}><Pencil size={14} /></button>
      <button className="icon" aria-label={t('duplicate')} onClick={() => actions.current!.duplicate(c)}><Copy size={14} /></button>
      <button className="icon" aria-label={t('exam_mark')} onClick={() => actions.current!.mark(c)}><GraduationCap size={14} /></button>
      <button className="icon bad" aria-label={t('delete')} onClick={() => actions.current!.remove(c.id)}><Trash2 size={14} /></button>
    </div>
  </div>;
});

function Schedule() {
  const { t, locale, fail } = useApp();
  const q = useApi<{ classes: Klass[]; exams: Exam[]; examsSoon: { id: string; title: string; at: string }[]; upcoming: Task[] }>('/study/schedule');
  const prefs = useApi<{ prefs: { enabled: boolean; study: boolean } }>('/me/push');
  const [open, setOpen] = useState(false), [editId, setEditId] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [f, setF] = useState(blankClass());
  const [fullWeek, setFullWeek] = useState(false);
  const [exam, setExam] = useState<ReturnType<typeof blankExam> | null>(null), [examBusy, setExamBusy] = useState(false);

  const openNew = () => { setEditId(null); setF(blankClass()); setOpen(true); };
  const openEdit = (c: Klass) => {
    const days = [false, false, false, false, false, false, false]; days[c.weekday] = true;
    setEditId(c.id); setF({ subject: c.subject, title: c.title, days, start: hhmm(c.start_min), end: hhmm(c.end_min), location: c.location, modality: c.modality, teacher: c.teacher, startDate: ymd(c.start_date), endDate: ymd(c.end_date) });
    setOpen(true);
  };
  const badRange = toMin(f.end) <= toMin(f.start) || (!!f.startDate && !!f.endDate && f.endDate < f.startDate);
  const chosenDays = f.days.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
  // Warn (never block) if the chosen slot clashes with an existing class on the same day and overlapping cycle.
  const overlapDays = !q.data ? [] : chosenDays.filter((wd) => q.data!.classes.some((c) =>
    c.id !== editId && c.weekday === wd && c.start_min < toMin(f.end) && c.end_min > toMin(f.start)
    && (!c.start_date || !f.endDate || ymd(c.start_date) <= f.endDate) && (!c.end_date || !f.startDate || ymd(c.end_date) >= f.startDate)));

  const payload = () => ({ subject: f.subject, title: f.title, startMin: toMin(f.start), endMin: toMin(f.end), location: f.location, modality: f.modality, teacher: f.teacher, startDate: f.startDate || null, endDate: f.endDate || null });
  const save = async () => {
    if (busy || badRange || (!editId && !chosenDays.length)) return; setBusy(true);
    try {
      if (editId) await api('PATCH', `/study/classes/${editId}`, { ...payload(), weekday: chosenDays[0] ?? f.days.findIndex(Boolean) });
      else for (const wd of chosenDays) await api('POST', '/study/classes', { ...payload(), weekday: wd });
      setOpen(false); await q.load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const duplicate = async (c: Klass) => { try { await api('POST', '/study/classes', { subject: c.subject, title: c.title, weekday: c.weekday, startMin: c.start_min, endMin: c.end_min, location: c.location, modality: c.modality, teacher: c.teacher, startDate: ymd(c.start_date) || null, endDate: ymd(c.end_date) || null }); await q.load(); } catch (e) { fail(e); } };
  const del = async (id: string) => { try { await api('DELETE', `/study/classes/${id}`); await q.load(); } catch (e) { fail(e); } };
  const toggleReminders = async (on: boolean) => { try { await api('PUT', '/me/push/prefs', { study: on, ...(on ? { enabled: true } : {}) }); await prefs.load(); } catch (e) { fail(e); } };

  const saveExam = async () => {
    if (!exam || examBusy || !exam.title.trim()) return; setExamBusy(true);
    const body = { title: exam.title, subject: exam.subject, classId: exam.classId || null, at: new Date(`${exam.date}T${exam.time}`).toISOString(), location: exam.location, note: exam.note, remind: exam.remind, offsets: exam.offsets };
    try { await api(exam.id ? 'PATCH' : 'POST', exam.id ? `/study/exams/${exam.id}` : '/study/exams', body); setExam(null); await q.load(); } catch (e) { fail(e); } finally { setExamBusy(false); }
  };
  const editExam = (e: Exam) => { const d = new Date(e.at); setExam({ id: e.id, classId: e.class_id ?? '', title: e.title, subject: e.subject, date: ymd(e.at), time: hhmm(d.getHours() * 60 + d.getMinutes()), location: e.location, note: e.note, remind: e.remind, offsets: e.offsets }); };
  const delExam = async (id: string) => { try { await api('DELETE', `/study/exams/${id}`); await q.load(); } catch (e) { fail(e); } };

  // Cards get one stable object; the latest handlers are reached through it.
  const handlers = useRef({ edit: openEdit, duplicate, remove: del, mark: (c: Klass) => setExam(blankExam(c.id, c.subject, c.location)) });
  handlers.current = { edit: openEdit, duplicate, remove: del, mark: (c: Klass) => setExam(blankExam(c.id, c.subject, c.location)) };
  const actions = handlers as React.RefObject<CardActions>;
  const byDay = useMemo(() => Array.from({ length: 7 }, (_, wd) => (q.data?.classes ?? []).filter((c) => c.weekday === wd).sort((a, b) => a.start_min - b.start_min)), [q.data]);
  return <div className="pad stack" style={{ gap: '1rem' }}>
    {prefs.data && <label className="row" style={{ gap: '.5rem', alignItems: 'center' }}><BellRing size={16} /><span className="grow small">{t('study_reminders')}</span><input type="checkbox" checked={prefs.data.prefs.enabled && prefs.data.prefs.study} onChange={(e) => toggleReminders(e.target.checked)} /></label>}
    <p className="note small">{t('reminders_help')}</p>
    <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
      <button className="btn main" onClick={openNew}><Plus size={16} /> {t('class_new')}</button>
      <button className="btn" onClick={() => setExam(blankExam())}><GraduationCap size={16} /> {t('exam_new')}</button>
      <button className="btn slim" aria-pressed={fullWeek} onClick={() => setFullWeek((v) => !v)}>{t(fullWeek ? 'week_mon_sun' : 'week_mon_fri')}</button>
      {q.data && (q.data.classes.length > 0 || q.data.exams.length > 0) && <>
        <button className="btn slim" onClick={() => download('horario.csv', scheduleCsv(q.data!.classes, t('sched_csv_head').split(','), (wd) => t(DAYS[wd])), 'text/csv;charset=utf-8')}><FileDown size={14} /> CSV</button>
        <button className="btn slim" onClick={() => download('horario.ics', scheduleIcs(q.data!.classes, q.data!.exams), 'text/calendar;charset=utf-8')}><CalendarDays size={14} /> ICS</button>
      </>}
    </div>
    <Load q={q}>{(d) => {
      const days = fullWeek ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4];
      const examWeekdays = new Set(d.exams.map((e) => jsToWeekday(e.at)));
      return <>
        {d.examsSoon.length > 0 && <div className="note" role="status" style={{ borderInlineStart: '3px solid var(--warn, #c9821f)', paddingInlineStart: '.6rem' }}>
          <strong className="small"><AlertTriangle size={14} /> {t('exams_soon')}</strong>
          <ul className="small mute" style={{ margin: '.2rem 0 0', paddingInlineStart: '1.1rem' }}>{d.examsSoon.map((e) => <li key={e.id}>{e.title} · {new Date(e.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</li>)}</ul>
        </div>}
        {d.classes.length ? <div className="sched-grid" style={{ display: 'grid', gridTemplateColumns: `repeat(${days.length}, minmax(140px, 1fr))`, gap: '.5rem', overflowX: 'auto' }}>
          {days.map((wd) => <section key={wd} className="stack" style={{ gap: '.35rem', minWidth: 0 }}>
            <h3 className="small mute" style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}>{t(DAYS[wd])}{examWeekdays.has(wd) && <GraduationCap size={13} aria-label={t('has_exam')} />}</h3>
            {byDay[wd].map((c) => <ClassCard key={c.id} c={c} actions={actions} t={t} />)}
          </section>)}
        </div> : <Empty><CalendarDays size={32} />{t('no_classes')}</Empty>}

        {d.exams.length > 0 && <section className="stack" style={{ gap: '.4rem', marginTop: '.6rem' }}><h3 className="small mute"><CalendarClock size={14} /> {t('exams_upcoming')}</h3>
          <ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.3rem' }}>{d.exams.map((e) => <li key={e.id} className="row" style={{ gap: '.5rem' }}>
            <span className="grow small"><strong>{e.title}</strong>{e.remind ? ' 🔔' : ''}<br /><span className="mute">{new Date(e.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}{e.location ? ` · ${e.location}` : ''}</span></span>
            <button className="icon" aria-label={t('edit')} onClick={() => editExam(e)}><Pencil size={15} /></button>
            <button className="icon bad" aria-label={t('delete')} onClick={() => delExam(e.id)}><Trash2 size={15} /></button>
          </li>)}</ul></section>}
        {d.upcoming.length > 0 && <section className="stack" style={{ gap: '.4rem' }}><h3 className="small mute">{t('upcoming')}</h3><ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.3rem' }}>{d.upcoming.map((u) => <li key={u.id} className="row"><span className="grow small"><strong>{u.title}</strong> · {u.kind === 'exam' ? t('kind_exam') : t(('t_' + u.subject) as Key)}{u.remind ? ' 🔔' : ''}</span><span className="small mute">{new Date(u.due_at!).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span></li>)}</ul></section>}
      </>;
    }}</Load>

    {open && <Dialog title={t(editId ? 'class_edit' : 'class_new')} onClose={() => setOpen(false)}><div className="stack" style={{ gap: '.6rem' }}>
      <input autoFocus value={f.title} maxLength={120} placeholder={t('class_title_ph')} aria-label={t('class_title_ph')} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('subject')}<br /><select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}>{TOPICS.map((x) => <option key={x} value={x}>{t(('t_' + x) as Key)}</option>)}</select></label>
        <label className="small mute">{t('modality')}<br /><select value={f.modality} onChange={(e) => setF({ ...f, modality: e.target.value as 'virtual' | 'presential' })}><option value="presential">{t('mod_presential')}</option><option value="virtual">{t('mod_virtual')}</option></select></label>
      </div>
      <label className="small mute">{t('weekdays')}<br />
        <div className="row" style={{ gap: '.25rem', flexWrap: 'wrap', marginTop: '.2rem' }}>{DAYS.map((dk, i) => <button key={i} type="button" className="btn slim" aria-pressed={f.days[i]} disabled={!!editId && f.days[i] === false && f.days.some(Boolean)} onClick={() => setF({ ...f, days: editId ? f.days.map((_, j) => j === i) : f.days.map((on, j) => (j === i ? !on : on)) })}>{t(dk).slice(0, 3)}</button>)}</div>
      </label>
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('from_time')}<br /><input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
        <label className="small mute">{t('to_time')}<br /><input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
      </div>
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('cycle_start')}<br /><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></label>
        <label className="small mute">{t('cycle_end')}<br /><input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></label>
      </div>
      <input value={f.location} maxLength={120} placeholder={t('room_ph')} aria-label={t('room_ph')} onChange={(e) => setF({ ...f, location: e.target.value })} />
      <input value={f.teacher} maxLength={120} placeholder={t('teacher_ph')} aria-label={t('teacher_ph')} onChange={(e) => setF({ ...f, teacher: e.target.value })} />
      {badRange && <p className="note small bad">{t('bad_range')}</p>}
      {overlapDays.length > 0 && <p className="note small" style={{ color: 'var(--warn, #c9821f)' }}><AlertTriangle size={13} /> {t('overlap_warn')}</p>}
      <div className="row end"><button className="btn" onClick={() => setOpen(false)}>{t('cancel')}</button><button className="btn main" disabled={busy || badRange || (!editId && !chosenDays.length)} aria-busy={busy} onClick={save}>{t('save_changes')}</button></div>
    </div></Dialog>}

    {exam && <Dialog title={t(exam.id ? 'exam_edit' : 'exam_new')} onClose={() => setExam(null)}><div className="stack" style={{ gap: '.6rem' }}>
      <input autoFocus value={exam.title} maxLength={200} placeholder={t('exam_title_ph')} aria-label={t('exam_title_ph')} onChange={(e) => setExam({ ...exam, title: e.target.value })} />
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('date')}<br /><input type="date" value={exam.date} onChange={(e) => setExam({ ...exam, date: e.target.value })} /></label>
        <label className="small mute">{t('time')}<br /><input type="time" value={exam.time} onChange={(e) => setExam({ ...exam, time: e.target.value })} /></label>
        <label className="small mute">{t('subject')}<br /><select value={exam.subject} onChange={(e) => setExam({ ...exam, subject: e.target.value })}>{TOPICS.map((x) => <option key={x} value={x}>{t(('t_' + x) as Key)}</option>)}</select></label>
      </div>
      <label className="small mute">{t('exam_class')}<br /><select value={exam.classId} onChange={(e) => setExam({ ...exam, classId: e.target.value })}><option value="">{t('exam_no_class')}</option>{(q.data?.classes ?? []).map((c) => <option key={c.id} value={c.id}>{c.title || t(('t_' + c.subject) as Key)}</option>)}</select></label>
      <input value={exam.location} maxLength={120} placeholder={t('room_ph')} aria-label={t('room_ph')} onChange={(e) => setExam({ ...exam, location: e.target.value })} />
      <input value={exam.note} maxLength={500} placeholder={t('exam_note_ph')} aria-label={t('exam_note_ph')} onChange={(e) => setExam({ ...exam, note: e.target.value })} />
      <label className="row" style={{ gap: '.5rem', alignItems: 'center' }}><BellRing size={15} /><span className="grow small">{t('exam_remind')}</span><input type="checkbox" checked={exam.remind} onChange={(e) => setExam({ ...exam, remind: e.target.checked })} /></label>
      <fieldset className="stack" style={{ gap: '.25rem', border: 0, padding: 0, opacity: exam.remind ? 1 : 0.5 }}><legend className="small mute">{t('remind_before')}</legend>
        <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>{OFFSETS.map(([v, l]) => <label key={v} className="row slim" style={{ gap: '.25rem', alignItems: 'center' }}><input type="checkbox" disabled={!exam.remind} checked={exam.offsets.includes(v)} onChange={(e) => setExam({ ...exam, offsets: e.target.checked ? [...exam.offsets, v] : exam.offsets.filter((o) => o !== v) })} />{t(l)}</label>)}</div>
      </fieldset>
      {(() => {
        if (!q.data || !exam.date || !exam.time) return null;
        const wd = jsToWeekday(`${exam.date}T${exam.time}`), m = toMin(exam.time);
        const clash = q.data.classes.some((c) => c.weekday === wd && c.start_min <= m && c.end_min > m && (!c.start_date || ymd(c.start_date) <= exam.date) && (!c.end_date || ymd(c.end_date) >= exam.date));
        const dup = q.data.exams.some((e) => e.id !== exam.id && ymd(e.at) === exam.date && Math.abs((new Date(e.at).getHours() * 60 + new Date(e.at).getMinutes()) - m) < 120);
        return (clash || dup) ? <p className="note small" style={{ color: 'var(--warn, #c9821f)' }}><AlertTriangle size={13} /> {t(clash ? 'exam_clash_class' : 'exam_clash_exam')}</p> : null;
      })()}
      <div className="row end"><button className="btn" onClick={() => setExam(null)}>{t('cancel')}</button><button className="btn main" disabled={examBusy || !exam.title.trim()} aria-busy={examBusy} onClick={saveExam}>{t('save_changes')}</button></div>
    </div></Dialog>}
  </div>;
}

function Notes() {
  const { t, ai, fail, toast } = useApp();
  const router = useRouter();
  const saved = useSaved();
  const q = useApi<Note[]>('/study/notes');
  const mats = useApi<Mat[]>('/learn/materials');
  const [edit, setEdit] = useState<Partial<Note> | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const save = async () => {
    if (!edit || busy) return; setBusy(true);
    try {
      const payload = { title: edit.title ?? '', body: edit.body ?? '' };
      if (edit.id) {
        // Edits are sent live when online, or queued to sync later; a copy kept offline is updated too.
        const live = await sendOrQueue('PATCH', `/study/notes/${edit.id}`, { ...payload, materialId: edit.material_id ?? null });
        if (saved.has('note', edit.id)) await saveOffline('note', edit.id, payload.title, payload);
        if (!live) toast(t('offline_queued'));
      } else await api('POST', '/study/notes', { ...payload, materialId: edit.material_id ?? undefined });
      setEdit(null); await q.load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const keepOffline = async (n: Note) => {
    if (saved.has('note', n.id)) { await removeOffline('note', n.id); saved.refresh(); return; }
    await saveOffline('note', n.id, n.title, { title: n.title, body: n.body }); saved.refresh(); toast(t('offline_saved'));
  };
  const convert = async (id: string, to: 'flashcards' | 'summary') => {
    setBusy(true);
    try {
      const r = await api<any>('POST', `/study/notes/${id}/${to}`);
      if (to === 'flashcards') { toast(t('note_deck_done')); router.push('/cards'); }
      else setSummary(r);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return <div className="pad stack" style={{ gap: '1rem' }}>
    <button className="btn main" onClick={() => setEdit({})}><Plus size={16} /> {t('note_new')}</button>
    <Load q={q}>{(notes) => notes.length ? <ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.7rem' }}>{notes.map((n) => <li key={n.id} className="inner" style={{ marginTop: 0 }}>
      <div className="row"><strong className="grow">{n.title || t('note_untitled')}</strong><button className={`icon${saved.has('note', n.id) ? ' on' : ''}`} aria-pressed={saved.has('note', n.id)} aria-label={t('save_offline')} title={t('save_offline')} onClick={() => keepOffline(n)}>{saved.has('note', n.id) ? <Check size={16} /> : <Download size={16} />}</button><button className="icon" aria-label={t('note_export')} title={t('note_export')} onClick={() => download(`${(n.title || t('note_untitled')).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'nota'}.md`, noteMarkdown(n.title, n.body), 'text/markdown;charset=utf-8')}><FileDown size={16} /></button><button className="icon" aria-label={t('edit')} title={t('edit')} onClick={() => setEdit(n)}><BookText size={16} /></button><button className="icon bad" aria-label={t('delete')} title={t('delete')} onClick={async () => { try { await api('DELETE', `/study/notes/${n.id}`); await q.load(); } catch (e) { fail(e); } }}><Trash2 size={16} /></button></div>
      {n.body && <p className="small mute" style={{ whiteSpace: 'pre-wrap', margin: '.3rem 0 0' }}>{n.body.slice(0, 240)}{n.body.length > 240 ? '…' : ''}</p>}
      {ai && <div className="row" style={{ gap: '.4rem', marginTop: '.4rem' }}><button className="btn slim" disabled={busy} onClick={() => convert(n.id, 'flashcards')}><Sparkles size={14} /> {t('to_flashcards')}</button><button className="btn slim" disabled={busy} onClick={() => convert(n.id, 'summary')}><Sparkles size={14} /> {t('to_summary')}</button></div>}
    </li>)}</ul> : <Empty><BookText size={32} />{t('no_notes')}</Empty>}</Load>
    {edit && <Dialog title={edit.id ? t('edit') : t('note_new')} onClose={() => setEdit(null)}><div className="stack" style={{ gap: '.6rem' }}>
      <input value={edit.title ?? ''} maxLength={200} placeholder={t('note_title_ph')} aria-label={t('note_title_ph')} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
      <textarea rows={8} maxLength={20000} value={edit.body ?? ''} placeholder={t('note_body_ph')} aria-label={t('note_body_ph')} style={{ fontSize: '1rem', width: '100%' }} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
      <label className="small mute">{t('note_link_material')}<select value={edit.material_id ?? ''} onChange={(e) => setEdit({ ...edit, material_id: e.target.value || null })} style={{ width: '100%', marginTop: '.3rem' }}><option value="">—</option>{(mats.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
      <div className="row end"><button className="btn" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn main" disabled={busy || (!(edit.title ?? '').trim() && !(edit.body ?? '').trim())} aria-busy={busy} onClick={save}>{t('save_changes')}</button></div>
    </div></Dialog>}
    {summary && <Dialog title={t('study_summary_title')} onClose={() => setSummary(null)}><ul className="stack">{summary.points.map((p: any, i: number) => <li key={i}>{p.point}</li>)}</ul></Dialog>}
  </div>;
}

function Tasks() {
  const { t, locale, fail } = useApp();
  const q = useApi<Task[]>('/study/tasks');
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: '', subject: 'general', priority: 'med', kind: 'task', dueAt: '', remind: false });
  const add = async () => {
    if (!f.title.trim() || busy) return; setBusy(true);
    try { await api('POST', '/study/tasks', { title: f.title, subject: f.subject, priority: f.priority, kind: f.kind, dueAt: f.dueAt ? new Date(f.dueAt).toISOString() : null, remind: f.remind }); setF({ title: '', subject: 'general', priority: 'med', kind: 'task', dueAt: '', remind: false }); setOpen(false); await q.load(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const toggle = async (tk: Task) => { try { await api('PATCH', `/study/tasks/${tk.id}`, { done: !tk.done }); await q.load(); } catch (e) { fail(e); } };
  const del = async (id: string) => { try { await api('DELETE', `/study/tasks/${id}`); await q.load(); } catch (e) { fail(e); } };
  return <div className="pad stack" style={{ gap: '1rem' }}>
    <button className="btn main" onClick={() => setOpen(true)}><Plus size={16} /> {t('task_new')}</button>
    <Load q={q}>{(tasks) => tasks.length ? <ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.5rem' }}>{tasks.map((tk) => <li key={tk.id} className="row" style={{ gap: '.6rem', opacity: tk.done ? 0.55 : 1 }}>
      <button className={`icon${tk.done ? ' on' : ''}`} aria-pressed={tk.done} aria-label={t('mark_done')} onClick={() => toggle(tk)} style={{ border: '1.5px solid var(--line)', borderRadius: 8 }}>{tk.done ? <Check size={16} /> : <span style={{ width: 16, height: 16, display: 'inline-block' }} />}</button>
      <span className="grow" style={{ minWidth: 0, textDecoration: tk.done ? 'line-through' : undefined }}><strong>{tk.title}</strong><br /><span className="small mute"><span className={`prio prio-${tk.priority}`}>{t(('prio_' + tk.priority) as Key)}</span> · {t(('t_' + tk.subject) as Key)}{tk.kind === 'exam' ? ` · ${t('kind_exam')}` : ''}{tk.due_at ? ` · ${new Date(tk.due_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}{tk.remind ? ' · 🔔' : ''}</span></span>
      <button className="icon bad" aria-label={t('delete')} title={t('delete')} onClick={() => del(tk.id)}><Trash2 size={16} /></button>
    </li>)}</ul> : <Empty><ListTodo size={32} />{t('no_tasks')}</Empty>}</Load>
    {open && <Dialog title={t('task_new')} onClose={() => setOpen(false)}><div className="stack" style={{ gap: '.6rem' }}>
      <input autoFocus value={f.title} maxLength={300} placeholder={t('task_title_ph')} aria-label={t('task_title_ph')} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('subject')}<br /><select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}>{TOPICS.map((x) => <option key={x} value={x}>{t(('t_' + x) as Key)}</option>)}</select></label>
        <label className="small mute">{t('priority')}<br /><select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{PRIOS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></label>
        <label className="small mute">{t('type')}<br /><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="task">{t('kind_task')}</option><option value="exam">{t('kind_exam')}</option></select></label>
      </div>
      <label className="small mute">{t('due_date')}<br /><input type="datetime-local" value={f.dueAt} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></label>
      <label className="row" style={{ gap: '.5rem' }}><input type="checkbox" checked={f.remind} disabled={!f.dueAt} onChange={(e) => setF({ ...f, remind: e.target.checked })} /> <span className="small">{t('remind_me')}</span></label>
      <div className="row end"><button className="btn" onClick={() => setOpen(false)}>{t('cancel')}</button><button className="btn main" disabled={busy || !f.title.trim()} aria-busy={busy} onClick={add}>{t('save_changes')}</button></div>
    </div></Dialog>}
  </div>;
}
