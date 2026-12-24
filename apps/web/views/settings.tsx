'use client';
import { VerificationSection } from '@/components/Seal';
import { InstallSection } from '@/components/Pwa';
import { useEffect, useRef, useState } from 'react';
import { Avatar, Dialog, Load, TopicOrb } from '@/components/ui';
import { api, uploadFile, useApi, useApp } from '@/lib/client';
import { LOCALES, type Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';
import { UNIVERSITIES } from '@/lib/academics';
import { countryOptions } from '@/lib/countries';

export const setTheme = (v: string) => { document.cookie = `nx_theme=${v};path=/;max-age=31536000;samesite=lax`; document.documentElement.dataset.theme = v === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : v; };
export function Settings() {
  const { me, t, refresh, toast, fail } = useApp();
  const [f, set] = useState({ name: me.name, bio: me.bio, country: me.country, occupation: me.occupation, university: me.university, locale: me.locale, interests: me.interests, show_presence: me.show_presence, read_receipts: me.read_receipts });
  const [student, setStudent] = useState(!!me.university);
  const [pw, setPw] = useState({ current: '', next: '' }), [del, setDel] = useState<string | null>(null), [theme, pick] = useState('system'), file = useRef<HTMLInputElement>(null);
  useEffect(() => { pick(document.cookie.match(/nx_theme=(\w+)/)?.[1] ?? 'system'); }, []);
  const run = async (g: () => Promise<unknown>, note = t('changes_saved')) => { try { await g(); toast(note); } catch (e) { fail(e); } };
  return <><div className="top"><h1>{t('settings')}</h1></div>
    <form className="pad rule stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('PATCH', '/me', f); await refresh(); }); }}>
      <h2>{t('profile')}</h2><div className="row"><Avatar p={me} size={72} link={false} /><input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) run(async () => { const m = await uploadFile(x); await api('PATCH', '/me', { avatar_id: m.id }); await refresh(); }); }} /><button type="button" className="btn" onClick={() => file.current?.click()}>{t('change_photo')}</button>{me.avatar_id && <button type="button" className="btn" onClick={() => run(async () => { await api('PATCH', '/me', { avatar_id: null }); await refresh(); })}>{t('remove')}</button>}</div>
      <label className="field">{t('name')}<input required maxLength={60} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />{me.verified && me.role !== 'admin' && <small>{t('v_name_change')}</small>}</label>
      <label className="field">{t('bio')}<textarea rows={3} maxLength={300} value={f.bio} onChange={(e) => set({ ...f, bio: e.target.value })} /></label>
      <label className="field">{t('country')}<select value={f.country} onChange={(e) => set({ ...f, country: e.target.value })}><option value="">{t('country_pick')}</option>{countryOptions(me.locale).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
      <label className="field">{t('occupation')}<input maxLength={80} placeholder={t('occupation_ph')} value={f.occupation} onChange={(e) => set({ ...f, occupation: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={student} onChange={(e) => { setStudent(e.target.checked); if (!e.target.checked) set({ ...f, university: '' }); }} /><span>{t('is_student')}</span></label>
      {student && <label className="field">{t('university')}<select value={f.university} onChange={(e) => set({ ...f, university: e.target.value })}><option value="">{t('choose_university')}</option>{UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>}
      <label className="field">{t('language')}<select value={f.locale} onChange={(e) => set({ ...f, locale: e.target.value as any })}>{Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <div className="field">{t('interests')}<div className="chips">{TOPICS.slice(1).map((x) => <button type="button" key={x} className="chip" aria-pressed={f.interests.includes(x)} onClick={() => set({ ...f, interests: f.interests.includes(x) ? f.interests.filter((y) => y !== x) : [...f.interests, x] })}><TopicOrb topic={x} />{t(`t_${x}`)}</button>)}</div></div>
      <h2>{t('privacy')}</h2>
      <label className="check"><input type="checkbox" checked={f.show_presence} onChange={(e) => set({ ...f, show_presence: e.target.checked })} /><span>{t('show_presence')}<small>{t('mutual')}</small></span></label>
      <label className="check"><input type="checkbox" checked={f.read_receipts} onChange={(e) => set({ ...f, read_receipts: e.target.checked })} /><span>{t('read_receipts')}<small>{t('mutual')}</small></span></label>
      <button className="btn main" style={{ justifySelf: 'start' }}>{t('save_changes')}</button></form>
    <section className="pad rule stack"><h2>{t('appearance')}</h2><div className="chips" role="radiogroup" aria-label={t('appearance')}>{(['light', 'dark', 'system'] as const).map((x) => <label key={x} className="chip"><input type="radio" name="theme" checked={theme === x} onChange={() => { pick(x); setTheme(x); }} />{t(x)}</label>)}</div></section>
    <VerificationSection />
    <InstallSection />
    <Standing />
    <form className="pad rule stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('POST', '/me/password', pw); setPw({ current: '', next: '' }); }); }}><h2>{t('account')}</h2><p className="mute">{me.email}</p>
      <label className="field">{t('current_password')}<input required type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
      <label className="field">{t('new_password')}<input required type="password" autoComplete="new-password" minLength={10} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /><small>{t('password_hint')}</small></label>
      <button className="btn" style={{ justifySelf: 'start' }}>{t('change_password')}</button></form>
    <section className="pad rule row wrap"><a className="btn" href="/api/me/export" download>{t('download_data')}</a><button className="btn risk" onClick={() => setDel('')}>{t('delete_account')}</button></section>
    {del !== null && <DeleteAccount onClose={() => setDel(null)} />}</>;
}
export function DeleteAccount({ onClose }: { onClose(): void }) {
  const { t, fail } = useApp();
  const [pw, setPw] = useState('');
  return <Dialog title={t('delete_account')} onClose={onClose}><p>{t('delete_account_q')}</p><label className="field">{t('password')}<input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label><div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn risk" disabled={!pw} onClick={async () => { try { await api('POST', '/me/delete', { password: pw }); location.href = '/'; } catch (e) { fail(e); } }}>{t('delete_account')}</button></div></Dialog>;
}
export function Standing() {
  const { t, locale, fail, toast } = useApp();
  const q = useApi<{ actions: any[]; appeals: any[] }>('/me/standing');
  const [body, setBody] = useState('');
  if (!q.data?.actions.length) return null;
  const open = q.data.appeals.some((a) => a.status === 'open');
  return <section className="pad rule stack"><h2>{t('standing')}</h2><Load q={q}>{(d) => <ul className="stack">{d.actions.map((a, i) => <li key={i} className="note"><strong>{t(`a_${a.action}` as Key)}</strong> <span className="small mute">{new Date(a.created_at).toLocaleDateString(locale)}</span><p>{a.note}</p></li>)}{d.appeals.map((a) => <li key={a.id}><strong>{t('appeal')}: {t(a.status as Key).toLowerCase()}</strong><p className="mute">{a.body}</p></li>)}</ul>}</Load>
    {!open && <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api('POST', '/me/appeals', { body }); setBody(''); toast(t('appeal_sent')); q.load(); } catch (x) { fail(x); } }}><label className="field">{t('appeal')}<textarea required minLength={10} maxLength={2000} rows={4} placeholder={t('appeal_ph')} value={body} onChange={(e) => setBody(e.target.value)} /></label><button className="btn main" style={{ justifySelf: 'start' }}>{t('appeal')}</button></form>}</section>;
}
