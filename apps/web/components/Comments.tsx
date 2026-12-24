'use client';
import { Heart, Languages } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Verified } from '@nexusfera/modules/verification/verification';
import { ago, api, useApp } from '@/lib/client';
import { Picker, Sticker } from './Picker';
import { ReportDialog } from './Report';
import { Seal } from './Seal';
import { Avatar, RichText } from './ui';

export type C = { id: string; parent_id: string | null; body: string; sticker: string | null; created_at: string; edited: boolean; mine: boolean; handle: string; name: string; avatar_id: string | null; verified: Verified | null; likes: number; liked: boolean };

/**
 * The comment thread for a post or a video: write with emojis and stickers, reply, like, edit, delete,
 * report, and translate any comment into your configured language. Shared so posts and videos behave the same.
 */
export function Comments({ postId, comments, reload, onAdd, maxHeight }: { postId: string; comments: C[]; reload: () => void | Promise<unknown>; onAdd?: () => void; maxHeight?: string }) {
  const { t, me, locale, ai, fail } = useApp();
  const [text, setText] = useState(''), [to, setTo] = useState<C | null>(null), [report, setReport] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const [tr, setTr] = useState<Record<string, string>>({});

  const send = async () => { if (!text.trim() || busy) return; setBusy(true); try { await api('POST', `/posts/${postId}/comments`, { body: text, parentId: to?.id }); setText(''); setTo(null); await reload(); onAdd?.(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const sendSticker = async (sticker: string) => { setBusy(true); try { await api('POST', `/posts/${postId}/comments`, { body: '', parentId: to?.id, sticker }); setTo(null); await reload(); onAdd?.(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const like = async (c: C) => { try { await api('PUT', `/comments/${c.id}/like`, { on: !c.liked }); await reload(); } catch (e) { fail(e); } };
  const saveEdit = async () => { if (!edit) return; try { await api('PATCH', `/comments/${edit.id}`, { body: edit.body }); setEdit(null); await reload(); } catch (e) { fail(e); } };
  const translate = async (c: C) => {
    if (tr[c.id]) { setTr((m) => { const n = { ...m }; delete n[c.id]; return n; }); return; }
    try { const { text } = await api('POST', `/comments/${c.id}/translate`, { to: locale }); setTr((m) => ({ ...m, [c.id]: text })); } catch (e) { fail(e); }
  };

  const one = (c: C) => <><Avatar p={c} size={c.parent_id ? 28 : 36} /><div><div className="who"><Link href={`/u/${c.handle}`}>{c.name}<Seal v={c.verified} /></Link><span className="mute">{ago(c.created_at, locale)}{c.edited && ` · ${t('edited')}`}</span></div>
    {edit?.id === c.id
      ? <div className="stack" style={{ gap: '.4rem', marginTop: '.3rem' }}><textarea className="grow" rows={2} maxLength={2000} value={edit.body} onChange={(e) => setEdit({ id: c.id, body: e.target.value })} style={{ width: '100%', fontSize: '1rem' }} /><div className="row"><button className="btn slim" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn main slim" disabled={!edit.body.trim()} onClick={saveEdit}>{t('save_changes')}</button></div></div>
      : <>{c.body && <p style={{ whiteSpace: 'pre-wrap' }}><RichText text={tr[c.id] ?? c.body} /></p>}{c.sticker && <Sticker refr={c.sticker} size={110} />}</>}
    <div className="row" style={{ marginInlineStart: '-.6rem', flexWrap: 'wrap' }}>
      <button className={`act${c.liked ? ' on' : ''}`} aria-pressed={c.liked} onClick={() => like(c)}><Heart size={16} fill={c.liked ? 'currentColor' : 'none'} />{c.likes || ''}</button>
      <button className="act" onClick={() => { setTo(c); document.getElementById('comment')?.focus(); }}>{t('reply')}</button>
      {ai && c.body.trim() && <button className="act" onClick={() => translate(c)}><Languages size={16} />{tr[c.id] ? t('show_original') : t('translate')}</button>}
      {c.mine && <button className="act" onClick={() => setEdit({ id: c.id, body: c.body })}>{t('edit')}</button>}
      {c.mine ? <button className="act" onClick={async () => { try { await api('DELETE', `/comments/${c.id}`); await reload(); } catch (e) { fail(e); } }}>{t('delete')}</button> : <button className="act" onClick={() => setReport(c.id)}>{t('report')}</button>}
    </div></div></>;

  return <>
    <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
      {to && <p className="small mute">{t('reply')}: @{to.handle} <button type="button" className="btn slim" onClick={() => setTo(null)}>{t('cancel')}</button></p>}
      <div className="row" style={{ alignItems: 'flex-end' }}><Avatar p={me} size={36} link={false} /><Picker onEmoji={(e) => setText((x) => x + e)} onSticker={sendSticker} /><textarea id="comment" className="grow" rows={1} style={{ minHeight: '2.6rem', fontSize: '1rem' }} maxLength={2000} value={text} placeholder={t('comment')} aria-label={t('comment')} onChange={(e) => setText(e.target.value)} /><button className="btn main" disabled={!text.trim() || busy}>{t('comment')}</button></div>
    </form>
    {comments.length
      ? <ul className="thread" style={{ paddingBottom: '2rem', maxHeight, overflow: maxHeight ? 'auto' : undefined }}>{comments.filter((c) => !c.parent_id).map((c) => { const kids = comments.filter((x) => x.parent_id === c.id); return <li key={c.id}>{one(c)}{kids.length > 0 && <ul style={{ gridColumn: 2 }}>{kids.map((k) => <li key={k.id}>{one(k)}</li>)}</ul>}</li>; })}</ul>
      : <p className="mute" style={{ textAlign: 'center', padding: 'var(--s5)' }}>{t('no_comments')}</p>}
    {report && <ReportDialog kind="comment" id={report} onClose={() => setReport(null)} />}
  </>;
}
