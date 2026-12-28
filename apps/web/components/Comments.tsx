'use client';
import { BadgeCheck, Heart, ImagePlus, Languages, Sparkles, ThumbsUp, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import type { Verified } from '@nexusfera/modules/verification/verification';
import { ago, api, uploadFile, useApp } from '@/lib/client';
import { Picker, Sticker } from './Picker';
import { ReportDialog } from './Report';
import { Seal } from './Seal';
import { Avatar, RichText } from './ui';

export type C = { id: string; parent_id: string | null; body: string; sticker: string | null; media_id: string | null; created_at: string; edited: boolean; mine: boolean; ai?: boolean; handle: string; name: string; avatar_id: string | null; verified: Verified | null; likes: number; liked: boolean };
type M = { handle: string; name: string; avatar_id: string | null; verified: Verified | null };

/**
 * The comment thread for a post or a video: write with emojis, stickers and a photo, @-mention people with
 * autocomplete, reply, like, edit, delete, report, and translate any comment into your configured language.
 * Shared so posts and videos behave the same. Under a question, first-level comments are answers: they are
 * voted instead of liked, and the asker or the community's staff can verify one as the solution.
 */
export function Comments({ postId, comments, reload, onAdd, maxHeight, question }: { question?: { solution_id: string | null; can_solve: boolean; asker: boolean; onSolve(commentId: string | null): Promise<void> }; postId: string; comments: C[]; reload: () => void | Promise<unknown>; onAdd?: () => void; maxHeight?: string }) {
  const { t, me, locale, ai, fail } = useApp();
  const [text, setText] = useState(''), [to, setTo] = useState<C | null>(null), [report, setReport] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const [tr, setTr] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<{ id: string } | null>(null);
  const [uploading, setUploading] = useState(false), [trId, setTrId] = useState<string | null>(null);
  const [sugg, setSugg] = useState<M[]>([]);
  const ta = useRef<HTMLTextAreaElement>(null), fileRef = useRef<HTMLInputElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = () => { setText(''); setTo(null); setPhoto(null); setSugg([]); };
  const send = async () => { if ((!text.trim() && !photo) || busy) return; setBusy(true); try { await api('POST', `/posts/${postId}/comments`, { body: text, parentId: to?.id, mediaId: photo?.id }); reset(); await reload(); onAdd?.(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const sendSticker = async (sticker: string) => { setBusy(true); try { await api('POST', `/posts/${postId}/comments`, { body: '', parentId: to?.id, sticker }); setTo(null); await reload(); onAdd?.(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const like = async (c: C) => { try { await api('PUT', `/comments/${c.id}/like`, { on: !c.liked }); await reload(); } catch (e) { fail(e); } };
  const saveEdit = async () => { if (!edit) return; try { await api('PATCH', `/comments/${edit.id}`, { body: edit.body }); setEdit(null); await reload(); } catch (e) { fail(e); } };
  const translate = async (c: C) => {
    if (tr[c.id]) { setTr((m) => { const n = { ...m }; delete n[c.id]; return n; }); return; }
    if (trId) return;
    setTrId(c.id);
    try { const { text } = await api('POST', `/comments/${c.id}/translate`, { to: locale }); setTr((m) => ({ ...m, [c.id]: text })); } catch (e) { fail(e); } finally { setTrId(null); }
  };
  const pickPhoto = (f: File | undefined) => { if (!f) return; setUploading(true); uploadFile(f).then((m) => setPhoto({ id: m.id })).catch(fail).finally(() => setUploading(false)); };

  // @-mention autocomplete: look at the word the caret sits in; if it starts with @, suggest people.
  const onText = (val: string, caret: number) => {
    setText(val);
    const tok = val.slice(0, caret).match(/(?:^|[^\w@])@([a-z0-9_]{1,24})$/i)?.[1];
    clearTimeout(timer.current);
    if (tok == null) { setSugg([]); return; }
    timer.current = setTimeout(async () => { try { setSugg(await api('GET', `/people/mention?q=${encodeURIComponent(tok)}`)); } catch { setSugg([]); } }, 180);
  };
  const addMention = (handle: string) => {
    const el = ta.current; const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@([a-z0-9_]{1,24})$/i, `@${handle} `), after = text.slice(caret);
    setText(before + after); setSugg([]);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(before.length, before.length); });
  };

  const solve = async (c: C) => { if (busy) return; setBusy(true); try { await question!.onSolve(question!.solution_id === c.id ? null : c.id); } catch (e) { fail(e); } finally { setBusy(false); } };
  const write = t(question && !to ? 'answer' : 'comment'), hint = t(question && !to ? 'answer_ph' : 'comment');

  const one = (c: C) => { const answer = question && !c.parent_id, solution = answer && question.solution_id === c.id; return <><Avatar p={c} size={c.parent_id ? 28 : 36} /><div><div className="who"><Link href={`/u/${c.handle}`}>{c.name}<Seal v={c.verified} /></Link>{c.ai && <span className="chip ai-chip" title={t('ai_answer')}><Sparkles size={12} /> NexusIA</span>}{solution && <span className="chip solved-chip"><BadgeCheck size={13} /> {t('solution')}</span>}<span className="mute">{ago(c.created_at, locale)}{c.edited && ` · ${t('edited')}`}</span></div>
    {edit?.id === c.id
      ? <div className="stack" style={{ gap: '.4rem', marginTop: '.3rem' }}><textarea className="grow" rows={2} maxLength={2000} value={edit.body} onChange={(e) => setEdit({ id: c.id, body: e.target.value })} style={{ width: '100%', fontSize: '1rem' }} /><div className="row"><button className="btn slim" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn main slim" disabled={!edit.body.trim()} onClick={saveEdit}>{t('save_changes')}</button></div></div>
      : <>{c.body && <p dir="auto" style={{ whiteSpace: 'pre-wrap' }}><RichText text={tr[c.id] ?? c.body} /></p>}{c.media_id && <img src={`/api/media/${c.media_id}`} alt="" loading="lazy" style={{ maxWidth: 'min(100%, 300px)', maxHeight: 300, borderRadius: 12, marginTop: '.3rem' }} />}{c.sticker && <Sticker refr={c.sticker} size={110} />}</>}
    <div className="row" style={{ marginInlineStart: '-.6rem', flexWrap: 'wrap' }}>
      {answer ? <button className={`act${c.liked ? ' on' : ''}`} aria-pressed={c.liked} aria-label={`${t('vote_answer')}: ${c.likes}`} title={t('vote_answer')} disabled={c.mine} onClick={() => like(c)}><ThumbsUp size={16} fill={c.liked ? 'currentColor' : 'none'} />{c.likes}</button>
        : <button className={`act${c.liked ? ' on' : ''}`} aria-pressed={c.liked} aria-label={`${t('like')}: ${c.likes}`} onClick={() => like(c)}><Heart size={16} fill={c.liked ? 'currentColor' : 'none'} />{c.likes || ''}</button>}
      {answer && question.can_solve && !c.ai && (question.asker || !c.mine) && <button className={`act${solution ? ' on' : ''}`} aria-pressed={!!solution} disabled={busy} onClick={() => solve(c)}><BadgeCheck size={16} />{t(solution ? 'unmark_solution' : 'mark_solution')}</button>}
      <button className="act" onClick={() => { setTo(c); ta.current?.focus(); }}>{t('reply')}</button>
      {ai && c.body.trim() && <button className="act" disabled={trId === c.id} aria-busy={trId === c.id} onClick={() => translate(c)}><Languages size={16} />{tr[c.id] ? t('show_original') : t('translate')}</button>}
      {c.mine && <button className="act" onClick={() => setEdit({ id: c.id, body: c.body })}>{t('edit')}</button>}
      {c.mine ? <button className="act" onClick={async () => { try { await api('DELETE', `/comments/${c.id}`); await reload(); } catch (e) { fail(e); } }}>{t('delete')}</button> : <button className="act" onClick={() => setReport(c.id)}>{t('report')}</button>}
    </div></div></>; };

  // The thread is rebuilt only when something it shows changes, not on every keystroke in the composer.
  const thread = useMemo(() => <>
    {ai && <p className="small mute" style={{ margin: '.1rem 0 .5rem', display: 'flex', alignItems: 'center', gap: '.3rem' }}><Sparkles size={12} /> {t('nexus_hint')}</p>}
    {comments.length
      ? <ul className="thread" style={{ paddingBottom: '2rem', maxHeight, overflow: maxHeight ? 'auto' : undefined }}>{comments.filter((c) => !c.parent_id).map((c) => { const kids = comments.filter((x) => x.parent_id === c.id); return <li key={c.id} className={question?.solution_id === c.id ? 'solved' : undefined}>{one(c)}{kids.length > 0 && <ul style={{ gridColumn: 2 }}>{kids.map((k) => <li key={k.id}>{one(k)}</li>)}</ul>}</li>; })}</ul>
      : <p className="mute" style={{ textAlign: 'center', padding: 'var(--s5)' }}>{t(question ? 'no_answers' : 'no_comments')}</p>}
    {report && <ReportDialog kind="comment" id={report} onClose={() => setReport(null)} />}
  </>, [comments, tr, edit, trId, busy, question, ai, locale, t, maxHeight, report]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>
    <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
      {to && <p className="small mute">{t('reply')}: @{to.handle} <button type="button" className="btn slim" onClick={() => setTo(null)}>{t('cancel')}</button></p>}
      {uploading && <div className="mute" aria-live="polite" style={{ height: 90, width: 120, borderRadius: 10, background: 'var(--line)', marginBottom: '.4rem', display: 'grid', placeItems: 'center', fontSize: '.8rem' }}>…</div>}
      {photo && !uploading && <div style={{ position: 'relative', width: 'fit-content', marginBottom: '.4rem' }}><img src={`/api/media/${photo.id}`} alt="" style={{ height: 90, borderRadius: 10 }} /><button type="button" className="icon" aria-label={t('remove')} onClick={() => setPhoto(null)} style={{ position: 'absolute', top: 2, insetInlineEnd: 2, background: 'var(--bg)', width: 28, height: 28 }}><X size={15} /></button></div>}
      {sugg.length > 0 && <ul className="menu" style={{ listStyle: 'none', margin: '0 0 .4rem', padding: '.3rem', border: '1px solid var(--line)', borderRadius: 12, maxHeight: 200, overflow: 'auto' }}>{sugg.map((s) => <li key={s.handle}><button type="button" className="row" style={{ gap: '.5rem', width: '100%', background: 'none', border: 0, padding: '.35rem', cursor: 'pointer', textAlign: 'start' }} onClick={() => addMention(s.handle)}><Avatar p={s} size={28} link={false} /><span className="grow clip"><strong style={{ fontWeight: 600 }}>{s.name}<Seal v={s.verified} /></strong> <span className="mute small">@{s.handle}</span></span></button></li>)}</ul>}
      <div className="row reply-row" style={{ alignItems: 'flex-end' }}>
        <Avatar p={me} size={36} link={false} />
        <Picker onEmoji={(e) => setText((x) => x + e)} onSticker={sendSticker} />
        <button type="button" className="icon" title={t('add_media')} aria-label={t('add_media')} disabled={busy || uploading || !!photo} onClick={() => fileRef.current?.click()}><ImagePlus size={20} /></button>
        <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        <textarea ref={ta} id="comment" className="grow" rows={1} style={{ minHeight: '2.6rem', fontSize: '1rem' }} maxLength={2000} value={text} placeholder={hint} aria-label={hint} onChange={(e) => onText(e.target.value, e.target.selectionStart ?? e.target.value.length)} onKeyDown={(e) => { if (e.key === 'Escape' && sugg.length) { e.preventDefault(); setSugg([]); } }} onBlur={() => setTimeout(() => setSugg([]), 150)} />
        <button className="btn main" disabled={(!text.trim() && !photo) || busy || uploading} aria-busy={busy || uploading}>{write}</button>
      </div>
    </form>
    {thread}
  </>;
}
