'use client';
import dynamic from 'next/dynamic';
import { Bookmark, Briefcase, CircleQuestionMark, GraduationCap, Heart, Lock, MessageCircle, Plus, Search as SearchIcon, Share2, UserPlus, VolumeX } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Post } from '@nexusfera/modules/social-network/posts';
import { REGIONS } from '@nexusfera/core/countries';
import { countryName } from '@/lib/countries';
import { Comments, type C } from '@/components/Comments';
import { Composer } from '@/components/Composer';
import { PostList } from '@/components/PostList';
import { REACTIONS } from '@/components/Post';
import { Seal, SealNote } from '@/components/Seal';
import { ReportDialog } from '@/components/Report';
import { useNexus } from '@/components/Nexus';
import { Avatar, Dialog, Empty, Load, Mark, PlusBadge, Req, RichText, TopicOrb } from '@/components/ui';
import { ago, api, coverUrl, useApi, useApp, usePolling, xmasLive } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';
import { ShareGroup } from '@/components/ShareGroup';
const Teamwork = dynamic(() => import('./teamwork').then((m) => m.Teamwork), { ssr: false, loading: () => <div className="pad mute small">…</div> });

export function Profile({ handle }: { handle: string }) {
  const { t, locale, fail } = useApp();
  const router = useRouter();
  const q = useApi<{ profile: any; posts: Post[] }>(`/users/${encodeURIComponent(handle)}`);
  const [report, setReport] = useState(false);
  const [list, setList] = useState<null | 'followers' | 'following'>(null);
  const [tab, setTab] = useState<'posts' | 'academic'>('posts');
  const act = async (f: () => Promise<unknown>) => { try { await f(); await q.load(); } catch (e) { fail(e); } };
  return <Load q={q}>{({ profile: p, posts }) => <>
    <div className="cover" style={p.cover_id && !(p.cover_id === 'preset:xmas' && !xmasLive()) ? { backgroundImage: `url(${coverUrl(p.cover_id)})` } : undefined} />
    <div className="pad stack" style={{ marginTop: '-4.4rem' }}>
      <div className="row" style={{ alignItems: 'flex-end' }}><span style={{ border: '5px solid var(--bg)', borderRadius: '50%', background: 'var(--bg)' }}><Avatar p={p} size={100} link={false} online={p.online} /></span><span className="grow" />
        {p.mine ? <Link className="btn" href="/settings">{t('edit_profile')}</Link> : <div className="row wrap end">{!p.blocked && <><button className="btn" onClick={() => act(async () => router.push(`/messages?c=${(await api('POST', '/conversations', { kind: 'direct', members: [p.id] })).id}`))}>{t('message')}</button><button className={`btn${p.followed || p.requested ? '' : ' main'}`} onClick={() => act(() => api('PUT', `/users/${p.id}/follow`, { on: !(p.followed || p.requested) }))}>{t(p.requested ? 'requested' : p.followed ? 'unfollow' : 'follow')}</button></>}</div>}</div>
      <div><h1>{p.name}<Seal v={p.verified} />{p.plus && <PlusBadge size={20} />}</h1><p className="mute">@{p.handle}{p.country && `, ${countryName(p.country, locale)}`}{p.online && <> · <span style={{ color: 'var(--ok)', fontWeight: 600 }}>● {t('online')}</span></>}</p>{p.plus && <p style={{ marginTop: '.45rem' }}><span className="season-badge" style={{ background: 'linear-gradient(90deg,#f0b429,#b26a00)', color: '#fff' }}>⭐ {t('plus_member')}</span></p>}{(p.seasons ?? []).includes('xmas2026') && <p style={{ marginTop: '.45rem' }}><span className="season-badge">🎄 {t('season_badge_xmas')}</span></p>}</div>
      {p.verified && <SealNote v={p.verified} />}
      {p.bio && <p style={{ whiteSpace: 'pre-wrap' }}>{p.bio}</p>}
      {(p.occupation || p.university) && <p className="row wrap small mute" style={{ gap: '.3rem 1.2rem' }}>{p.occupation && <span className="row" style={{ gap: '.4rem' }}><Briefcase size={15} />{p.occupation}</span>}{p.university && <span className="row" style={{ gap: '.4rem' }}><GraduationCap size={15} />{p.university}</span>}</p>}
      <p className="row" style={{ gap: '1.3rem' }}><button type="button" className="count" onClick={() => (p.mine || p.followers_public ? setList('followers') : fail('private_list'))}><strong>{p.followers}</strong> <span className="mute">{t('followers')}</span></button><button type="button" className="count" onClick={() => (p.mine || p.following_public ? setList('following') : fail('private_list'))}><strong>{p.following}</strong> <span className="mute">{t('follows')}</span></button></p>
      {!!p.interests.length && <div className="row wrap small" style={{ gap: '.3rem 1rem' }}>{p.interests.map((x: string) => <span key={x} className="row" style={{ gap: '.4rem' }}><TopicOrb topic={x} />{t(`t_${x}` as Key)}</span>)}</div>}
      {!p.mine && <div className="row">{p.blocked && <p className="small mute grow">{t('blocked_note')}</p>}<button className="btn slim" onClick={() => act(() => api('PUT', `/users/${p.id}/block`, { on: !p.blocked }))}>{t(p.blocked ? 'unblock' : 'block')}</button><button className="btn slim" onClick={() => setReport(true)}>{t('report')}</button></div>}
    </div>
    <div className="tabs" role="tablist">{(['posts', 'academic'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(k === 'posts' ? 'posts' : 'academic')}</button>)}</div>
    <div className="rule">{p.private && !p.followed && !p.mine ? <Empty><Lock size={32} />{t('private_note')}</Empty>
      : tab === 'academic' ? <Academic handle={p.handle} />
      : posts.length ? <PostList posts={posts} set={(f) => q.set((d) => d && { ...d, posts: f(d.posts) })} /> : <Empty>{t('no_posts')}</Empty>}</div>
    {report && <ReportDialog kind="user" id={p.id} onClose={() => setReport(false)} />}
    {list && <FollowList handle={p.handle} rel={list} onClose={() => setList(null)} />}
  </>}</Load>;
}
/** Who follows someone, or who they follow — the list behind the profile counts. */
function FollowList({ handle, rel, onClose }: { handle: string; rel: 'followers' | 'following'; onClose(): void }) {
  const { t, fail } = useApp();
  const q = useApi<any[]>(`/users/${encodeURIComponent(handle)}/${rel}`);
  return <Dialog title={t(rel === 'followers' ? 'followers' : 'follows')} onClose={onClose}>
    <Load q={q}>{(d) => d.length ? <ul className="items">{d.map((p) => <li key={p.id} className="row" style={{ paddingInlineEnd: '.25rem', gap: 0 }}>
      <Link className="grow" style={{ minWidth: 0 }} href={`/u/${p.handle}`} onClick={onClose}><Avatar p={p} size={44} link={false} online={p.online} /><span className="grow clip"><strong>{p.name}<Seal v={p.verified} /></strong> <span className="mute">@{p.handle}</span>{p.bio && <><br /><span className="small mute clip">{p.bio}</span></>}</span></Link>
      {!p.mine && <button className={`btn slim${p.followed ? '' : ' main'}`} onClick={async () => { try { await api('PUT', `/users/${p.id}/follow`, { on: !p.followed }); q.set(d.map((x) => (x.id === p.id ? { ...x, followed: !p.followed } : x))); } catch (e) { fail(e); } }}>{t(p.followed ? 'unfollow' : 'follow')}</button>}</li>)}</ul> : <Empty>{t(rel === 'followers' ? 'no_followers' : 'no_following')}</Empty>}</Load>
  </Dialog>;
}
/** The "Académico" tab: Aporte Intelectual index, shared decks and featured debates. Fetched on demand. */
function Academic({ handle }: { handle: string }) {
  const { t } = useApp();
  const q = useApi<any>(`/users/${encodeURIComponent(handle)}/academic`);
  return <Load q={q}>{(d) => d.locked ? <div className="pad"><Empty><Lock size={32} />{t('private_note')}</Empty></div> : <div className="pad stack" style={{ gap: '1.2rem', paddingTop: '1rem' }}>
    <div className="aporte">
      <div className="aporte-score"><strong>{d.contribution.index}</strong><span>{t('aporte_index')}</span></div>
      <ul className="aporte-break">
        <li><b>{d.contribution.saves}</b> {t('aporte_saves')}</li>
        <li><b>{d.contribution.clones}</b> {t('aporte_clones')}</li>
        <li><b>{d.contribution.useful}</b> {t('aporte_useful')}</li>
        <li><b>{d.contribution.debates}</b> {t('aporte_debates')}</li>
        <li><b>{d.contribution.solutions}</b> {t('aporte_solutions')}</li>
      </ul>
      <p className="small mute" style={{ margin: 0 }}>{t('aporte_note')}</p>
    </div>
    {d.decks.length > 0 && <section className="stack" style={{ gap: '.5rem' }}><h2 style={{ fontSize: '1.05rem' }}>{t('shared_decks')}</h2><ul className="items plain" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.5rem' }}>{d.decks.map((k: any) => <li key={k.id}><Link className="inner" href={`/c/${k.slug}`}><strong>{k.title}</strong><br /><span className="small mute">{k.cards} {t('cards')} · {k.community}</span></Link></li>)}</ul></section>}
    {d.debates.length > 0 && <section className="stack" style={{ gap: '.3rem' }}><h2 style={{ fontSize: '1.05rem' }}>{t('featured_debates')}</h2><PostList posts={d.debates} set={() => {}} /></section>}
    {!d.decks.length && !d.debates.length && d.contribution.index === 0 && <Empty>{t('academic_empty')}</Empty>}
  </div>}</Load>;
}
type Tab = 'people' | 'posts' | 'communities';
export function Search() {
  const { t } = useApp();
  const router = useRouter(), params = useSearchParams(), start = params.get('q') ?? '';
  const [text, setText] = useState(start), [term, setTerm] = useState(start.trim()), [tab, setTab] = useState<Tab>((params.get('tab') as Tab) ?? 'people');
  useEffect(() => { setText(start); setTerm(start.trim()); }, [start]);
  useEffect(() => { const i = setTimeout(() => setTerm(text.trim()), 300); return () => clearTimeout(i); }, [text]);
  const q = useApi<{ posts: Post[]; communities: any[] }>(tab !== 'people' && term.length > 1 ? `/search?q=${encodeURIComponent(term)}` : null);
  return <><form role="search" className="pad" style={{ paddingBottom: '.4rem' }} onSubmit={(e) => { e.preventDefault(); router.replace(`/search?tab=${tab}&q=${encodeURIComponent(text)}`); }}><h1 className="vh">{t('search')}</h1><input type="search" autoFocus value={text} placeholder={t(tab === 'people' ? 'people_ph' : 'search_ph')} aria-label={t('search')} onChange={(e) => setText(e.target.value)} /></form>
    <div className="tabs" role="tablist">{([['people', 'all_people'], ['posts', 'posts'], ['communities', 'communities']] as [Tab, Key][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(l)}</button>)}</div>
    {tab === 'people' ? <People term={term} /> : term.length < 2 ? <Empty><SearchIcon size={36} /><p>{t('search_ph')}</p></Empty> : <Load q={q}>{(d) => tab === 'posts' ? d.posts.length ? <PostList posts={d.posts} set={(f) => q.set((x) => x && { ...x, posts: f(x.posts) })} /> : <Empty>{t('no_results')}</Empty>
      : d.communities.length ? <ul className="items">{d.communities.map((c) => <li key={c.slug}><Link href={`/c/${c.slug}`}><Mark size={36} /><span className="grow clip"><strong>{c.name}</strong><br /><span className="small mute">{c.description}</span></span></Link></li>)}</ul> : <Empty>{t('no_results')}</Empty>}</Load>}</>;
}
function People({ term }: { term: string }) {
  const { t, fail } = useApp();
  const [kind, setKind] = useState(''), [topic, setTopic] = useState('');
  const q = useApi<any[]>(`/people?q=${encodeURIComponent(term)}&kind=${kind}&topic=${topic}`);
  const kinds: [string, Key][] = [['', 'anyone'], ['founder', 'v_founder'], ['expert', 'k_expert'], ['creator', 'k_creator'], ['media', 'v_media'], ['official', 'v_official'], ['candidate', 'v_candidate']];
  return <><div className="row pad" style={{ paddingBlock: '.9rem', borderBottom: '1px solid var(--line)' }}><select aria-label={t('badge_filter')} value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select><select aria-label={t('topic')} value={topic} onChange={(e) => setTopic(e.target.value)}><option value="">{t('any_topic')}</option>{TOPICS.slice(1).map((x) => <option key={x} value={x}>{t(`t_${x}`)}</option>)}</select></div>
    <Load q={q}>{(d) => d.length ? <>{!term && !kind && !topic && <div className="pad" style={{ paddingBottom: 0 }}><h2>{t('discover_people')}</h2><p className="small mute">{t('discover_people_hint')}</p></div>}<ul className="items">{d.map((p) => <li key={p.id} className="row" style={{ paddingInlineEnd: '1.25rem', gap: 0 }}><Link className="grow" style={{ minWidth: 0 }} href={`/u/${p.handle}`}><Avatar p={p} size={46} link={false} online={p.online} /><span className="grow clip"><strong>{p.name}<Seal v={p.verified} /></strong> <span className="mute">@{p.handle}</span><br /><span className="small mute">{p.verified?.title || p.bio || `${p.followers} ${t('followers')}`}</span>{p.shared > 0 && <span className="small" style={{ color: 'var(--accent)' }}> · {p.shared} {t('shared_interests')}</span>}</span></Link>
      {!p.mine && <button className={`btn slim${p.followed ? '' : ' main'}`} onClick={async () => { try { await api('PUT', `/users/${p.id}/follow`, { on: !p.followed }); q.set(d.map((x) => (x.id === p.id ? { ...x, followed: !p.followed } : x))); } catch (e) { fail(e); } }}>{t(p.followed ? 'unfollow' : 'follow')}</button>}</li>)}</ul></> : <Empty>{t('no_results')}</Empty>}</Load></>;
}
export function Notifications() {
  const { t, locale, refresh, fail } = useApp();
  const q = useApi<any[]>('/notifications');
  useEffect(() => { if (q.data) refresh(); }, [q.data, refresh]);
  const decide = (n: any, ok: boolean) => async () => { try { await api('POST', `/users/${n.actor_id}/${ok ? 'accept' : 'reject'}-follow`); q.set((d) => (d ?? []).map((x) => (x.id === n.id ? { ...x, pending: false } : x))); } catch (e) { fail(e); } };
  return <><div className="top"><h1>{t('notifications')}</h1></div><div className="rule" /><Load q={q}>{(d) => d.length ? <ul className="items">{d.map((n) => <li key={n.id} className="row" style={{ paddingInlineEnd: '.25rem' }}><Link className="grow" style={n.read_at ? { minWidth: 0 } : { minWidth: 0, boxShadow: 'inset 3px 0 var(--accent)' }} href={n.target || '/home'}>{n.handle ? <Avatar p={n} size={40} link={false} /> : <Mark size={36} />}<span className="grow clip">{n.name && <strong>{n.name}<Seal v={n.verified} /> </strong>}{t(`n_${n.kind}` as Key)}<br /><span className="small mute">{ago(n.created_at, locale)}</span></span></Link>{n.kind === 'follow_request' && n.pending && <><button className="btn slim main" onClick={decide(n, true)}>{t('accept')}</button><button className="btn slim" onClick={decide(n, false)}>{t('reject')}</button></>}</li>)}</ul> : <Empty>{t('no_notifications')}</Empty>}</Load></>;
}
export function Communities() {
  const { t } = useApp();
  const q = useApi<any[]>('/communities', { cache: true });
  const [make, setMake] = useState(false);
  return <><div className="top"><h1>{t('communities')}</h1><button className="btn main" onClick={() => setMake(true)}>{t('new_community')}</button></div><div className="rule" />
    <Load q={q}>{(d) => d.length ? <ul className="items">{d.map((c) => <li key={c.id}><Link href={`/c/${c.slug}`}><span style={{ transform: 'scale(1.9)', margin: '0 .6rem', display: 'grid' }}><TopicOrb topic={c.topic} /></span><span className="grow"><strong>{c.name}</strong> {c.is_private && <Lock size={14} aria-label={t('private')} style={{ display: 'inline' }} />}<br /><span className="small mute">{c.description}</span><br /><span className="small mute">{c.members} {t('members')}{c.my_role && c.my_role !== 'pending' ? `, ${t(c.my_role as Key).toLowerCase()}` : ''}</span></span></Link></li>)}</ul> : <Empty>{t('empty_communities')}</Empty>}</Load>
    {make && <NewCommunity onClose={() => setMake(false)} />}</>;
}
function NewCommunity({ onClose }: { onClose(): void }) {
  const { t, fail } = useApp();
  const router = useRouter();
  const [f, set] = useState({ name: '', description: '', topic: 'general', isPrivate: false });
  return <Dialog title={t('new_community')} onClose={onClose}><form className="stack" onSubmit={async (e) => { e.preventDefault(); try { router.push(`/c/${(await api('POST', '/communities', f)).slug}`); } catch (x) { fail(x); } }}>
    <label className="field"><Req>{t('name')}</Req><input required minLength={3} maxLength={60} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></label>
    <label className="field">{t('description')}<textarea rows={3} maxLength={500} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} /></label>
    <label className="field">{t('topic')}<select value={f.topic} onChange={(e) => set({ ...f, topic: e.target.value })}>{TOPICS.map((x) => <option key={x} value={x}>{t(`t_${x}`)}</option>)}</select></label>
    <label className="check"><input type="checkbox" checked={f.isPrivate} onChange={(e) => set({ ...f, isPrivate: e.target.checked })} /><span>{t('private')}<small>{t('private_hint')}</small></span></label>
    <div className="row end"><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn main">{t('new_community')}</button></div></form></Dialog>;
}
export function Community({ slug }: { slug: string }) {
  const { t, fail } = useApp();
  const q = useApi<{ community: any; posts: Post[] }>(`/communities/${slug}`);
  const [tab, setTab] = useState<'posts' | 'questions' | 'teamwork' | 'members'>('posts');
  const act = async (f: () => Promise<unknown>) => { try { await f(); await q.load(); } catch (e) { fail(e); } };
  return <Load q={q}>{({ community: c, posts }) => { const inside = c.my_role && c.my_role !== 'pending'; return <>
    <div className="pad stack"><div className="row"><h1 className="grow">{c.name}</h1>{c.my_role === 'pending' ? <span className="mute">{t('requested')}</span> : inside ? c.my_role !== 'owner' && <button className="btn" onClick={() => act(() => api('POST', `/communities/${slug}/leave`))}>{t('leave')}</button> : <button className="btn main" onClick={() => act(() => api('POST', `/communities/${slug}/join`))}>{t(c.is_private ? 'request_join' : 'join')}</button>}</div>
      {inside && <ShareGroup slug={slug} name={c.name} />}
      {c.description && <p>{c.description}</p>}<p className="small mute row wrap" style={{ gap: '.4rem 1rem' }}><span className="row" style={{ gap: '.4rem' }}><TopicOrb topic={c.topic} />{t(`t_${c.topic}` as Key)}</span><span>{c.members} {t('members')}</span>{c.is_private && <span>{t('private')}</span>}</p></div>
    {!c.can_read ? <Empty><Lock size={32} />{t('private_wall')}</Empty> : <><div className="tabs" role="tablist">{(inside ? ['posts', 'questions', 'teamwork', 'members'] as const : ['posts', 'questions', 'members'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{x === 'teamwork' ? t('tw_title') : x !== 'members' ? t(x) : t('members').replace(/^./, (s) => s.toUpperCase())}</button>)}</div>
      {tab === 'teamwork' ? <Teamwork scope={{ community: slug }} /> : tab === 'members' ? <Members slug={slug} role={c.my_role} /> : tab === 'questions' ? <Questions slug={slug} topic={c.topic} canAsk={inside} /> : <>{inside && <div style={{ paddingTop: '1rem' }}><Composer communitySlug={slug} onPost={(p) => q.set((d) => d && { ...d, posts: [p, ...d.posts] })} /></div>}{posts.length ? <PostList posts={posts} set={(f) => q.set((d) => d && { ...d, posts: f(d.posts) })} /> : <Empty>{t('empty_community')}</Empty>}</>}</>}
  </>; }}</Load>;
}
const Q_FILTERS: ['' | 'open' | 'solved', Key][] = [['', 'all'], ['open', 'unsolved'], ['solved', 'solved']];
/** The Q&A side of a community: ask, and browse the questions by whether they have a verified solution. */
function Questions({ slug, topic, canAsk }: { slug: string; topic: string; canAsk: boolean }) {
  const { t } = useApp();
  const [filter, setFilter] = useState<'' | 'open' | 'solved'>('');
  const q = useApi<Post[]>(`/communities/${slug}/questions${filter ? `?filter=${filter}` : ''}`);
  return <>
    {canAsk && <div style={{ paddingTop: '1rem' }}><Composer question communitySlug={slug} topic={topic === 'general' ? '' : topic} onPost={(p) => (filter === 'solved' ? setFilter('') : q.set((d) => [p, ...(d ?? [])]))} /></div>}
    <div className="topics" role="group" aria-label={t('questions')}>{Q_FILTERS.map(([f, k]) => <button key={k} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(k)}</button>)}</div>
    <Load q={q}>{(d) => d.length ? <PostList posts={d} set={(f) => q.set((x) => x && f(x))} /> : <Empty><CircleQuestionMark size={32} aria-hidden />{t(filter ? 'empty_questions_filter' : canAsk ? 'empty_questions' : 'empty_questions_join')}</Empty>}</Load>
  </>;
}
function Members({ slug, role }: { slug: string; role: string | null }) {
  const { t, me, fail } = useApp();
  const q = useApi<any[]>(`/communities/${slug}/members`);
  const put = async (id: string, r: string | null) => { try { await api('PUT', `/communities/${slug}/members/${id}`, { role: r }); q.load(); } catch (e) { fail(e); } };
  return <Load q={q}>{(d) => <ul className="items">{d.map((m) => { const manage = m.id !== me.id && (role === 'owner' ? m.role !== 'owner' : role === 'moderator' && ['pending', 'member'].includes(m.role)); return <li key={m.id} className="row" style={{ padding: '.6rem 1.5rem' }}><Avatar p={m} size={40} /><span className="grow clip"><strong>{m.name}<Seal v={m.verified} /></strong><br /><span className="small mute">{t((m.role === 'pending' ? 'requested' : m.role) as Key)}</span></span>
    {manage && <>{m.role === 'pending' && <button className="btn slim main" onClick={() => put(m.id, 'member')}>{t('accept_member')}</button>}{role === 'owner' && m.role !== 'pending' && <button className="btn slim" onClick={() => put(m.id, m.role === 'moderator' ? 'member' : 'moderator')}>{t(m.role === 'moderator' ? 'unmake_mod' : 'make_mod')}</button>}<button className="btn slim" onClick={() => put(m.id, null)}>{t('remove')}</button></>}</li>; })}</ul>}</Load>;
}
const VIDEO_MODES: [string, Key][] = [['for-you', 'for_you'], ['following', 'following'], ['discover', 'discover']];
export function Videos() {
  const { t, fail } = useApp();
  const [mode, setMode] = useState('for-you');
  useEffect(() => { const m = localStorage.getItem('nx-videos'); if (VIDEO_MODES.some((x) => x[0] === m)) setMode(m!); }, []);
  const path = `/videos?mode=${mode}`;
  const q = useApi<{ posts: Post[]; next: string | null }>(path);
  const root = useRef<HTMLUListElement>(null);
  const [make, setMake] = useState(false), [comments, setComments] = useState<Post | null>(null), [more, setMore] = useState(false);
  useEffect(() => {
    if (!root.current) return;
    const o = new IntersectionObserver((es) => es.forEach((e) => { const v = e.target as HTMLVideoElement; if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause(); }), { threshold: .6 });
    // More than two screens away, a video lets go of its buffered data; coming back, it takes its address again.
    const near = new IntersectionObserver((es) => es.forEach((e) => {
      const v = e.target as HTMLVideoElement, src = v.dataset.src!;
      if (e.isIntersecting) { if (!v.getAttribute('src')) v.src = src; }
      else if (v.getAttribute('src')) { v.pause(); v.removeAttribute('src'); v.load(); }
    }), { root: root.current, rootMargin: '200% 0%' });
    const videos = [...root.current.querySelectorAll('video')];
    videos.forEach((v) => { o.observe(v); near.observe(v); });
    const hidden = () => { if (document.hidden) videos.forEach((v) => v.pause()); };
    document.addEventListener('visibilitychange', hidden);
    return () => { o.disconnect(); near.disconnect(); document.removeEventListener('visibilitychange', hidden); videos.forEach((v) => v.pause()); };
  }, [q.data?.posts.length]);
  const set = (p: Post) => q.set((d) => d && { ...d, posts: d.posts.map((x) => (x.id === p.id ? p : x)) });
  const loadMore = async () => {
    if (more || !q.data?.next) return;
    setMore(true);
    try { const r = await api('GET', `${path}&cursor=${encodeURIComponent(q.data.next)}`); q.set((d) => { const have = new Set(d!.posts.map((p) => p.id)); return { posts: [...d!.posts, ...r.posts.filter((p: Post) => !have.has(p.id))], next: r.next }; }); } catch (e) { fail(e); } finally { setMore(false); }
  };
  const onScroll = () => { const el = root.current; if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - el.clientHeight * 1.2) loadMore(); };
  return <>
    <div className="vcol"><h1 className="vh">{t('videos')}</h1>
      <div className="tabs" role="tablist" aria-label={t('videos')}>{VIDEO_MODES.map(([m, k]) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); localStorage.setItem('nx-videos', m); }}>{t(k)}</button>)}</div>
      <Load q={q}>{(d) => d.posts.length ? <ul className="reel" ref={root} tabIndex={0} aria-label={t('videos')} onScroll={onScroll}>{d.posts.map((p) => <VideoItem key={p.id} p={p} onChange={set} onComments={() => setComments(p)} />)}</ul>
        : <Empty>{t(mode === 'following' ? 'empty_following' : 'no_videos')}</Empty>}</Load>
    </div>
    <button className="fab" style={{ bottom: '5.5rem' }} onClick={() => setMake(true)}><span style={{ background: 'var(--bg)', borderRadius: '50%', padding: 4, display: 'grid' }}><Plus size={26} color="var(--ink)" /></span><b>{t('video_create')}</b></button>
    {make && <Dialog title={t('video_create')} onClose={() => setMake(false)}><p className="mute small">{t('video_only')}</p><Composer onPost={(p) => { setMake(false); if (p.media.some((m) => m.kind === 'video')) q.set((d) => ({ posts: [p, ...(d?.posts ?? [])], next: d?.next ?? null })); else fail('bad_file_type'); }} /></Dialog>}
    {comments && <CommentsSheet post={comments} onClose={() => setComments(null)} onChange={set} />}
  </>;
}
function VideoItem({ p, onChange, onComments }: { p: Post; onChange(p: Post): void; onComments(): void }) {
  const { t, me, toast, fail } = useApp();
  const nexus = useNexus();
  const vid = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const act = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { fail(e); } };
  const likes = Object.values(p.reactions).reduce((a, b) => a + b, 0);
  const share = () => act(async () => { const url = `${location.origin}/p/${p.id}`; if (navigator.share) await navigator.share({ url, title: p.author.name }).catch(() => {}); else { await navigator.clipboard.writeText(url); toast(t('copied')); } });
  const Rail = ({ icon, label, count, on, onClick }: { icon: any; label: string; count?: number; on?: boolean; onClick(): void }) =>
    <button className={`vbtn${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={onClick}>{icon}{count ? <b>{count}</b> : null}</button>;
  return <li><div className="stage">
    <video ref={vid} src={`/api/media/${p.media.find((m) => m.kind === 'video')!.id}`} data-src={`/api/media/${p.media.find((m) => m.kind === 'video')!.id}`} loop playsInline muted={muted} preload="none" onClick={() => { if (vid.current) vid.current.paused ? vid.current.play() : vid.current.pause(); }} />
    {muted && <button className="vmute" onClick={() => { setMuted(false); if (vid.current) { vid.current.muted = false; vid.current.play().catch(() => {}); } }}><VolumeX size={18} />{t('tap_unmute')}</button>}
    <div className="vrail">
      <Link href={`/u/${p.author.handle}`} className="vava"><Avatar p={p.author} size={48} link={false} />{!p.mine && !p.author.followed && <span className="vplus" aria-hidden><UserPlus size={13} /></span>}</Link>
      {!p.mine && <button className="vbtn small" aria-label={t(p.author.followed ? 'unfollow' : 'follow')} onClick={() => act(async () => { await api('PUT', `/users/${p.author.id}/follow`, { on: !p.author.followed }); onChange({ ...p, author: { ...p.author, followed: !p.author.followed } }); })}>{t(p.author.followed ? 'following' : 'follow')}</button>}
      <Rail icon={<Heart size={30} fill={p.my_reaction ? 'currentColor' : 'none'} />} label={t('like')} count={likes} on={!!p.my_reaction} onClick={() => act(async () => onChange(await api('PUT', `/posts/${p.id}/reaction`, { kind: p.my_reaction ? null : 'like' })))} />
      <Rail icon={<MessageCircle size={29} />} label={t('comments')} count={p.comments} onClick={onComments} />
      <Rail icon={<Bookmark size={29} fill={p.saved ? 'currentColor' : 'none'} />} label={t(p.saved ? 'unsave' : 'save')} on={p.saved} onClick={() => act(async () => { await api('PUT', `/posts/${p.id}/saved`, { on: !p.saved }); onChange({ ...p, saved: !p.saved }); })} />
      <Rail icon={<Share2 size={28} />} label={t('share')} count={p.reposts || undefined} onClick={share} />
      <Rail icon={<Mark size={30} />} label={t('ask_nexus')} onClick={() => nexus({ about: { kind: 'post', id: p.id } })} />
    </div>
    <div className="cap"><Link href={`/u/${p.author.handle}`}><strong>{p.author.name}<Seal v={p.author.verified} /></strong> <span className="small">@{p.author.handle}</span></Link>{p.body && <p><RichText text={p.body} /></p>}</div>
  </div></li>;
}
function CommentsSheet({ post, onClose, onChange }: { post: Post; onClose(): void; onChange(p: Post): void }) {
  const { t } = useApp();
  const q = useApi<{ post: Post; comments: C[] }>(`/posts/${post.id}`);
  return <Dialog title={t('comments')} onClose={onClose}><Load q={q}>{(d) =>
    <Comments postId={post.id} comments={d.comments} reload={q.load} maxHeight="45dvh" onAdd={() => onChange({ ...post, comments: post.comments + 1 })} />
  }</Load></Dialog>;
}
const CATS: [string, Key][] = [['', 'all'], ['world', 'world'], ['politics', 'politics_n'], ['science', 'science_n'], ['technology', 'technology_n'], ['economy', 'economy'], ['culture', 'culture'], ['sports', 'sports_n']];
export function News() {
  const { t, locale, me } = useApp();
  const nexus = useNexus();
  const [lang, setLang] = useState<string>(['es', 'en', 'fr'].includes(locale) ? locale : 'all'), [cat, setCat] = useState(''), [national, setNational] = useState(false), [region, setRegion] = useState(''), [cmp, setCmp] = useState<any>(null);
  const path = region ? `/news?region=${region}` : national ? '/news?national=1' : `/news?lang=${lang}&category=${cat}`;
  const q = useApi<{ articles: any[]; updated_at: string | null }>(path), [next, setNext] = useState<any>(null);
  useEffect(() => setNext(null), [path]);
  const have = q.data?.articles, look = useCallback(async () => { if (!have) return; try { const d = await api('GET', path); const ids = new Set(have.map((a) => a.id)), n = d.articles.filter((a: any) => !ids.has(a.id)).length; if (n) setNext({ ...d, n }); else q.set(d); } catch { /* the next look tries again */ } }, [path, have]);
  usePolling(look, 180_000);
  return <><div className="top"><h1>{t('news')}</h1><div className="row wrap" style={{ gap: '.5rem' }}><select style={{ width: 'auto' }} aria-label={t('regions')} value={region} onChange={(e) => { setRegion(e.target.value); if (e.target.value) setNational(false); }}><option value="">{t('regions')}</option>{REGIONS.map((r) => <option key={r} value={r}>{t(`r_${r}` as any)}</option>)}</select><select style={{ width: 'auto' }} aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value)}><option value="es">Español</option><option value="en">English</option><option value="fr">Français</option><option value="all">{t('all')}</option></select></div></div>
    <div className="tabs" role="tablist"><button role="tab" aria-selected={national} onClick={() => { setRegion(''); setNational(true); }}>{t('national')}</button>{CATS.map(([c, k]) => <button key={c} role="tab" aria-selected={!national && !region && cat === c} onClick={() => { setRegion(''); setNational(false); setCat(c); }}>{t(k)}</button>)}</div>
    {next && <div className="fresh"><button className="btn main" onClick={() => { q.set(next); setNext(null); scrollTo({ top: 0, behavior: 'smooth' }); }}>{t('news_new', { n: next.n })}</button></div>}
    <p className="pad small mute" style={{ paddingBottom: 0 }}>{q.data?.updated_at && `${t('news_updated', { d: ago(q.data.updated_at, locale) })} `}{t('news_note')}</p>
    <Load q={q}>{({ articles: d }) => d.length ? d.map((a) => <article key={a.id} className="story" lang={a.lang}><p className="small mute"><strong>{a.source}</strong>, <time dateTime={a.published_at}>{ago(a.published_at, locale)}</time>{a.is_opinion && <> <span className="chip" style={{ padding: '0 .5rem', fontSize: '.78rem' }}>{t('opinion')}</span></>}</p><h2><a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a></h2><p className="mute">{a.summary}</p>
      <div className="row wrap" style={{ marginTop: '.8rem', gap: '.5rem' }}><button className="btn slim" onClick={() => nexus({ about: { kind: 'article', id: a.id } })}><Mark size={18} />{t('ask_nexus')}</button><button className="btn slim" onClick={() => setCmp(a)}>{t('compare')}</button><a className="btn slim" href={a.url} target="_blank" rel="noopener noreferrer">{t('read_at', { s: a.source })}</a></div></article>) : <Empty>{national ? (me.country ? t('no_country_news') : t('set_country_news')) : t('no_news')}</Empty>}</Load>
    {cmp && <Compare a={cmp} onClose={() => setCmp(null)} />}</>;
}
function Compare({ a, onClose }: { a: any; onClose(): void }) {
  const { t, locale } = useApp();
  const q = useApi<any[]>(`/news/${a.id}/compare`);
  const row = (x: any) => <li key={x.id} lang={x.lang} style={{ paddingBlock: '.8rem', borderTop: '1px solid var(--line)' }}><p className="small mute"><strong>{x.source}</strong>, {ago(x.published_at, locale)}{x.is_opinion && `, ${t('opinion').toLowerCase()}`}</p><a href={x.url} target="_blank" rel="noopener noreferrer"><strong>{x.title}</strong></a><p className="small">{x.summary}</p></li>;
  return <Dialog title={t('compare')} onClose={onClose}><ul>{row(a)}</ul><Load q={q}>{(d) => d.length ? <ul>{d.map(row)}</ul> : <p className="mute">{t('no_compare')}</p>}</Load><div className="row end"><button className="btn" onClick={onClose}>{t('close')}</button></div></Dialog>;
}
