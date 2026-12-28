'use client';
import { Bell, BookOpen, Bookmark, Clapperboard, ClipboardList, Crown, GraduationCap, House, ListTodo, LogOut, Mail, Newspaper, Plus, Search, Settings, Shield, Sparkles, SlidersHorizontal, UserRound, UsersRound, WifiOff, Wrench } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { isUnseen } from '@/lib/news';
import { api, useApi, useApp } from '@/lib/client';
import { flushQueue } from '@/lib/offline';
import type { Key } from '@/lib/i18n';
import { AccountSwitcher } from './AccountSwitcher';
import { FeedbackButton } from './Feedback';
import { useNexus } from './Nexus';
import { RatePrompt } from './RatePrompt';
import { PushPrompt } from './Push';
import { InstallBanner, InstallButton } from './Pwa';
import { SeasonGreeting } from './Season';
import { Seal } from './Seal';
import { Avatar, Dialog, Mark } from './ui';

const NexusIcon = () => <Mark size={22} />;
// Prefetching all seventeen menu entries spends data on screens rarely opened.
const OFTEN = new Set(['/home', '/nexus', '/videos', '/messages', '/study']);
export function Shell({ children }: { children: ReactNode }) {
  const { me, t, badges, latest } = useApp();
  const path = usePathname(), nexus = useNexus();
  const [more, setMore] = useState(false);
  const [freshNews, setFreshNews] = useState(false);
  useEffect(() => { const check = () => { try { setFreshNews(isUnseen(localStorage.getItem('nx-seen-news'), latest.at)); } catch { /* private mode */ } }; check(); window.addEventListener('nx-news-seen', check); return () => window.removeEventListener('nx-news-seen', check); }, [latest.at]);
  useEffect(() => { if (path === '/novedades') setFreshNews(false); }, [path]);
  // Finish an invitation that began before signing in. Only a community path is ever followed.
  const router = useRouter();
  useEffect(() => {
    const next = decodeURIComponent(document.cookie.match(/(?:^|; )nx_next=([^;]+)/)?.[1] ?? '');
    if (!next) return;
    document.cookie = 'nx_next=; Max-Age=0; Path=/';
    if (/^\/c\/[a-z0-9-]{3,40}$/.test(next) && next !== location.pathname) router.replace(next);
  }, [router]);
  const wide = /^\/(nexus|messages|admin|moderation)/.test(path);
  const at = (h: string) => (path === h || path.startsWith(`${h}/`) ? 'page' as const : undefined);
  const items: [string, Key, any, number?][] = [['/home', 'home', House], ['/nexus', 'nexus', NexusIcon], ['/learn', 'learn', BookOpen], ['/study', 'study', ListTodo], ['/academic', 'ac_nav', GraduationCap], ['/teamwork', 'tw_menu', ClipboardList], ['/tools', 'tools', Wrench], ['/offline', 'offline_nav', WifiOff], ['/videos', 'videos', Clapperboard], ['/messages', 'messages', Mail, badges.messages], ['/communities', 'communities', UsersRound], ['/news', 'news', Newspaper], ['/search', 'search', Search], ['/notifications', 'notifications', Bell, badges.notifications], ['/saved', 'saved', Bookmark], ['/novedades', 'whats_new', Sparkles, freshNews ? 1 : 0], [`/u/${me.handle}`, 'profile', UserRound], ['/premium', 'premium', Crown], ['/settings', 'settings', Settings]];
  if (me.role !== 'user') items.push(['/moderation', 'moderation', Shield]);
  if (me.role === 'admin') items.push(['/admin', 'admin', SlidersHorizontal]);
  const nav = items.map(([h, k, I, n]) => <Link key={h} href={h} prefetch={OFTEN.has(h) ? undefined : false} aria-current={at(h)} onClick={() => setMore(false)}><I size={21} aria-hidden />{t(k)}{!!n && <span className="badge">{n}</span>}</Link>);
  const out = <button className="btn slim" onClick={async () => { await api('POST', '/auth/logout').catch(() => {}); location.href = '/'; }}><LogOut size={16} />{t('sign_out')}</button>;
  const tab = (h: string, k: Key, I: any, n?: number) => <Link href={h} aria-current={at(h)}><I size={22} aria-hidden />{t(k)}{!!n && <span className="badge">{n}</span>}</Link>;
  return <>
    <a className="skip" href="#content">{t('skip')}</a>
    <InstallBanner />
    <SeasonGreeting />
    <header className="topbar"><Link className="brand" href="/home"><Mark size={38} /><span>NEXUSFERA</span></Link><span className="row" style={{ gap: 0 }}><Link className="icon" href="/search" aria-label={t('search')}><Search size={21} /></Link><Link className="icon" href="/notifications" aria-label={t('notifications')} style={{ position: 'relative' }}><Bell size={21} />{!!badges.notifications && <span className="badge" style={{ position: 'absolute', top: 0, right: 0 }}>{badges.notifications}</span>}</Link><Link className="icon" href={`/u/${me.handle}`} aria-label={t('profile')} aria-current={at(`/u/${me.handle}`)} style={{ padding: '.2rem' }}><Avatar p={me} size={28} link={false} /></Link></span></header>
    <div className={`frame${wide ? ' wide' : ''}`}>
      <div className="rail"><Link className="brand" href="/home"><Mark size={46} /><span>NEXUSFERA</span></Link><nav aria-label="NEXUSFERA">{nav}</nav><span className="grow" /><InstallButton label={t('install')} /><AccountSwitcher /><FeedbackButton />{out}</div>
      <main className="column" id="content" tabIndex={-1}>{children}</main>
      {!wide && <Aside />}
    </div>
    <nav className="bottom" aria-label="NEXUSFERA">{tab('/home', 'home', House)}{tab('/videos', 'videos', Clapperboard)}{tab('/nexus', 'nexus', NexusIcon)}{tab('/messages', 'messages', Mail, badges.messages)}<button onClick={() => setMore(true)}><Plus size={22} aria-hidden />{t('more')}</button></nav>
    {more && <Dialog title={me.name} onClose={() => setMore(false)}><div className="rail" style={{ display: 'grid', position: 'static', height: 'auto', padding: 0 }}><nav>{nav}</nav><AccountSwitcher /><FeedbackButton />{out}</div></Dialog>}
    {!/^\/(nexus|messages|videos)/.test(path) && <button className="fab" onClick={() => nexus()} aria-label={t('ask_nexus')}><span style={{ background: 'var(--bg)', borderRadius: '50%', padding: 5 }}><Mark size={32} /></span><b>{t('ask_nexus')}</b></button>}
    <RatePrompt />
    <PushPrompt />
    <OfflineSync />
  </>;
}

/** When the connection returns, replay any changes made offline (SM-2 reviews, note edits) and let open pages refresh. */
function OfflineSync() {
  const { t, toast } = useApp();
  useEffect(() => {
    const sync = () => { flushQueue().then((n) => { if (n > 0) { toast(t('offline_synced')); window.dispatchEvent(new Event('nx-offline-synced')); } }).catch(() => {}); };
    sync(); // flush anything pending from a previous visit
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [t, toast]);
  return null;
}
function Aside() {
  const { t, fail } = useApp();
  const q = useApi<{ trending: any[]; people: any[] }>('/sidebar');
  return <aside className="aside">
    <form role="search" action="/search"><input type="search" name="q" placeholder={t('people_ph')} aria-label={t('find_person')} /></form>
    {!!q.data?.people.length && <section><h2>{t('people_to_follow')}</h2><ul>{q.data.people.map((p) => <li key={p.id} className="row"><Avatar p={p} size={38} /><Link className="grow clip" href={`/u/${p.handle}`} style={{ color: 'inherit', textDecoration: 'none' }}><strong style={{ fontWeight: 600 }}>{p.name}<Seal v={p.verified} /></strong><br /><span className="small mute">@{p.handle}</span></Link><button className="btn slim" onClick={async () => { try { await api('PUT', `/users/${p.id}/follow`, { on: true }); q.set({ ...q.data!, people: q.data!.people.filter((x) => x.id !== p.id) }); } catch (e) { fail(e); } }}>{t('follow')}</button></li>)}</ul></section>}
    {!!q.data?.trending.length && <section><h2>{t('trending')}</h2><ul>{q.data.trending.map((x) => <li key={x.tag}><Link href={`/tag/${encodeURIComponent(x.tag)}`}>#{x.tag}</Link>{x.people > 1 && <div className="small mute">{x.people} {t("people")}</div>}</li>)}</ul></section>}
  </aside>;
}
