'use client';
import Link from 'next/link';
import { Fragment, useEffect, useId, useRef, type ReactNode } from 'react';
import { useApp, xmasLive } from '@/lib/client';
import { errorText } from '@/lib/i18n';
import { topicColor } from '@/lib/topics';

export const Mark = ({ size = 30 }: { size?: number }) => <img src={size < 30 ? '/brand/orb.webp' : '/brand/mark.webp'} width={size} height={size} alt="" />;
export const Orb = ({ color }: { color: string }) => <i className="orb" style={{ '--c': color } as any} aria-hidden="true" />;
export const TopicOrb = ({ topic }: { topic: string }) => <Orb color={topicColor(topic)} />;
const XMAS_LIGHTS = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2 - Math.PI / 2;
  return { x: 50 + 40 * Math.cos(a), y: 50 + 40 * Math.sin(a), warm: i % 2 === 0 };
});
/** A decorative golden Christmas frame (glowing lights + a bow), drawn over a round avatar; scales with the avatar. */
function XmasFrame() {
  return <svg className="fr-xmas-deco" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <linearGradient id="xgRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe9a0" /><stop offset=".45" stopColor="#e6c04b" /><stop offset=".78" stopColor="#c7971f" /><stop offset="1" stopColor="#8a6a12" /></linearGradient>
      <filter id="xgGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.15" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
    <circle cx="50" cy="50" r="42.3" fill="none" stroke="#6f520d" strokeWidth="0.9" opacity=".7" />
    <circle cx="50" cy="50" r="40" fill="none" stroke="url(#xgRing)" strokeWidth="4.2" />
    <circle cx="50" cy="50" r="37.7" fill="none" stroke="#fff6cf" strokeWidth="0.7" opacity=".55" />
    <g className="lights" filter="url(#xgGlow)">{XMAS_LIGHTS.map((l, i) => <circle key={i} cx={l.x} cy={l.y} r={l.warm ? 1.7 : 1.3} fill={l.warm ? '#fff7d6' : '#ffd24a'} />)}</g>
    <g filter="url(#xgGlow)">
      <path d="M50 89 L40 85 L40 94 Z" fill="#cf2e2e" />
      <path d="M50 89 L60 85 L60 94 Z" fill="#cf2e2e" />
      <circle cx="50" cy="89.4" r="2.5" fill="#f0c04a" />
      <ellipse cx="45" cy="83.6" rx="3" ry="1.6" fill="#1e8449" transform="rotate(-25 45 83.6)" />
      <ellipse cx="55" cy="83.6" rx="3" ry="1.6" fill="#1e8449" transform="rotate(25 55 83.6)" />
      <circle cx="50" cy="82.8" r="1.3" fill="#e74c3c" />
    </g>
  </svg>;
}
export function Avatar({ p, size = 44, link = true, online, ring }: { p: { handle?: string | null; name?: string | null; avatar_id?: string | null; frame?: string | null }; size?: number; link?: boolean; online?: boolean | null; ring?: 'unseen' | 'seen' | null }) {
  const hue = 188 + ([...(p.handle ?? 'x')].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 140);
  const style = { width: size, height: size, fontSize: size * .4, background: `linear-gradient(140deg, hsl(${hue} 80% 40%), hsl(${hue + 45} 75% 32%))` };
  const frame = p.frame === 'christmas' && !xmasLive() ? null : p.frame; // the Christmas gift stays hidden until its day
  const xmas = frame === 'christmas';
  const fr = frame && frame !== 'none' && !xmas ? ` fr fr-${frame}` : '';
  const face = p.avatar_id ? <img className={`avatar${fr}`} src={`/api/media/${p.avatar_id}`} alt="" style={{ width: size, height: size }} /> : <span className={`avatar${fr}`} style={style}>{(p.name || p.handle || '?').trim().slice(0, 1).toUpperCase()}</span>;
  const dot = online != null;
  const inner = xmas || frame === 'newyear' || dot
    ? <span className="avw" style={{ width: size, height: size }}>{face}{xmas && <XmasFrame />}{frame === 'newyear' && <b className="nyr" style={{ fontSize: Math.max(7, size * .22) }}>2027</b>}{dot && <i className={`dot${online ? ' on' : ''}`} style={{ width: Math.max(9, size * .26), height: Math.max(9, size * .26) }} aria-hidden="true" />}</span>
    : face;
  const ringed = ring ? <span className={`sring sring-${ring}`}>{inner}</span> : inner;
  return link && p.handle ? <Link href={`/u/${p.handle}`} tabIndex={-1} aria-hidden="true" style={{ textDecoration: 'none', alignSelf: 'start' }}>{ringed}</Link> : ringed;
}
/** The Nexusfera Plus mark, shown beside a member's name so everyone sees they are Plus. */
export function PlusBadge({ size = 15 }: { size?: number }) {
  const { t } = useApp();
  const id = useId();
  return <svg className="plus-badge" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={t('plus_badge')} style={{ verticalAlign: '-2px', marginInlineStart: '.25rem' }}>
    <title>{t('plus_badge')}</title>
    <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffe9a8" /><stop offset=".5" stopColor="#f0b429" /><stop offset="1" stopColor="#b26a00" /></linearGradient></defs>
    <path fill={`url(#${id})`} stroke="#8a5a00" strokeWidth=".5" d="M12 2.2l2.9 5.88 6.5.95-4.7 4.58 1.1 6.47L12 17.6l-5.8 3.05 1.1-6.47-4.7-4.58 6.5-.95z" />
  </svg>;
}
/** Plain text with working links, mentions and hashtags. Never renders HTML. */
export function RichText({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]|(?<![\p{L}\p{N}_])[#@][\p{L}\p{N}_]{2,40})/gu).map((s, i) => i % 2 === 0 ? <Fragment key={i}>{s}</Fragment>
    : s[0] === '#' ? <Link key={i} href={`/tag/${encodeURIComponent(s.slice(1).toLowerCase())}`}>{s}</Link> : s[0] === '@' ? <Link key={i} href={`/u/${s.slice(1).toLowerCase()}`}>{s}</Link>
    : <a key={i} href={s} target="_blank" rel="noopener noreferrer nofollow">{s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}</a>)}</>;
}
export const Bones = () => { const { t } = useApp(); return <div className="bones" role="status"><span className="vh">{t('loading')}</span>{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>; };
/** The label of a required field. The star is visual: the input itself carries `required`. */
export const Req = ({ children }: { children: ReactNode }) => <span>{children} <span className="req" aria-hidden="true">*</span></span>;
export const ReqNote = ({ text }: { text: string }) => <p className="small mute"><span className="req">*</span> {text}</p>;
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
