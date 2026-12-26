'use client';
import { useEffect, useMemo, useState } from 'react';
import { CHANGELOG, latestUpdate, localAt, publishedAt, type Update } from '@/lib/changelog';
import { Dialog } from '@/components/ui';
import { api, useApp } from '@/lib/client';

/** Today's date (YYYY-MM-DD) in the reader's own time zone, so a dated surprise appears at their local midnight. */
const localDay = (tz?: string) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch { return new Intl.DateTimeFormat('en-CA').format(new Date()); }
};

export default function Novedades() {
  const { t, locale, me, refresh, fail } = useApp();
  const i = locale === 'es' ? 0 : locale === 'en' ? 1 : 2;
  const [gift, setGift] = useState<Update | null>(null);
  const [claimed, setClaimed] = useState(false);
  // Mark the newest update as seen on this device, so the menu dot clears.
  useEffect(() => { try { localStorage.setItem('nx-seen-news', latestUpdate); window.dispatchEvent(new Event('nx-news-seen')); } catch { /* private mode */ } }, []);
  // El Salvador is the profile default, so for anyone who never picked a region the device's own zone wins (known only after the first paint).
  const [device, setDevice] = useState('');
  useEffect(() => setDevice(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const tz = me.timezone === 'America/El_Salvador' ? device || me.timezone : me.timezone;
  const today = localDay(tz);
  // The gift can be opened from the 25th through 7 January (Orthodox Christmas); the update itself stays listed afterwards.
  const inWindow = today >= '2026-12-25' && today <= '2027-01-07';
  // Newest first; entries published together keep their order in the file.
  const list = useMemo(() => CHANGELOG.filter((u) => !u.after || u.after <= today).sort((a, b) => localAt(b.at, tz).localeCompare(localAt(a.at, tz))), [today, tz]);
  const already = (u: Update) => !!u.gift && (me.seasons ?? []).includes(u.gift);
  const claim = async () => { if (!gift?.gift) return; try { await api('POST', '/season/claim', { season: gift.gift }); await refresh(); setClaimed(true); } catch (e) { fail(e); } };
  return <>
    <div className="top"><h1>{t('whats_new')}</h1></div>
    <div className="rule" />
    {list.map((u) => {
      const inner = <article className="story">
        <p className="small mute"><time dateTime={u.at}>{publishedAt(u.at, locale, tz)}</time></p>
        <h2>{u.title[i]}</h2>
        <ul className="stack" style={{ gap: '.5rem', marginTop: '.6rem' }}>{u.items.map((it, n) => <li key={n} className="row" style={{ alignItems: 'flex-start', gap: '.6rem' }}><span className="orb" style={{ '--c': 'var(--accent)' } as any} aria-hidden /><span className="grow">{it[i]}</span></li>)}</ul>
        {u.gift && (already(u)
          ? <p style={{ marginTop: '.7rem' }}><span className="btn main">✓ {t('xmas_claimed')}</span></p>
          : inWindow ? <p style={{ marginTop: '.7rem' }}><span className="btn main">🎁 {t('xmas_gift')}</span></p> : null)}
      </article>;
      return u.gift
        ? <button key={u.title[0]} className="newsgift" onClick={() => { setClaimed(already(u)); setGift(u); }}>{inner}</button>
        : <div key={u.title[0]}>{inner}</div>;
    })}
    {gift && <Dialog title={gift.title[i]} onClose={() => setGift(null)}>
      <div className="stack" style={{ textAlign: 'center', alignItems: 'center', gap: '1rem' }}>
        <img src="/nativity.webp" alt="" style={{ width: 260, maxWidth: '100%', borderRadius: 12 }} />
        <p style={{ margin: 0 }}>{gift.items[0][i]}</p>
        {claimed
          ? <p className="small" style={{ color: '#2ecc71', fontWeight: 600, margin: 0 }}>✓ {t('xmas_claimed')}</p>
          : inWindow ? <button className="btn main" onClick={claim}>🎁 {t('xmas_gift')}</button> : null}
        <button className="btn" onClick={() => setGift(null)}>{t('close')}</button>
      </div>
    </Dialog>}
  </>;
}
