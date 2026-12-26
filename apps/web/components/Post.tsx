'use client';
import { BadgeCheck, Bookmark, CalendarClock, ChevronDown, CircleQuestionMark, Ellipsis, Eye, Heart, Languages, MessageCircle, Repeat2, Scale } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Post } from '@nexusfera/modules/social-network/posts';
import { ago, api, useApp, useSeen } from '@/lib/client';
import { AudioNote } from '@/components/Voice';
import type { Key } from '@/lib/i18n';
import { Composer } from './Composer';
import { useNexus } from './Nexus';
import { Seal } from './Seal';
import { ReportDialog } from './Report';
import { Avatar, Dialog, Mark, Menu, PlusBadge, RichText, TopicOrb } from './ui';

export const REACTIONS: [string, string, Key][] = [['like', '❤️', 'like'], ['insight', '💡', 'insight'], ['love', '🤩', 'love'], ['laugh', '😄', 'laugh'], ['disagree', '🤔', 'disagree']];
// Topics that get an ethical-context card (mirrors DEBATE_TOPICS on the server; kept here so the client bundle stays server-free).
const CONTEXT_TOPICS = new Set(['philosophy', 'politics', 'economics', 'religion', 'history']);
type Note = { summary: string; biases: string[]; perspectives: string[] } | null;
/**
 * Collapsible "Contexto IA" card for debate/news posts. It adds neutral context (summary, possible
 * biases, other perspectives) beside the post — it never hides or changes the original. Nothing is
 * fetched until the reader opens it; the first reader to generate it spends a little AI quota, then
 * the note is cached and shown to everyone for free.
 */
function ContextCard({ id }: { id: string }) {
  const { t, fail } = useApp();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<Note | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    const next = !open; setOpen(next);
    if (next && note === undefined) { try { setNote((await api('GET', `/posts/${id}/context`)).note); } catch { setNote(null); } }
  };
  const generate = async () => { if (busy) return; setBusy(true); try { setNote((await api('POST', `/posts/${id}/context`)).note); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <div className="context">
    <button type="button" className="context-head" aria-expanded={open} onClick={toggle}><Scale size={15} aria-hidden /><span className="grow">{t('context_ai')}</span><ChevronDown size={16} aria-hidden style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} /></button>
    {open && <div className="context-body">
      {note === undefined ? <p className="mute small">{t('context_loading')}…</p>
        : note === null ? <div className="stack" style={{ gap: '.5rem' }}><p className="mute small">{t('context_none')}</p><button type="button" className="btn slim main" disabled={busy} aria-busy={busy} onClick={generate}><Scale size={15} /> {t('context_generate')}</button></div>
        : <>
          <p>{note.summary}</p>
          {note.biases.length > 0 && <><h4>{t('context_biases')}</h4><ul>{note.biases.map((b, i) => <li key={i}>{b}</li>)}</ul></>}
          {note.perspectives.length > 0 && <><h4>{t('context_perspectives')}</h4><ul>{note.perspectives.map((b, i) => <li key={i}>{b}</li>)}</ul></>}
          <p className="mute small context-note">{t('context_note')}</p>
        </>}
    </div>}
  </div>;
}
const Media = ({ items }: { items: Post['media'] }) => items.length ? <div className={`pics n${items.length}`}>{items.map((m) => m.kind === 'image' ? <a key={m.id} href={`/api/media/${m.id}`} target="_blank" rel="noreferrer"><img src={`/api/media/${m.id}`} alt="" loading="lazy" /></a> : m.kind === 'audio' ? <AudioNote key={m.id} id={m.id} transcript={m.transcript} /> : <video key={m.id} src={`/api/media/${m.id}`} controls playsInline preload="metadata" />)}</div> : null;

export function PostView({ post, lead, onChange, onRemove }: { post: Post; lead?: boolean; onChange(p: Post): void; onRemove(): void }) {
  const { t, locale, ai, toast, fail } = useApp();
  const nexus = useNexus();
  const [dialog, setDialog] = useState<'quote' | 'report' | 'delete' | 'edit' | null>(null);
  const [tr, setTr] = useState<string | null>(null), [busy, setBusy] = useState(false), [edit, setEdit] = useState('');
  // A plain repost shows the original post, and every action applies to that one.
  const plain = !post.body && !post.media.length && !post.poll && post.repost;
  const p = plain ? post.repost! : post;
  const put = (n: Post) => onChange(plain ? { ...post, repost: { ...n, reason: undefined } } : { ...n, reason: post.reason });
  const act = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { fail(e); } };
  const total = Object.values(p.reactions).reduce((a, b) => a + b, 0);
  const votes = p.poll?.reduce((a, o) => a + o.votes, 0) ?? 0;
  const r = post.reason;
  const why = plain ? `${post.author.name} ${t('reposted')}` : r ? t(`why_${r.code}` as Key, { t: r.topic ? t(`t_${r.topic}` as Key) : '' }) : null;
  const canTranslate = ai && p.body && p.lang !== locale;
  const seenRef = useSeen(p.id, !plain);
  return <article ref={seenRef} className={`post${lead ? ' lead' : ''}`} data-post={p.id}>
    {why && <p className="why">{plain ? <Repeat2 size={15} aria-hidden /> : <TopicOrb topic={p.topic} />}{why}</p>}
    <div style={{ gridColumn: 1 }}><Avatar p={p.author} /></div>
    <div style={{ minWidth: 0, gridColumn: 2 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="who grow"><Link href={`/u/${p.author.handle}`}>{p.author.name}<Seal v={p.author.verified} />{p.author.plus && <PlusBadge />}</Link><span className="mute">@{p.author.handle}</span><Link className="mute" href={`/p/${p.id}`}><time dateTime={p.created_at} title={new Date(p.created_at).toLocaleString(locale)}>{ago(p.created_at, locale)}</time></Link>{p.edited && <span className="mute" title={t('edited')}> · {t('edited')}</span>}{p.scheduled && <span className="chip" style={{ marginInlineStart: '.4rem' }}><CalendarClock size={13} /> {t('scheduled')} {new Date(p.scheduled).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>}
          {p.community && <Link className="mute" href={`/c/${p.community.slug}`}>{p.community.name}</Link>}{!r && p.topic !== 'general' && <span className="mute row" style={{ gap: '.35rem' }}><TopicOrb topic={p.topic} />{t(`t_${p.topic}` as Key)}</span>}</div>
        <Menu label={t('more')} icon={<Ellipsis size={19} />}>
          <button onClick={() => act(async () => { await navigator.clipboard.writeText(`${location.origin}/p/${p.id}`); toast(t('copied')); })}>{t('copy_link')}</button>
          {!p.mine && <button onClick={() => act(async () => { await api('POST', `/posts/${p.id}/not-interested`); toast(t('hidden_like')); onRemove(); })}>{t('not_interested')}</button>}
          {!p.mine && <button onClick={() => setDialog('report')}>{t('report')}</button>}
          {p.mine && <button onClick={() => act(async () => { await api('PUT', `/posts/${p.id}/pin`, { on: !p.pinned }); put({ ...p, pinned: !p.pinned }); toast(t(p.pinned ? 'changes_saved' : 'pin_done')); })}>{t(p.pinned ? 'unpin_post' : 'pin_post')}</button>}
          {p.mine && <button onClick={() => { setEdit(p.body); setDialog('edit'); }}>{t('edit')}</button>}
          {p.mine && <button className="bad" onClick={() => setDialog('delete')}>{t('delete')}</button>}
        </Menu>
      </div>
      {p.question && <p style={{ margin: '.3rem 0 0' }}><span className={`chip slim${p.question.solution_id ? ' solved-chip' : ''}`}>{p.question.solution_id ? <BadgeCheck size={14} aria-hidden /> : <CircleQuestionMark size={14} aria-hidden />} {t('question')} · {t(p.question.solution_id ? 'solved' : 'unsolved')}</span></p>}
      {p.body && <p className="body" dir="auto" lang={tr ? locale : p.lang === 'und' ? undefined : p.lang}><RichText text={tr ?? p.body} /></p>}
      {canTranslate && <button className="act" style={{ marginInlineStart: '-.6rem' }} disabled={busy} aria-busy={busy} onClick={() => tr ? setTr(null) : act(async () => { setBusy(true); try { setTr((await api('POST', `/posts/${p.id}/translate`, { to: locale })).text); } finally { setBusy(false); } })}><Languages size={16} />{tr ? `${t('translated_by')}. ${t('show_original')}` : t('translate')}</button>}
      <Media items={p.media} />
      {p.poll && <div className="poll">{p.poll.map((o) => p.my_vote ? <div key={o.id} className={o.id === p.my_vote ? 'mine' : ''}><i style={{ width: `${votes ? (100 * o.votes) / votes : 0}%` }} /><span>{o.label}</span><span>{votes ? Math.round((100 * o.votes) / votes) : 0}%</span></div> : <button key={o.id} onClick={() => act(async () => put(await api('POST', `/posts/${p.id}/vote`, { option: o.id })))}>{o.label}</button>)}<span className="small mute">{votes} {t('votes')}</span></div>}
      {!plain && p.repost && <Link href={`/p/${p.repost.id}`} className="inner"><strong>{p.repost.author.name}<Seal v={p.repost.author.verified} /></strong> <span className="mute small">@{p.repost.author.handle}</span><p style={{ whiteSpace: 'pre-wrap' }}>{p.repost.body.slice(0, 400)}</p></Link>}
      {ai && !plain && p.body && CONTEXT_TOPICS.has(p.topic) && <ContextCard id={p.id} />}
      <div className="acts">
        <Link className="act" href={`/p/${p.id}`} aria-label={`${t(p.question ? 'answers' : 'comments')}: ${p.comments}`}><MessageCircle size={19} />{p.comments || ''}</Link>
        <Menu side="left" className={`act${p.reposted ? ' on' : ''}`} label={`${t('repost')}: ${p.reposts}`} icon={<><Repeat2 size={20} />{p.reposts || ''}</>}>
          <button onClick={() => act(async () => { const x = await api('POST', '/posts', { repostOf: p.id }); put({ ...p, reposted: !x.undone, reposts: p.reposts + (x.undone ? -1 : 1) }); })}>{t(p.reposted ? 'unrepost' : 'repost')}</button>
          <button onClick={() => setDialog('quote')}>{t('quote')}</button>
        </Menu>
        <Menu side="left" className={`act${p.my_reaction ? ' on' : ''}`} label={`${t('react')}: ${total}`} icon={<>{p.my_reaction ? <span aria-hidden>{REACTIONS.find((x) => x[0] === p.my_reaction)?.[1]}</span> : <Heart size={19} />}{total || ''}</>}>
          {REACTIONS.map(([k, e, label]) => <button key={k} aria-pressed={p.my_reaction === k} onClick={() => act(async () => put(await api('PUT', `/posts/${p.id}/reaction`, { kind: p.my_reaction === k ? null : k })))}><span aria-hidden>{e}</span>{t(label)}<span className="grow" /><span className="mute">{p.reactions[k] ?? ''}</span></button>)}
        </Menu>
        <button className={`act${p.saved ? ' on' : ''}`} aria-pressed={p.saved} aria-label={t(p.saved ? 'unsave' : 'save')} title={t(p.saved ? 'unsave' : 'save')} onClick={() => act(async () => { await api('PUT', `/posts/${p.id}/saved`, { on: !p.saved }); put({ ...p, saved: !p.saved }); })}><Bookmark size={19} fill={p.saved ? 'currentColor' : 'none'} /></button>
        <button className="act" title={t('ask_nexus')} aria-label={t('ask_nexus')} onClick={() => nexus({ about: { kind: 'post', id: p.id } })}><Mark size={20} /><span className="act-label">{t('ask')}</span></button>
        <span className="act" aria-label={`${t('views')}: ${p.views ?? 0}`} title={t('views')} style={{ marginInlineStart: 'auto', cursor: 'default' }}><Eye size={18} />{p.views ?? 0}</span>
      </div>
    </div>
    {dialog === 'quote' && <Dialog title={t('quote')} onClose={() => setDialog(null)}><Composer quote={p} onPost={() => { setDialog(null); put({ ...p, reposts: p.reposts + 1 }); }} /><div className="inner"><strong>{p.author.name}</strong><p>{p.body.slice(0, 300)}</p></div></Dialog>}
    {dialog === 'edit' && <Dialog title={t('edit_post')} onClose={() => setDialog(null)}>
      <textarea rows={5} maxLength={5000} autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} style={{ width: '100%', resize: 'vertical' }} />
      <div className="row end"><button className="btn" onClick={() => setDialog(null)}>{t('cancel')}</button><button className="btn main" disabled={busy} aria-busy={busy} onClick={() => act(async () => { setBusy(true); try { put(await api('PATCH', `/posts/${p.id}`, { body: edit })); setDialog(null); } finally { setBusy(false); } })}>{t('save_changes')}</button></div>
    </Dialog>}
    {dialog === 'report' && <ReportDialog kind="post" id={p.id} onClose={() => setDialog(null)} />}
    {dialog === 'delete' && <Dialog title={t('delete')} onClose={() => setDialog(null)}><p>{t('delete_post_q')}</p><div className="row end"><button className="btn" onClick={() => setDialog(null)}>{t('cancel')}</button><button className="btn risk" onClick={() => act(async () => { await api('DELETE', `/posts/${p.id}`); setDialog(null); onRemove(); })}>{t('delete')}</button></div></Dialog>}
  </article>;
}
