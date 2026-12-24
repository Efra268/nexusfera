'use client';
import Link from 'next/link';
import { useState } from 'react';
import { countryOptions } from '@/lib/countries';
import { Mark, TopicOrb } from '@/components/ui';
import { ApiError, api } from '@/lib/client';
import { errorText, LOCALES, translator, type Locale } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';

export function Landing({ locale: first }: { locale: Locale }) {
  const [locale, setLocale] = useState(first), [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [f, set] = useState({ name: '', handle: '', email: '', password: '', birthdate: '', country: '', interests: [] as string[], terms: false });
  const [error, setError] = useState<ApiError | null>(null), [busy, setBusy] = useState(false);
  const t = translator(locale), up = mode === 'signup';
  const bad = (k: string) => (error?.fields.includes(k) || error?.code === `${k}_taken` || (k === 'birthdate' && ['too_young', 'bad_birthdate'].includes(error?.code ?? ''))) || undefined;
  const text = (k: 'name' | 'handle' | 'email' | 'password' | 'birthdate') => ({ required: true, value: f[k], 'aria-invalid': bad(k), onChange: (e: any) => set({ ...f, [k]: k === 'handle' ? e.target.value.toLowerCase().replace(/\s/g, '_') : e.target.value }) });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await (up ? api('POST', '/auth/signup', { ...f, locale }) : api('POST', '/auth/login', { email: f.email, password: f.password })); location.href = '/home'; }
    catch (x) { setError(x instanceof ApiError ? x : new ApiError('server')); setBusy(false); }
  };
  const lines = t('tagline').split(/(?<=\.) /);
  return <div className="land">    <header><span className="brand"><Mark size={48} /><span>NEXUSFERA</span></span><select aria-label={t('language')} value={locale} onChange={(e) => { const l = e.target.value as Locale; setLocale(l); document.cookie = `nx_lang=${l};path=/;max-age=31536000;samesite=lax`; document.documentElement.lang = l; }}>{Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></header>
    <main><div><img className="emblem" src="/brand/emblem.webp" width={670} height={500} alt="" fetchPriority="high" /><h1>{lines.map((l) => <span key={l}>{l} </span>)}</h1><p className="pitch">{t('pitch')}</p></div>
      <form onSubmit={submit} aria-label={t(up ? 'create_account' : 'sign_in')}><h2>{t(up ? 'create_account' : 'sign_in')}</h2>
        {up && <><label className="field">{t('name')}<input {...text('name')} maxLength={60} autoComplete="name" /></label><label className="field">{t('handle')}<input {...text('handle')} pattern="[a-z0-9_]{3,24}" maxLength={24} autoComplete="username" autoCapitalize="none" /><small>{t('handle_hint')}</small></label></>}
        <label className="field">{t('email')}<input {...text('email')} type="email" autoComplete="email" /></label>
        <label className="field">{t('password')}<input {...text('password')} type="password" minLength={up ? 10 : undefined} autoComplete={up ? 'new-password' : 'current-password'} />{up && <small>{t('password_hint')}</small>}</label>
        {up && <><label className="field">{t('birthdate')}<input {...text('birthdate')} type="date" min="1905-01-01" max={new Date().toISOString().slice(0, 10)} /><small>{t('birthdate_hint')}</small></label>
          <label className="field">{t('country')}<select required aria-invalid={bad('country')} value={f.country} onChange={(e) => set({ ...f, country: e.target.value })}><option value="" disabled>{t('country_pick')}</option>{countryOptions(locale).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
          <details><summary>{t('interests')}</summary><div className="chips" style={{ marginTop: '.7rem' }}>{TOPICS.slice(1).map((x) => <button type="button" key={x} className="chip" aria-pressed={f.interests.includes(x)} onClick={() => set({ ...f, interests: f.interests.includes(x) ? f.interests.filter((y) => y !== x) : [...f.interests, x] })}><TopicOrb topic={x} />{t(`t_${x}`)}</button>)}</div></details>
          <label className="check"><input type="checkbox" required checked={f.terms} onChange={(e) => set({ ...f, terms: e.target.checked })} /><span>{t('accept')} <Link href="/terms" target="_blank">{t('terms')}</Link>{t('and_sep')}<Link href="/privacidad" target="_blank">{t('privacy_policy')}</Link></span></label></>}
        {error && <p className="bad" role="alert">{errorText(t, error.code)}</p>}
        <button className="btn main" disabled={busy} aria-busy={busy}>{t(up ? 'create_account' : 'sign_in')}</button>
        <p className="small mute">{t(up ? 'have_account' : 'no_account')} <button type="button" className="btn slim" onClick={() => { setMode(up ? 'login' : 'signup'); setError(null); }}>{t(up ? 'sign_in' : 'create_account')}</button></p>
      </form></main></div>;
}
