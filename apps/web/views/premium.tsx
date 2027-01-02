'use client';
import { useEffect, useState } from 'react';
import { Crown, Check } from 'lucide-react';
import { ApiError, api, useApp } from '@/lib/client';
import { errorText, type Key } from '@/lib/i18n';

type Status = { plus: boolean; plus_until: string | null; canBuy: boolean; manual: boolean; priceText: string };
const PERKS: Key[] = ['plus_perk1', 'plus_perk2', 'plus_perk3'];

/** Nexusfera Plus — buy or manage the paid subscription (Wompi, or Stripe Checkout + billing portal). */
export function Premium() {
  const { t, me, toast } = useApp();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<Status>('GET', '/billing/status').then(setStatus).catch(() => {}); }, []);

  const go = async (path: '/billing/checkout' | '/billing/portal') => {
    setBusy(true);
    try { const r = await api<{ url: string }>('POST', path); if (r?.url) location.href = r.url; }
    catch (e) { toast(errorText(t, e instanceof ApiError ? e.code : 'server')); setBusy(false); }
  };

  const plus = status?.plus ?? me.plus;
  const until = status?.plus_until ? new Date(status.plus_until).toLocaleDateString(me.locale) : null;

  return <div className="pad" style={{ maxWidth: 560 }}>
    <h1 style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}><Crown size={24} aria-hidden /> {t('plus_title')}</h1>
    <p className="mute">{t('plus_tagline')}</p>
    <ul style={{ listStyle: 'none', padding: 0, margin: '1rem 0', display: 'grid', gap: '.6rem' }}>
      {PERKS.map((k) => <li key={k} style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem' }}><Check size={18} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} /> <span>{t(k)}</span></li>)}
    </ul>
    {plus ? <>
      <p className="small">{t('plus_active')}{until ? ` (${until})` : ''}</p>
      {status?.manual
        ? <div className="row wrap" style={{ alignItems: 'center', gap: '.7rem' }}><strong>{status.priceText}</strong><span className="small mute">{t('plus_days_note')}</span>
          <button className="btn" disabled={busy} onClick={() => go('/billing/checkout')}>{t('plus_renew')}</button></div>
        : <button className="btn" disabled={busy} onClick={() => go('/billing/portal')}>{t('plus_manage')}</button>}
    </> : status && !status.canBuy ? <p className="mute small">{t('plus_soon')}</p>
      : <div className="row wrap" style={{ alignItems: 'center', gap: '.7rem' }}>
        <strong>{status?.priceText || t('plus_price')}</strong><span className="small mute">{t(status?.manual ? 'plus_days_note' : 'plus_price_year')}</span>
        <button className="btn primary" disabled={busy} onClick={() => go('/billing/checkout')}>{t('plus_buy')}</button>
      </div>}
  </div>;
}
