'use client';
import { SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Prefs } from '@nexusfera/modules/social-network/feed';
import type { Post } from '@nexusfera/modules/social-network/posts';
import { Composer } from '@/components/Composer';
import { PostList } from '@/components/PostList';
import { Seal } from '@/components/Seal';
import { PostView } from '@/components/Post';
import { Comments, type C } from '@/components/Comments';
import { StoryBar } from '@/components/Stories';
import { Dialog, Empty, Load, TopicOrb } from '@/components/ui';
import { isUnseen } from '@/lib/news';
import { api, useApi, useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const MODES: [string, Key][] = [['for-you', 'for_you'], ['following', 'following'], ['latest', 't_general'], ['discover', 'discover']];
// Quick selector on the "Para ti" feed: each lifts a kind of content without hiding the rest.
const FOCI: [string, Key][] = [['all', 'focus_all'], ['learn', 'focus_learn'], ['debate', 'focus_debate']];
/** A dismissible banner at the top of Home announcing the newest update, so people notice it. */
function UpdateBanner() {
  const { t, locale, latest } = useApp();
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(isUnseen(localStorage.getItem('nx-seen-news'), latest.at)); } catch { /* private mode */ } }, [latest.at]);
  if (!show) return null;
  const i = locale === 'es' ? 0 : locale === 'en' ? 1 : 2;
  const seen = () => { try { localStorage.setItem('nx-seen-news', latest.at); window.dispatchEvent(new Event('nx-news-seen')); } catch { /* private mode */ } setShow(false); };
  return <div className="newsbar">
    <Sparkles size={18} aria-hidden />
    <Link href="/novedades" className="grow" onClick={seen}><strong>{t('whats_new')}: </strong>{latest.title[i]}</Link>
    <button className="icon" aria-label={t('close')} onClick={seen}><X size={18} /></button>
  </div>;
}
/** A dismissible "first steps" card for new people, pointing them to the things that make the app click:
 *  ask the AI, build a schedule, learn, and find people. Hidden for good once dismissed (localStorage). */
function FirstSteps() {
  const { t } = useApp();
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(!localStorage.getItem('nx-onboarded')); } catch { /* private mode */ } }, []);
  if (!show) return null;
  const done = () => { try { localStorage.setItem('nx-onboarded', '1'); } catch { /* private mode */ } setShow(false); };
  const steps: [string, Key][] = [['/nexus', 'onb_nexus'], ['/study', 'onb_study'], ['/learn', 'onb_learn'], ['/search', 'onb_discover']];
  return <div className="newsbar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '.5rem' }}>
    <div className="row" style={{ alignItems: 'center', gap: '.4rem' }}>
      <Sparkles size={18} aria-hidden /><strong className="grow">{t('onb_title')}</strong>
      <button className="icon" aria-label={t('close')} onClick={done}><X size={18} /></button>
    </div>
    <div className="row wrap" style={{ gap: '.4rem' }}>{steps.map(([href, k]) => <Link key={href} href={href} className="chip" onClick={done}>{t(k)}</Link>)}</div>
  </div>;
}
export function Home() {
  const { t, fail } = useApp();
  const [mode, setMode] = useState('for-you'), [topic, setTopic] = useState(''), [focus, setFocus] = useState('all'), [tune, setTune] = useState(false), [more, setMore] = useState(false);
  useEffect(() => { const m = localStorage.getItem('nx-feed'); if (MODES.some((x) => x[0] === m)) setMode(m!); const f = localStorage.getItem('nx-focus'); if (FOCI.some((x) => x[0] === f)) setFocus(f!); }, []);
  const path = `/feed?mode=${mode}&kind=text${mode === 'latest' && topic ? `&topic=${topic}` : ''}${mode === 'for-you' && focus !== 'all' ? `&focus=${focus}` : ''}`;
  const q = useApi<{ posts: Post[]; next: string | null }>(path);
  const set = (f: (x: Post[]) => Post[]) => q.set((d) => d && { ...d, posts: f(d.posts) });
  const next = async () => { setMore(true); try { const r = await api('GET', `${path}&cursor=${encodeURIComponent(q.data!.next!)}`); q.set((d) => { const have = new Set(d!.posts.map((p) => p.id)); return { posts: [...d!.posts, ...r.posts.filter((p: Post) => !have.has(p.id))], next: r.next }; }); } catch (e) { fail(e); } finally { setMore(false); } };
  return <>
    <div className="top"><h1>{t('home')}</h1><button className="icon" aria-label={t('tune')} title={t('tune')} onClick={() => setTune(true)}><SlidersHorizontal size={21} /></button></div>
    <UpdateBanner />
    <FirstSteps />
    <StoryBar />
    <Composer topic={mode === 'latest' ? topic : ''} onPost={(p) => set((x) => [p, ...x])} />
    <div className="tabs" role="tablist">{MODES.map(([m, k]) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); localStorage.setItem('nx-feed', m); }}>{t(k)}</button>)}</div>
    {(mode === 'for-you' || mode === 'discover') && <div className="topics" role="group" aria-label={t('feed_focus')}>
      {FOCI.map(([f, k]) => <button key={f} className="chip" aria-pressed={mode === 'for-you' && focus === f} onClick={() => { setMode('for-you'); setFocus(f); localStorage.setItem('nx-feed', 'for-you'); localStorage.setItem('nx-focus', f); }}>{t(k)}</button>)}
      <button className="chip" aria-pressed={mode === 'discover'} onClick={() => { setMode('discover'); localStorage.setItem('nx-feed', 'discover'); }}>{t('discover')}</button>
    </div>}
    {mode === 'latest' && <div className="topics" role="group" aria-label={t('topic')}>{TOPICS.map((x, i) => { const v = i ? x : ''; return <button key={x} className="chip" aria-pressed={topic === v} onClick={() => setTopic(v)}><TopicOrb topic={x} />{t(`t_${x}`)}</button>; })}</div>}
    <Load q={q}>{(d) => <>{d.posts.length ? <PostList posts={d.posts} set={set} /> : <Empty>{t(mode === 'following' ? 'empty_following' : mode === 'latest' && topic ? 'empty_topic' : 'empty_feed')}</Empty>}{d.next && <div className="pad" style={{ textAlign: 'center' }}><button className="btn" disabled={more} aria-busy={more} onClick={next}>{t('load_more')}</button></div>}</>}</Load>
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

export function PostPage({ id }: { id: string }) {
  const { t } = useApp();
  const router = useRouter();
  const q = useApi<{ post: Post; comments: C[] }>(`/posts/${id}`);
  return <><div className="top"><h1>{t(q.data?.post.question ? 'answers' : 'comments')}</h1></div><div className="rule" /><Load q={q}>{(d) => <>
    <PostView post={d.post} lead onChange={(post) => q.set({ ...d, post })} onRemove={() => router.push('/home')} />
    <Comments postId={id} comments={d.comments} reload={q.load} question={d.post.question ? { ...d.post.question, asker: d.post.mine, onSolve: async (commentId) => { await api('PUT', `/posts/${id}/solution`, { commentId }); await q.load(); } } : undefined} />
  </>}</Load></>;
}
