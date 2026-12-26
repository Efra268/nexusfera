'use client';
import { BellRing, BookText, CalendarDays, Check, Download, Flame, ListTodo, Pause, Play, Plus, RotateCcw, Sparkles, Timer, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Dialog, Empty, Load } from '@/components/ui';
import { api, useApi, useApp } from '@/lib/client';
import { removeOffline, saveOffline, sendOrQueue, useSaved } from '@/lib/offline';
import type { Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';

type Note = { id: string; title: string; body: string; material_id: string | null; updated_at: string };
type Task = { id: string; title: string; subject: string; priority: 'low' | 'med' | 'high'; kind: 'task' | 'exam'; due_at: string | null; done: boolean; remind: boolean };
type Mat = { id: string; title: string };
type Klass = { id: string; subject: string; title: string; weekday: number; start_min: number; end_min: number; location: string };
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
    <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(l)}</button>)}</div>
    {tab === 'notes' ? <Notes /> : tab === 'tasks' ? <Tasks /> : tab === 'schedule' ? <Schedule /> : <Pomodoro />}
  </>;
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

function Schedule() {
  const { t, locale, fail } = useApp();
  const q = useApi<{ classes: Klass[]; upcoming: Task[] }>('/study/schedule');
  const prefs = useApi<{ prefs: { enabled: boolean; study: boolean } }>('/me/push');
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ subject: 'general', title: '', weekday: 0, start: '08:00', end: '09:00', location: '' });
  const add = async () => {
    if (busy) return; setBusy(true);
    try { await api('POST', '/study/classes', { subject: f.subject, title: f.title, weekday: f.weekday, startMin: toMin(f.start), endMin: toMin(f.end), location: f.location }); setOpen(false); setF({ subject: 'general', title: '', weekday: 0, start: '08:00', end: '09:00', location: '' }); await q.load(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const del = async (id: string) => { try { await api('DELETE', `/study/classes/${id}`); await q.load(); } catch (e) { fail(e); } };
  const toggleReminders = async (on: boolean) => { try { await api('PUT', '/me/push/prefs', { study: on, ...(on ? { enabled: true } : {}) }); await prefs.load(); } catch (e) { fail(e); } };
  return <div className="pad stack" style={{ gap: '1rem' }}>
    {prefs.data && <label className="row" style={{ gap: '.5rem', alignItems: 'center' }}><BellRing size={16} /><span className="grow small">{t('study_reminders')}</span><input type="checkbox" checked={prefs.data.prefs.enabled && prefs.data.prefs.study} onChange={(e) => toggleReminders(e.target.checked)} /></label>}
    <p className="note small">{t('reminders_help')}</p>
    <button className="btn main" onClick={() => setOpen(true)}><Plus size={16} /> {t('class_new')}</button>
    <Load q={q}>{(d) => <>
      {d.classes.length ? DAYS.map((dk, wd) => { const day = d.classes.filter((c) => c.weekday === wd); return day.length ? <section key={wd} className="stack" style={{ gap: '.3rem' }}><h3 className="small mute">{t(dk)}</h3><ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.3rem' }}>{day.map((c) => <li key={c.id} className="row" style={{ gap: '.5rem' }}><span className="grow"><strong>{c.title || t(('t_' + c.subject) as Key)}</strong><br /><span className="small mute">{hhmm(c.start_min)}–{hhmm(c.end_min)}{c.location ? ` · ${c.location}` : ''} · {t(('t_' + c.subject) as Key)}</span></span><button className="icon bad" aria-label={t('delete')} onClick={() => del(c.id)}><Trash2 size={16} /></button></li>)}</ul></section> : null; }) : <Empty><CalendarDays size={32} />{t('no_classes')}</Empty>}
      {d.upcoming.length > 0 && <section className="stack" style={{ gap: '.4rem', marginTop: '.6rem' }}><h3 className="small mute">{t('upcoming')}</h3><ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.3rem' }}>{d.upcoming.map((u) => <li key={u.id} className="row"><span className="grow small"><strong>{u.title}</strong> · {u.kind === 'exam' ? t('kind_exam') : t(('t_' + u.subject) as Key)}{u.remind ? ' 🔔' : ''}</span><span className="small mute">{new Date(u.due_at!).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span></li>)}</ul></section>}
    </>}</Load>
    {open && <Dialog title={t('class_new')} onClose={() => setOpen(false)}><div className="stack" style={{ gap: '.6rem' }}>
      <input autoFocus value={f.title} maxLength={120} placeholder={t('class_title_ph')} aria-label={t('class_title_ph')} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('weekday')}<br /><select value={f.weekday} onChange={(e) => setF({ ...f, weekday: Number(e.target.value) })}>{DAYS.map((dk, i) => <option key={i} value={i}>{t(dk)}</option>)}</select></label>
        <label className="small mute">{t('subject')}<br /><select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}>{TOPICS.map((x) => <option key={x} value={x}>{t(('t_' + x) as Key)}</option>)}</select></label>
      </div>
      <div className="row wrap" style={{ gap: '.5rem' }}>
        <label className="small mute">{t('from_time')}<br /><input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
        <label className="small mute">{t('to_time')}<br /><input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
      </div>
      <input value={f.location} maxLength={120} placeholder={t('location')} aria-label={t('location')} onChange={(e) => setF({ ...f, location: e.target.value })} />
      <div className="row end"><button className="btn" onClick={() => setOpen(false)}>{t('cancel')}</button><button className="btn main" disabled={busy || toMin(f.end) <= toMin(f.start)} aria-busy={busy} onClick={add}>{t('save_changes')}</button></div>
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
      <div className="row"><strong className="grow">{n.title || t('note_untitled')}</strong><button className={`icon${saved.has('note', n.id) ? ' on' : ''}`} aria-pressed={saved.has('note', n.id)} aria-label={t('save_offline')} title={t('save_offline')} onClick={() => keepOffline(n)}>{saved.has('note', n.id) ? <Check size={16} /> : <Download size={16} />}</button><button className="icon" aria-label={t('edit')} title={t('edit')} onClick={() => setEdit(n)}><BookText size={16} /></button><button className="icon bad" aria-label={t('delete')} title={t('delete')} onClick={async () => { try { await api('DELETE', `/study/notes/${n.id}`); await q.load(); } catch (e) { fail(e); } }}><Trash2 size={16} /></button></div>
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
