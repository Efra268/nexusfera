'use client';
import { ArrowLeft, FileDown, Plus, Trash2, Wand2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Markdown } from '@/components/Markdown';
import { ShareGroup } from '@/components/ShareGroup';
import { Load } from '@/components/ui';
import { ApiError, api, useApi, useApp } from '@/lib/client';
import { download } from '@/lib/export';
import { errorText, type Key } from '@/lib/i18n';

export type TeamScope = { community: string } | { conversation: string };
type Status = 'pending' | 'review' | 'done';
type Section = { id: string; heading: string; assignee: string | null; assignee_name: string | null; due_at: string | null; status: Status; content: string; refs: string; version: number };
type Work = { work: { id: string; title: string; instructions: string; due_at: string | null; draft: string }; sections: Section[]; members: { id: string; name: string }[]; coordinator: boolean };
const STATUS: Record<Status, Key> = { pending: 'tw_pending', review: 'tw_review', done: 'tw_done' };

function useRun() {
  const { t, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); }
    catch (e) { toast(errorText(t, e instanceof ApiError ? e.code : 'server')); }
    finally { setBusy(false); }
  };
  return { busy, run };
}
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
/** End of the chosen day where the person is. */
const endOfDay = (d: string) => (d ? new Date(`${d}T23:59:00`).toISOString() : null);

/** The menu entry: choose whose assignments to open, without hunting for the tab inside each community. */
export function TeamworkHome() {
  const { t } = useApp();
  const communities = useApi<{ slug: string; name: string; my_role: string | null }[]>('/communities', { cache: true });
  const chats = useApi<{ id: string; kind: string; title: string }[]>('/conversations', { cache: true });
  const [chosen, setChosen] = useState<{ name: string; scope: TeamScope } | null>(null);
  const spaces = [
    ...(communities.data ?? []).filter((c) => c.my_role && c.my_role !== 'pending').map((c) => ({ name: c.name, scope: { community: c.slug } as TeamScope })),
    ...(chats.data ?? []).filter((c) => c.kind === 'group').map((c) => ({ name: c.title, scope: { conversation: c.id } as TeamScope })),
  ];
  return <>
    <div className="pad"><h1>{t('tw_menu')}</h1>{!chosen && <p className="mute small">{t('tw_pick')}</p>}</div>
    {chosen ? <>
      <div className="pad row" style={{ paddingBlock: 0 }}><button className="btn slim" onClick={() => setChosen(null)}><ArrowLeft size={14} /> {t('back')}</button><strong>{chosen.name}</strong></div>
      {'community' in chosen.scope && <div className="pad" style={{ paddingBottom: 0 }}><ShareGroup slug={chosen.scope.community} name={chosen.name} /></div>}
      <Teamwork key={chosen.name} scope={chosen.scope} />
    </> : <div className="stack pad">
      {(!communities.data && !communities.error) || (!chats.data && !chats.error) ? <p className="mute small">…</p> : spaces.length
        ? <ul className="items">{spaces.map((s) => <li key={'community' in s.scope ? s.scope.community : s.scope.conversation}><button className="btn grow" style={{ textAlign: 'start' }} onClick={() => setChosen(s)}>{s.name}</button></li>)}</ul>
        : <p className="note">{t('tw_none')}</p>}
      <div className="row wrap"><Link className="btn" href="/communities">{t('communities')}</Link><Link className="btn" href="/messages">{t('messages')}</Link></div>
    </div>}
  </>;
}

/** Group assignments of one community or group chat. */
export function Teamwork({ scope }: { scope: TeamScope }) {
  const { t, locale } = useApp(), { busy, run } = useRun();
  const list = useApi<{ id: string; title: string; due_at: string | null; sections: number; done: number; mine: number }[]>(`/teamwork?${new URLSearchParams(scope)}`, { cache: true });
  const [open, setOpen] = useState<string | null>(null), [form, setForm] = useState(false);
  if (open) return <div className="stack pad">
    <button className="btn slim" style={{ justifySelf: 'start' }} onClick={() => { setOpen(null); list.load(); }}><ArrowLeft size={14} /> {t('back')}</button>
    <WorkView id={open} closed={() => { setOpen(null); list.load(); }} />
  </div>;
  const create = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(async () => {
      const made = await api<Work>('POST', '/teamwork', { ...scope, title: v.title, instructions: v.instructions || undefined, dueAt: endOfDay(v.due), headings: v.headings.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 15) });
      setForm(false); setOpen(made.work.id);
    });
  };
  return <div className="stack pad">
    {!form && <button className="btn main" style={{ justifySelf: 'start' }} onClick={() => setForm(true)}><Plus size={16} /> {t('tw_new')}</button>}
    {form && <form className="stack inner" onSubmit={create}>
      <label className="field">{t('tw_name')}<input name="title" required minLength={2} maxLength={160} /></label>
      <label className="field">{t('ac_instructions')}<textarea name="instructions" rows={3} maxLength={3000} /></label>
      <label className="field">{t('tw_due')}<input type="date" name="due" /></label>
      <label className="field">{t('tw_sections')}<textarea name="headings" rows={4} required maxLength={2000} /></label>
      <div className="row end"><button type="button" className="btn" onClick={() => setForm(false)}>{t('cancel')}</button><button className="btn main" disabled={busy}>{t('tw_create')}</button></div>
    </form>}
    <Load q={list}>{(rows) => <ul className="items">{rows.map((w) => <li key={w.id}><button className="btn grow" style={{ textAlign: 'start' }} onClick={() => setOpen(w.id)}>
      <span><strong>{w.title}</strong><br /><span className="small mute">{w.done}/{w.sections} · {t('tw_done')}{w.due_at ? ` · ${new Date(w.due_at).toLocaleDateString(locale)}` : ''}{w.mine ? ` · ${t('tw_mine')}: ${w.mine}` : ''}</span></span></button></li>)}</ul>}</Load>
  </div>;
}

function WorkView({ id, closed }: { id: string; closed(): void }) {
  const q = useApi<Work>(`/teamwork/${id}`);
  return <Load q={q}>{(d) => <WorkBody d={d} set={q.set} reload={q.load} closed={closed} />}</Load>;
}
function WorkBody({ d, set, reload, closed }: { d: Work; set(d: Work): void; reload(): Promise<void>; closed(): void }) {
  const { t, locale, toast } = useApp(), { busy, run } = useRun();
  const [doc, setDoc] = useState(d.work.draft), [adding, setAdding] = useState('');
  const id = d.work.id;
  return <div className="stack">
    <h2>{d.work.title}</h2>
    {d.work.instructions && <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{d.work.instructions}</p>}
    {d.work.due_at && <p className="small mute">{t('tw_due')}: {new Date(d.work.due_at).toLocaleDateString(locale)}</p>}
    {d.sections.map((s) => <SectionCard key={`${s.id}:${s.version}`} work={id} s={s} d={d} set={set} reload={reload} />)}
    {d.coordinator && <form className="row" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) run(async () => { set(await api('POST', `/teamwork/${id}/sections`, { heading: adding })); setAdding(''); }); }}>
      <input className="grow" value={adding} maxLength={160} aria-label={t('ac_heading')} placeholder={t('ac_add_section')} onChange={(e) => setAdding(e.target.value)} /><button className="btn slim" disabled={busy || !adding.trim()}><Plus size={14} /></button></form>}
    <div className="row wrap">
      <button className="btn main" disabled={busy} onClick={() => run(async () => { const r = await api<{ markdown: string; missing: string[] }>('GET', `/teamwork/${id}/draft`); setDoc(r.markdown); if (r.missing.length) toast(`${t('tw_missing')}: ${r.missing.join(', ')}`); })}>{t('tw_assemble')}</button>
      {d.coordinator && <button className="btn" disabled={busy} onClick={() => run(async () => { const r = await api<{ markdown: string; kept: string[] }>('POST', `/teamwork/${id}/unify`); setDoc(r.markdown); if (r.kept.length) toast(`${t('tw_kept')}: ${r.kept.join(', ')}`); })}><Wand2 size={15} /> {busy ? t('ac_working') : t('tw_unify')}</button>}
      {d.coordinator && <button className="btn slim" disabled={busy} onClick={() => { if (confirm(`${t('delete')}: ${d.work.title}?`)) run(async () => { await api('DELETE', `/teamwork/${id}`); closed(); }); }}><Trash2 size={14} /> {t('delete')}</button>}
    </div>
    {doc && <><button className="btn slim" style={{ justifySelf: 'start' }} onClick={() => download('nexusfera-trabajo.md', doc, 'text/markdown;charset=utf-8')}><FileDown size={14} /> Markdown</button><div className="inner"><Markdown text={doc} /></div></>}
  </div>;
}

function SectionCard({ work, s, d, set, reload }: { work: string; s: Section; d: Work; set(d: Work): void; reload(): Promise<void> }) {
  const { t, me } = useApp(), { busy, run } = useRun();
  const [content, setContent] = useState(s.content), [refs, setRefs] = useState(s.refs), [openIt, setOpenIt] = useState(false);
  const mine = s.assignee === me.id, writes = d.coordinator || (mine && s.status !== 'done');
  const save = (patch: object) => run(async () => {
    try { set(await api('PATCH', `/teamwork/${work}/sections/${s.id}`, { version: s.version, ...patch })); }
    catch (e) { if (e instanceof ApiError && e.code === 'stale_version') await reload(); throw e; }
  });
  const moves: Status[] = d.coordinator ? ['pending', 'review', 'done'] : mine && s.status !== 'done' ? ['pending', 'review'] : [s.status];
  return <section className="inner stack" style={{ gap: '.5rem' }}>
    <div className="row wrap"><h3 className="grow">{s.heading}</h3>
      <select aria-label={t('status')} value={s.status} disabled={busy || moves.length < 2} onChange={(e) => save({ status: e.target.value })}>{(moves.includes(s.status) ? moves : [s.status]).map((x) => <option key={x} value={x}>{t(STATUS[x])}</option>)}</select></div>
    <div className="row wrap small">
      {d.coordinator ? <>
        <select aria-label={t('tw_assignee')} value={s.assignee ?? ''} disabled={busy} onChange={(e) => save({ assignee: e.target.value || null })}><option value="">{t('tw_unassigned')}</option>{d.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <input type="date" aria-label={t('tw_due')} value={day(s.due_at)} disabled={busy} onChange={(e) => save({ dueAt: endOfDay(e.target.value) })} />
        <button className="icon bad" aria-label={t('delete')} disabled={busy} onClick={() => { if (confirm(`${t('delete')}: ${s.heading}?`)) run(async () => set(await api('DELETE', `/teamwork/${work}/sections/${s.id}`))); }}><Trash2 size={14} /></button>
      </> : <><span className="grow mute">{s.assignee_name ?? t('tw_unassigned')}{s.due_at ? ` · ${new Date(s.due_at).toLocaleDateString(me.locale)}` : ''}</span>
        {!s.assignee && <button className="btn slim main" disabled={busy} onClick={() => save({ assignee: me.id })}>{t('tw_claim')}</button>}</>}
    </div>
    <details open={openIt} onToggle={(e) => setOpenIt(e.currentTarget.open)}><summary>{t('tw_content')}{s.content ? ' ✓' : ''}</summary>
      {openIt && (writes ? <div className="stack" style={{ gap: '.4rem', marginTop: '.4rem' }}>
        <textarea rows={8} maxLength={20000} aria-label={t('tw_content')} value={content} onChange={(e) => setContent(e.target.value)} />
        <label className="field">{t('ac_references')}<small className="mute">{t('tw_refs_hint')}</small><textarea rows={3} maxLength={6000} value={refs} onChange={(e) => setRefs(e.target.value)} /></label>
        <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy || (content === s.content && refs === s.refs)} onClick={() => save({ content, refs })}>{t('save')}</button>
      </div> : <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{s.content || '—'}</p>)}
    </details>
  </section>;
}
