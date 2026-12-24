'use client';
import Link from 'next/link';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { useApp } from '@/lib/client';
import { errorText } from '@/lib/i18n';
import { topicColor } from '@/lib/topics';

export const Mark = ({ size = 30 }: { size?: number }) => <img src={size < 30 ? '/brand/orb.webp' : '/brand/mark.webp'} width={size} height={size} alt="" />;
export const Orb = ({ color }: { color: string }) => <i className="orb" style={{ '--c': color } as any} aria-hidden="true" />;
export const TopicOrb = ({ topic }: { topic: string }) => <Orb color={topicColor(topic)} />;
export function Avatar({ p, size = 44, link = true, online, ring }: { p: { handle?: string | null; name?: string | null; avatar_id?: string | null; frame?: string | null }; size?: number; link?: boolean; online?: boolean | null; ring?: 'unseen' | 'seen' | null }) {
  const hue = 188 + ([...(p.handle ?? 'x')].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 140);
  const style = { width: size, height: size, fontSize: size * .4, background: `linear-gradient(140deg, hsl(${hue} 80% 40%), hsl(${hue + 45} 75% 32%))` };
  const fr = p.frame && p.frame !== 'none' ? ` fr fr-${p.frame}` : '';
  const face = p.avatar_id ? <img className={`avatar${fr}`} src={`/api/media/${p.avatar_id}`} alt="" style={{ width: size, height: size }} /> : <span className={`avatar${fr}`} style={style}>{(p.name || p.handle || '?').trim().slice(0, 1).toUpperCase()}</span>;
  const dot = online != null;
  const inner = p.frame === 'newyear' || dot
    ? <span className="avw" style={{ width: size, height: size }}>{face}{p.frame === 'newyear' && <b className="nyr" style={{ fontSize: Math.max(7, size * .22) }}>2027</b>}{dot && <i className={`dot${online ? ' on' : ''}`} style={{ width: Math.max(9, size * .26), height: Math.max(9, size * .26) }} aria-hidden="true" />}</span>
    : face;
  const ringed = ring ? <span className={`sring sring-${ring}`}>{inner}</span> : inner;
  return link && p.handle ? <Link href={`/u/${p.handle}`} tabIndex={-1} aria-hidden="true" style={{ textDecoration: 'none', alignSelf: 'start' }}>{ringed}</Link> : ringed;
}
/** Plain text with working links, mentions and hashtags. Never renders HTML. */
export function RichText({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]|(?<![\p{L}\p{N}_])[#@][\p{L}\p{N}_]{2,40})/gu).map((s, i) => i % 2 === 0 ? <Fragment key={i}>{s}</Fragment>
    : s[0] === '#' ? <Link key={i} href={`/tag/${encodeURIComponent(s.slice(1).toLowerCase())}`}>{s}</Link> : s[0] === '@' ? <Link key={i} href={`/u/${s.slice(1).toLowerCase()}`}>{s}</Link>
    : <a key={i} href={s} target="_blank" rel="noopener noreferrer nofollow">{s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}</a>)}</>;
}
export const Bones = () => { const { t } = useApp(); return <div className="bones" role="status"><span className="vh">{t('loading')}</span>{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>; };
export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;
/** Loading, failure and success of a request, in one place. */
export function Load<T>({ q, children }: { q: { data: T | null; error: string | null; load(): void }; children: (d: T) => ReactNode }) {
  const { t } = useApp();
  if (q.data !== null) return <>{children(q.data)}</>;
  if (q.error) return <Empty><p>{errorText(t, q.error)}</p><button className="btn" onClick={q.load}>{t('retry')}</button></Empty>;
  return <Bones />;
}
export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()} aria-label={title}><div className="stack"><h2>{title}</h2>{children}</div></dialog>;
}
export function Menu({ label, icon, children, className = 'icon', side = '' }: { label: string; icon: ReactNode; children: ReactNode; className?: string; side?: 'left' | '' }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { const d = ref.current; if (d?.open && (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as any))) { d.open = false; if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus(); } };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, []);
  return <details ref={ref} className={`menu ${side}`}><summary className={className} aria-label={label} title={label}>{icon}</summary><div onClick={() => { ref.current!.open = false; }}>{children}</div></details>;
}
