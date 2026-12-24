'use client';
import { useEffect, useState } from 'react';
import { api, useApp } from '@/lib/client';
import { Dialog } from './ui';

const KEY = 'nx-xmas-2026';
/** Today's date (YYYY-MM-DD) as it reads in the given time zone, so midnight lands where the person is. */
const localDay = (tz?: string) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch { return new Intl.DateTimeFormat('en-CA').format(new Date()); }
};
/** A one-time Christmas greeting from NEXUSFERA, shown from local midnight on 25 December and only once. */
export function SeasonGreeting() {
  const { t, me, refresh, fail } = useApp();
  const [show, setShow] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const gift = async () => { try { await api('PATCH', '/me', { frame: 'christmas', cover_id: 'preset:xmas' }); await refresh(); setClaimed(true); } catch (e) { fail(e); } };
  useEffect(() => {
    try { if (localStorage.getItem(KEY)) return; } catch { return; }
    const check = () => { if (localDay(me.timezone) === '2026-12-25') setShow(true); };
    check();
    const i = setInterval(check, 60_000); // in case the app is open as midnight passes
    return () => clearInterval(i);
  }, [me.timezone]);
  if (!show) return null;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } setShow(false); };
  return <Dialog title="✨ NEXUSFERA" onClose={close}>
    <div className="stack" style={{ textAlign: 'center', alignItems: 'center', gap: '1rem' }}>
      <img src="/nativity.webp" alt="" style={{ width: 300, maxWidth: '100%', borderRadius: 12 }} />
      <p style={{ fontSize: '1.05rem', lineHeight: 1.55, margin: 0 }}>{t('xmas_body')}</p>
      <p className="mute small" style={{ margin: 0 }}>{t('xmas_from')}</p>
      <div className="stack" style={{ width: '100%', gap: '.5rem', borderTop: '1px solid var(--line)', paddingTop: '1rem' }}>
        <p className="small" style={{ margin: 0 }}>🎁 {t('xmas_gift_note')}</p>
        {claimed
          ? <p className="small" style={{ margin: 0, color: '#2ecc71', fontWeight: 600 }}>✓ {t('xmas_claimed')}</p>
          : <button className="btn main" onClick={gift}>{t('xmas_gift')}</button>}
      </div>
      <button className="btn" onClick={close}>{t('close')}</button>
    </div>
  </Dialog>;
}
