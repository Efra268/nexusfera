'use client';
import { useEffect } from 'react';
import { CHANGELOG, latestUpdate } from '@/lib/changelog';
import { useApp } from '@/lib/client';

export default function Novedades() {
  const { t, locale } = useApp();
  const i = locale === 'es' ? 0 : locale === 'en' ? 1 : 2;
  // Mark the newest update as seen on this device, so the menu dot clears.
  useEffect(() => { try { localStorage.setItem('nx-seen-news', latestUpdate); window.dispatchEvent(new Event('nx-news-seen')); } catch { /* private mode */ } }, []);
  return <>
    <div className="top"><h1>{t('whats_new')}</h1></div>
    <div className="rule" />
    {CHANGELOG.map((u) => <article key={u.date} className="story">
      <p className="small mute">{new Date(u.date).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h2>{u.title[i]}</h2>
      <ul className="stack" style={{ gap: '.5rem', marginTop: '.6rem' }}>{u.items.map((it, n) => <li key={n} className="row" style={{ alignItems: 'flex-start', gap: '.6rem' }}><span className="orb" style={{ '--c': 'var(--accent)' } as any} aria-hidden /><span className="grow">{it[i]}</span></li>)}</ul>
    </article>)}
  </>;
}
