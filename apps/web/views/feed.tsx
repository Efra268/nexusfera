'use client';
import { Heart, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Prefs } from '@nexusfera/modules/social-network/feed';
import type { Post } from '@nexusfera/modules/social-network/posts';
import { Composer } from '@/components/Composer';
import { PostList } from '@/components/PostList';
import { Seal } from '@/components/Seal';
import type { Verified } from '@nexusfera/modules/verification/verification';
import { ReportDialog } from '@/components/Report';
import { PostView } from '@/components/Post';
import { Picker, Sticker } from '@/components/Picker';
import { StoryBar } from '@/components/Stories';
import { Avatar, Dialog, Empty, Load, RichText, TopicOrb } from '@/components/ui';
import { CHANGELOG, latestUpdate } from '@/lib/changelog';
import { ago, api, useApi, useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const MODES: [string, Key][] = [['for-you', 'for_you'], ['following', 'following'], ['latest', 't_general'], ['discover', 'discover']];
/** A dismissible banner at the top of Home announcing the newest update, so people notice it. */
function UpdateBanner() {
  const { t, locale } = useApp();
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(localStorage.getItem('nx-seen-news') !== latestUpdate); } catch { /* private mode */ } }, []);
  if (!show) return null;
  const u = CHANGELOG[0]; const i = locale === 'es' ? 0 : locale === 'en' ? 1 : 2;
  const seen = () => { try { localStorage.setItem('nx-seen-news', latestUpdate); window.dispatchEvent(new Event('nx-news-seen')); } catch { /* private mode */ } setShow(false); };
  return <div className="newsbar">
    <Sparkles size={18} aria-hidden />
    <Link href="/novedades" className="grow" onClick={seen}><strong>{t('whats_new')}: </strong>{u.title[i]}</Link>
    <button className="icon" aria-label={t('close')} onClick={seen}><X size={18} /></button>
  </div>;
}
export function Home() {
  const { t, fail } = useApp();
  const [mode, setMode] = useState('for-you'), [topic, setTopic] = useState(''), [tune, setTune] = useState(false), [more, setMore] = useState(false);
  useEffect(() => { const m = localStorage.getItem('nx-feed'); if (MODES.some((x) => x[0] === m)) setMode(m!); }, []);
  const path = `/feed?mode=${mode}&kind=text${mode === 'latest' && topic ? `&topic=${topic}` : ''}`;
  const q = useApi<{ posts: Post[]; next: string | null }>(path);
  const set = (f: (x: Post[]) => Post[]) => q.set((d) => d && { ...d, posts: f(d.posts) });
  const next = async () => { setMore(true); try { const r = await api('GET', `${path}&cursor=${encodeURIComponent(q.data!.next!)}`); q.set((d) => { const have = new Set(d!.posts.map((p) => p.id)); return { posts: [...d!.posts, ...r.posts.filter((p: Post) => !have.has(p.id))], next: r.next }; }); } catch (e) { fail(e); } finally { setMore(false); } };
  return <>
    <div className="top"><h1>{t('home')}</h1><button className="icon" aria-label={t('tune')} title={t('tune')} onClick={() => setTune(true)}><SlidersHorizontal size={21} /></button></div>
    <UpdateBanner />
    <StoryBar />
    <Composer topic={mode === 'latest' ? topic : ''} onPost={(p) => set((x) => [p, ...x])} />
    <div className="tabs" role="tablist">{MODES.map(([m, k]) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); localStorage.setItem('nx-feed', m); }}>{t(k)}</button>)}</div>
    {mode === 'latest' && <div className="topics" role="group" aria-label={t('topic')}>{TOPICS.map((x, i) => { const v = i ? x : ''; return <button key={x} className="chip" aria-pressed={topic === v} onClick={() => setTopic(v)}><TopicOrb topic={x} />{t(`t_${x}`)}</button>; })}</div>}
    <Load q={q}>{(d) => <>{d.posts.length ? <PostList posts={d.posts} set={set} /> : <Empty>{t(mode === 'following' ? 'empty_following' : mode === 'latest' && topic ? 'empty_topic' : 'empty_feed')}</Empty>}{d.next && <div className="pad" style={{ textAlign: 'center' }}><button className="btn" disabled={more} onClick={next}>{t('load_more')}</button></div>}</>}</Load>
    {tune && <Tune onClose={() => setTune(false)} onSaved={q.load} />}
  </>;
}
function Tune({ onClose, onSaved }: { onClose(): void; onSaved(): void }) {
  const { t, fail, toast } = useApp();
  const q = useApi<Prefs>('/feed/preferences');
  return <Dialog title={t('tune')} onClose={onClose}><Load q={q}>{(p) => <div className="stack">
    <label className="check"><input type="checkbox" checked={p.personalized} onChange={(e) => q.set({ ...p, personalized: e.target.checked })} /><span>{t('personalized')}<small>{t('personalized_hint')}</small></span></label>
    {([['diversity', 'diversity'], ['freshness', 'freshness'], ['learning', 'learning_pref']] as [keyof Prefs, Key][]).map(([k, label]) => <label key={k} className="field">{t(label)}<input type="range" min={0} max={100} step={5} disabled={!p.personalized} value={p[k] as number} onChange={(e) => q.set({ ...p, [k]: +e.target.value })} /></label>)}
    <div className="field">{t('muted')}<div className="chips">{TOPICS.slice(1).map((x) => <button key={x} className="chip" aria-pressed={p.muted_topics.includes(x)} onClick={() => q.set({ ...p, muted_topics: p.muted_topics.includes(x) ? p.muted_topics.filter((y) => y !== x) : [...p.muted_topics, x] })}><TopicOrb topic={x} />{t(`t_${x}`)}</button>)}</div></div>
    <div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn main" onClick={async () => { try { await api('PUT', '/feed/preferences', p); toast(t('changes_saved')); onSaved(); onClose(); } catch (e) { fail(e); } }}>{t('save_changes')}</button></div>
  </div>}</Load></Dialog>;
}
/** Any screen that is a title and a list of posts. */
export function Posts({ path, title, empty }: { path: string; title: string; empty: Key }) {
  const { t } = useApp();
  const q = useApi<Post[]>(path);
  return <><div className="top"><h1>{title}</h1></div><div className="rule" /><Load q={q}>{(d) => d.length ? <PostList posts={d} set={(f) => q.set((x) => x && f(x))} /> : <Empty>{t(empty)}</Empty>}</Load></>;
}
export const Saved = () => <Posts path="/saved" title={useApp().t('saved')} empty="no_saved" />;

type C = { id: string; parent_id: string | null; body: string; sticker: string | null; created_at: string; edited: boolean; mine: boolean; handle: string; name: string; avatar_id: string | null; verified: Verified | null; likes: number; liked: boolean };
export function PostPage({ id }: { id: string }) {
  const { t, me, locale, fail } = useApp();
  const router = useRouter();
  const q = useApi<{ post: Post; comments: C[] }>(`/posts/${id}`);
  const [text, setText] = useState(''), [to, setTo] = useState<C | null>(null), [report, setReport] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const send = async () => { setBusy(true); try { await api('POST', `/posts/${id}/comments`, { body: text, parentId: to?.id }); setText(''); setTo(null); await q.load(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const sendSticker = async (sticker: string) => { setBusy(true); try { await api('POST', `/posts/${id}/comments`, { body: '', parentId: to?.id, sticker }); setTo(null); await q.load(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const like = async (c: C) => { try { await api('PUT', `/comments/${c.id}/like`, { on: !c.liked }); await q.load(); } catch (e) { fail(e); } };
  const saveEdit = async () => { if (!edit) return; try { await api('PATCH', `/comments/${edit.id}`, { body: edit.body }); setEdit(null); await q.load(); } catch (e) { fail(e); } };
  const one = (c: C) => <><Avatar p={c} size={c.parent_id ? 28 : 36} /><div><div className="post" style={{ display: 'block', padding: 0, border: 0 }}><div className="who"><Link href={`/u/${c.handle}`}>{c.name}<Seal v={c.verified} /></Link><span className="mute">{ago(c.created_at, locale)}{c.edited && ` · ${t('edited')}`}</span></div></div>
    {edit?.id === c.id
      ? <div className="stack" style={{ gap: '.4rem', marginTop: '.3rem' }}><textarea className="grow" rows={2} maxLength={2000} value={edit.body} onChange={(e) => setEdit({ id: c.id, body: e.target.value })} style={{ width: '100%', fontSize: '1rem' }} /><div className="row"><button className="btn slim" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn main slim" disabled={!edit.body.trim()} onClick={saveEdit}>{t('save_changes')}</button></div></div>
      : <>{c.body && <p style={{ whiteSpace: 'pre-wrap' }}><RichText text={c.body} /></p>}{c.sticker && <Sticker refr={c.sticker} size={110} />}</>}
    <div style={{ marginInlineStart: '-.6rem' }}><button className={`act${c.liked ? ' on' : ''}`} aria-pressed={c.liked} onClick={() => like(c)}><Heart size={16} fill={c.liked ? 'currentColor' : 'none'} />{c.likes || ''}</button><button className="act" onClick={() => { setTo(c); document.getElementById('comment')?.focus(); }}>{t('reply')}</button>{c.mine && <button className="act" onClick={() => setEdit({ id: c.id, body: c.body })}>{t('edit')}</button>}{c.mine ? <button className="act" onClick={async () => { try { await api('DELETE', `/comments/${c.id}`); q.load(); } catch (e) { fail(e); } }}>{t('delete')}</button> : <button className="act" onClick={() => setReport(c.id)}>{t('report')}</button>}</div></div></>;
  return <><div className="top"><h1>{t('comments')}</h1></div><div className="rule" /><Load q={q}>{(d) => <>
    <PostView post={d.post} lead onChange={(post) => q.set({ ...d, post })} onRemove={() => router.push('/home')} />
    <form className="composer" style={{ paddingTop: '1rem' }} onSubmit={(e) => { e.preventDefault(); send(); }}>
      {to && <p className="small mute">{t('reply')}: @{to.handle} <button type="button" className="btn slim" onClick={() => setTo(null)}>{t('cancel')}</button></p>}
      <div className="row" style={{ alignItems: 'flex-end' }}><Avatar p={me} size={36} link={false} /><Picker onEmoji={(e) => setText((x) => x + e)} onSticker={sendSticker} /><textarea id="comment" className="grow" rows={1} style={{ minHeight: '2.6rem', fontSize: '1rem' }} maxLength={2000} value={text} placeholder={t('comment')} aria-label={t('comment')} onChange={(e) => setText(e.target.value)} /><button className="btn main" disabled={!text.trim() || busy}>{t('comment')}</button></div>
    </form>
    <ul className="thread" style={{ paddingBottom: '2rem' }}>{d.comments.filter((c) => !c.parent_id).map((c) => { const kids = d.comments.filter((x) => x.parent_id === c.id); return <li key={c.id}>{one(c)}{kids.length > 0 && <ul style={{ gridColumn: 2 }}>{kids.map((k) => <li key={k.id}>{one(k)}</li>)}</ul>}</li>; })}</ul>
  </>}</Load>{report && <ReportDialog kind="comment" id={report} onClose={() => setReport(null)} />}</>;
}
