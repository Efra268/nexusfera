'use client';
import { BookText, Check, ListTodo, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Dialog, Empty, Load } from '@/components/ui';
import { api, useApi, useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';

type Note = { id: string; title: string; body: string; material_id: string | null; updated_at: string };
type Task = { id: string; title: string; subject: string; priority: 'low' | 'med' | 'high'; kind: 'task' | 'exam'; due_at: string | null; done: boolean; remind: boolean };
type Mat = { id: string; title: string };
const PRIOS: ['low' | 'med' | 'high', Key][] = [['high', 'prio_high'], ['med', 'prio_med'], ['low', 'prio_low']];

/** Productividad Estudiantil: a private notebook and to-do list, part of Aprender. */
export function Study() {
  const { t } = useApp();
  const [tab, setTab] = useState<'notes' | 'tasks'>('notes');
  return <>
    <div className="pad" style={{ paddingBottom: '.4rem' }}><h1>{t('study_title')}</h1></div>
    <div className="tabs" role="tablist">{(['notes', 'tasks'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(k === 'notes' ? 'tab_notes' : 'tab_tasks')}</button>)}</div>
    {tab === 'notes' ? <Notes /> : <Tasks />}
  </>;
}

function Notes() {
  const { t, ai, fail, toast } = useApp();
  const router = useRouter();
  const q = useApi<Note[]>('/study/notes');
  const mats = useApi<Mat[]>('/learn/materials');
  const [edit, setEdit] = useState<Partial<Note> | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const save = async () => {
    if (!edit || busy) return; setBusy(true);
    try {
      const payload = { title: edit.title ?? '', body: edit.body ?? '' };
      if (edit.id) await api('PATCH', `/study/notes/${edit.id}`, { ...payload, materialId: edit.material_id ?? null });
      else await api('POST', '/study/notes', { ...payload, materialId: edit.material_id ?? undefined });
      setEdit(null); await q.load();
    } catch (e) { fail(e); } finally { setBusy(false); }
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
      <div className="row"><strong className="grow">{n.title || t('note_untitled')}</strong><button className="icon" aria-label={t('edit')} title={t('edit')} onClick={() => setEdit(n)}><BookText size={16} /></button><button className="icon bad" aria-label={t('delete')} title={t('delete')} onClick={async () => { try { await api('DELETE', `/study/notes/${n.id}`); await q.load(); } catch (e) { fail(e); } }}><Trash2 size={16} /></button></div>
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
