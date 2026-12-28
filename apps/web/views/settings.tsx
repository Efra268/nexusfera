'use client';
import { VerificationSection } from '@/components/Seal';
import { InstallSection } from '@/components/Pwa';
import { PushSection } from '@/components/Push';
import { RateButton } from '@/components/RatePrompt';
import { getTone, playTone, setTone, TONES, type Tone } from '@/lib/sound';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Dialog, Empty, Load, Req, ReqNote, TopicOrb } from '@/components/ui';
import { ApiError, api, coverUrl, uploadFile, useApi, useApp, xmasLive } from '@/lib/client';
import { errorText, LOCALES, type Key } from '@/lib/i18n';
import { forgetOffline } from '@/lib/offline';
import { TIMEZONES } from '@/lib/timezones';
import { TOPICS } from '@/lib/topics';

const FRAMES = ['none', 'christmas', 'gold', 'snow', 'evergreen', 'newyear', 'aura', 'royal'] as const;
const PLUS_FRAMES = ['aura', 'royal'];
import { UNIVERSITIES } from '@/lib/academics';
import { countryOptions } from '@/lib/countries';

export const setTheme = (v: string) => { document.cookie = `nx_theme=${v};path=/;max-age=31536000;samesite=lax`; document.documentElement.dataset.theme = v === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : v; };

function SoundSection() {
  const { t } = useApp();
  const [tone, setToneState] = useState<Tone>('soft');
  useEffect(() => setToneState(getTone()), []);
  const pick = (x: Tone) => { setToneState(x); setTone(x); if (x !== 'off') playTone(x); };
  return <section className="pad rule stack"><h2>{t('notif_sound')}</h2>
    <div className="chips" role="radiogroup" aria-label={t('notif_sound')}>
      {TONES.map((x) => <label key={x} className="chip"><input type="radio" name="tone" checked={tone === x} onChange={() => pick(x)} />{t(`sound_${x}` as Key)}</label>)}
    </div>
    <div><button type="button" className="btn slim" onClick={() => playTone(tone)} disabled={tone === 'off'}>{t('test_sound')}</button></div>
  </section>;
}
/** `served` is the country list in the language the page was sent in: Node and the browser sort and name countries differently, and the first paint must match. */
export function Settings({ served }: { served: { locale: string; countries: [string, string][] } }) {
  const { me, t, refresh, toast, fail } = useApp();
  const [f, set] = useState({ name: me.name, bio: me.bio, country: me.country, occupation: me.occupation, university: me.university, locale: me.locale, interests: me.interests, show_presence: me.show_presence, read_receipts: me.read_receipts, private: me.private, followers_public: me.followers_public, following_public: me.following_public, timezone: me.timezone, frame: me.frame });
  const countries = useMemo(() => (me.locale === served.locale ? served.countries : countryOptions(me.locale)), [me.locale, served]);
  // The browser's own time zone is unknown to the server, so it joins the list after the first paint.
  const [d, setZone] = useState('');
  useEffect(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const zones = (() => { const list = [...TIMEZONES]; for (const z of [f.timezone, d]) if (z && !list.some(([v]) => v === z)) list.unshift([z, z]); return list; })();
  const [student, setStudent] = useState(!!me.university);
  const [pw, setPw] = useState({ current: '', next: '' }), [pwBad, setPwBad] = useState(''), [del, setDel] = useState<string | null>(null), [theme, pick] = useState('system'), file = useRef<HTMLInputElement>(null), cover = useRef<HTMLInputElement>(null);
  useEffect(() => { pick(document.cookie.match(/nx_theme=(\w+)/)?.[1] ?? 'system'); }, []);
  const run = async (g: () => Promise<unknown>, note = t('changes_saved')) => { try { await g(); toast(note); } catch (e) { fail(e); } };
  return <><div className="top"><h1>{t('settings')}</h1></div>
    <form className="pad rule stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('PATCH', '/me', f); await refresh(); }); }}>
      <h2>{t('profile')}</h2><ReqNote text={t('required_note')} /><div className="row"><Avatar p={me} size={72} link={false} /><input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) run(async () => { const m = await uploadFile(x); await api('PATCH', '/me', { avatar_id: m.id }); await refresh(); }); }} /><button type="button" className="btn" onClick={() => file.current?.click()}>{t('change_photo')}</button>{me.avatar_id && <button type="button" className="btn" onClick={() => run(async () => { await api('PATCH', '/me', { avatar_id: null }); await refresh(); })}>{t('remove')}</button>}</div>
      <div className="field">{t('cover')}<div className="cover" style={{ height: '6rem', borderRadius: '12px', ...(me.cover_id && !(me.cover_id === 'preset:xmas' && !xmasLive()) ? { backgroundImage: `url(${coverUrl(me.cover_id)})` } : {}) }} /><div className="row wrap"><input ref={cover} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) run(async () => { const m = await uploadFile(x); await api('PATCH', '/me', { cover_id: m.id }); await refresh(); }); }} /><button type="button" className="btn" onClick={() => cover.current?.click()}>{t('change_cover')}</button>{xmasLive() && <button type="button" className="btn" onClick={() => run(async () => { await api('PATCH', '/me', { cover_id: 'preset:xmas' }); await refresh(); })}>🎄 {t('cover_xmas')}</button>}{me.cover_id && <button type="button" className="btn" onClick={() => run(async () => { await api('PATCH', '/me', { cover_id: null }); await refresh(); })}>{t('remove')}</button>}</div><small>{t('cover_hint')}</small></div>
      <label className="field"><Req>{t('name')}</Req><input required maxLength={60} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />{me.verified && me.role !== 'admin' && <small>{t('v_name_change')}</small>}</label>
      <label className="field">{t('bio')}<textarea rows={3} maxLength={300} value={f.bio} onChange={(e) => set({ ...f, bio: e.target.value })} /></label>
      <label className="field">{t('country')}<select value={f.country} onChange={(e) => set({ ...f, country: e.target.value })}><option value="">{t('country_pick')}</option>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
      <label className="field">{t('occupation')}<input maxLength={80} placeholder={t('occupation_ph')} value={f.occupation} onChange={(e) => set({ ...f, occupation: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={student} onChange={(e) => { setStudent(e.target.checked); if (!e.target.checked) set({ ...f, university: '' }); }} /><span>{t('is_student')}</span></label>
      {student && <label className="field">{t('university')}<select value={f.university} onChange={(e) => set({ ...f, university: e.target.value })}><option value="">{t('choose_university')}</option>{UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>}
      <label className="field">{t('language')}<select value={f.locale} onChange={(e) => set({ ...f, locale: e.target.value as any })}>{Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="field">{t('region')}<select value={f.timezone} onChange={(e) => set({ ...f, timezone: e.target.value })}>{zones.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select><small>{t('region_hint')}</small></label>
      <div className="field">{t('profile_frame')}<div className="chips">{FRAMES.filter((x) => (x !== 'christmas' || xmasLive()) && (!PLUS_FRAMES.includes(x) || me.plus)).map((x) => <button type="button" key={x} className="chip" aria-pressed={f.frame === x} onClick={() => set({ ...f, frame: x })}><Avatar p={{ ...me, frame: x }} size={30} link={false} />{t(`fr_${x}` as Key)}</button>)}</div><small>{t('frame_hint')}</small></div>
      <div className="field">{t('interests')}<div className="chips">{TOPICS.slice(1).map((x) => <button type="button" key={x} className="chip" aria-pressed={f.interests.includes(x)} onClick={() => set({ ...f, interests: f.interests.includes(x) ? f.interests.filter((y) => y !== x) : [...f.interests, x] })}><TopicOrb topic={x} />{t(`t_${x}`)}</button>)}</div></div>
      <h2>{t('privacy')}</h2>
      <label className="check"><input type="checkbox" checked={f.private} onChange={(e) => set({ ...f, private: e.target.checked })} /><span>{t('private_account')}<small>{t('private_account_hint')}</small></span></label>
      <label className="check"><input type="checkbox" checked={f.followers_public} onChange={(e) => set({ ...f, followers_public: e.target.checked })} /><span>{t('public_followers')}<small>{t('public_list_hint')}</small></span></label>
      <label className="check"><input type="checkbox" checked={f.following_public} onChange={(e) => set({ ...f, following_public: e.target.checked })} /><span>{t('public_following')}<small>{t('public_list_hint')}</small></span></label>
      <label className="check"><input type="checkbox" checked={f.show_presence} onChange={(e) => set({ ...f, show_presence: e.target.checked })} /><span>{t('show_presence')}<small>{t('mutual')}</small></span></label>
      <label className="check"><input type="checkbox" checked={f.read_receipts} onChange={(e) => set({ ...f, read_receipts: e.target.checked })} /><span>{t('read_receipts')}<small>{t('mutual')}</small></span></label>
      <button className="btn main" style={{ justifySelf: 'start' }}>{t('save_changes')}</button></form>
    <section className="pad rule stack"><h2>{t('appearance')}</h2><div className="chips" role="radiogroup" aria-label={t('appearance')}>{(['light', 'dark', 'system'] as const).map((x) => <label key={x} className="chip"><input type="radio" name="theme" checked={theme === x} onChange={() => { pick(x); setTheme(x); }} />{t(x)}</label>)}</div></section>
    <FollowRequests />
    <BestFriends />
    <VerificationSection />
    <section className="pad rule stack"><h2>{t('plus_title')}</h2>
      {me.plus
        ? <><p><strong style={{ color: 'var(--accent)' }}>⭐ {t('plus_active')}</strong>{me.plus_until && <> · {t('plus_until_label')} {new Date(me.plus_until).toLocaleDateString(me.locale)}</>}</p><button type="button" className="btn" style={{ justifySelf: 'start' }} onClick={async () => { try { const r = await api<{ url: string }>('POST', '/billing/portal'); if (r?.url) location.href = r.url; } catch { toast(t('plus_soon')); } }}>{t('plus_manage')}</button></>
        : <p className="mute">{t('plus_free')}</p>}
      <ul className="small" style={{ margin: 0, paddingInlineStart: '1.1rem', lineHeight: 1.9 }}>
        <li>{t('plus_inc_ai')}</li>
        <li>{t('plus_inc_frames')}</li>
        <li>{t('plus_inc_badge')}</li>
      </ul>
      {!me.plus && <div className="row wrap" style={{ alignItems: 'center', gap: '.7rem' }}>
        <strong>{t('plus_price')}</strong><span className="small mute">{t('plus_price_year')}</span>
        <button type="button" className="btn main" onClick={async () => { try { const r = await api<{ url: string }>('POST', '/billing/checkout'); if (r?.url) location.href = r.url; } catch (e) { toast(errorText(t, e instanceof ApiError ? e.code : 'server')); } }}>{t('plus_join')}</button>
      </div>}
    </section>
    <PushSection />
    <SoundSection />
    <section className="pad rule stack"><h2>{t('rate_app')}</h2><p className="mute">{t('rate_prompt')}</p><RateButton /></section>
    <InstallSection />
    <Standing />
    <form className="pad rule stack" onSubmit={(e) => { e.preventDefault(); setPwBad(''); run(async () => { try { await api('POST', '/me/password', pw); } catch (x) { if (x instanceof ApiError && x.code === 'bad_password') setPwBad(errorText(t, x.code)); throw x; } setPw({ current: '', next: '' }); }); }}><h2>{t('account')}</h2><p className="mute">{me.email}</p>
      <label className="field"><Req>{t('current_password')}</Req><input required type="password" aria-invalid={!!pwBad || undefined} aria-describedby={pwBad ? 'pw-error' : undefined} autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />{pwBad && <small id="pw-error" className="bad">{pwBad}</small>}</label>
      <label className="field"><Req>{t('new_password')}</Req><input required type="password" autoComplete="new-password" minLength={10} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /><small>{t('password_hint')}</small></label>
      <button className="btn" style={{ justifySelf: 'start' }}>{t('change_password')}</button></form>
    <section className="pad rule row wrap"><a className="btn" href="/api/me/export" download>{t('download_data')}</a><button className="btn risk" onClick={() => setDel('')}>{t('delete_account')}</button></section>
    {del !== null && <DeleteAccount onClose={() => setDel(null)} />}</>;
}
export function DeleteAccount({ onClose }: { onClose(): void }) {
  const { t, fail } = useApp();
  const [pw, setPw] = useState(''), [bad, setBad] = useState('');
  return <Dialog title={t('delete_account')} onClose={onClose}><p>{t('delete_account_q')}</p><label className="field"><Req>{t('password')}</Req><input type="password" required aria-invalid={!!bad || undefined} aria-describedby={bad ? 'del-error' : undefined} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />{bad && <small id="del-error" role="alert" className="bad">{bad}</small>}</label><div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn risk" disabled={!pw} onClick={async () => { try { await api('POST', '/me/delete', { password: pw }); await forgetOffline().catch(() => {}); location.href = '/'; } catch (e) { if (e instanceof ApiError && e.code === 'bad_password') setBad(errorText(t, e.code)); else fail(e); } }}>{t('delete_account')}</button></div></Dialog>;
}
/** Pending follow requests, shown only when there are any to approve. */
export function FollowRequests() {
  const { t, fail } = useApp();
  const q = useApi<any[]>('/follow-requests');
  if (!q.data?.length) return null;
  const decide = (id: string, ok: boolean) => async () => { try { await api('POST', `/users/${id}/${ok ? 'accept' : 'reject'}-follow`); q.set((d) => (d ?? []).filter((x) => x.id !== id)); } catch (e) { fail(e); } };
  return <section className="pad rule stack"><h2>{t('follow_reqs')}</h2><ul className="items">{q.data.map((p) => <li key={p.id} className="row" style={{ padding: '.4rem 0' }}><Avatar p={p} size={40} /><span className="grow clip"><strong>{p.name}</strong><br /><span className="small mute">@{p.handle}</span></span><button className="btn slim main" onClick={decide(p.id, true)}>{t('accept')}</button><button className="btn slim" onClick={decide(p.id, false)}>{t('reject')}</button></li>)}</ul></section>;
}
/** Manage the best-friends list by starring people you follow. */
export function BestFriends() {
  const { me, t, fail } = useApp();
  const q = useApi<any[]>(`/users/${me.handle}/following`);
  const toggle = (id: string, on: boolean) => async () => { try { await api('PUT', `/users/${id}/close`, { on }); q.set((d) => (d ?? []).map((x) => (x.id === id ? { ...x, close_friend: on } : x))); } catch (e) { fail(e); } };
  return <section className="pad rule stack"><h2>{t('best_friends')}</h2><p className="mute small">{t('best_friends_hint')}</p>
    <Load q={q}>{(d) => d.length ? <ul className="items">{d.map((p) => <li key={p.id} className="row" style={{ padding: '.4rem 0' }}><Avatar p={p} size={40} /><span className="grow clip"><strong>{p.name}</strong><br /><span className="small mute">@{p.handle}</span></span><button className={`btn slim${p.close_friend ? ' main' : ''}`} aria-pressed={!!p.close_friend} onClick={toggle(p.id, !p.close_friend)}>{p.close_friend ? t('close_friend') : t('add')}</button></li>)}</ul> : <Empty>{t('no_close_friends')}</Empty>}</Load></section>;
}
export function Standing() {
  const { t, locale, fail, toast } = useApp();
  const q = useApi<{ actions: any[]; appeals: any[] }>('/me/standing');
  const [body, setBody] = useState('');
  if (!q.data?.actions.length) return null;
  const open = q.data.appeals.some((a) => a.status === 'open');
  return <section className="pad rule stack"><h2>{t('standing')}</h2><Load q={q}>{(d) => <ul className="stack">{d.actions.map((a, i) => <li key={i} className="note"><strong>{t(`a_${a.action}` as Key)}</strong> <span className="small mute">{new Date(a.created_at).toLocaleDateString(locale)}</span><p>{a.note}</p></li>)}{d.appeals.map((a) => <li key={a.id}><strong>{t('appeal')}: {t(a.status as Key).toLowerCase()}</strong><p className="mute">{a.body}</p></li>)}</ul>}</Load>
    {!open && <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api('POST', '/me/appeals', { body }); setBody(''); toast(t('appeal_sent')); q.load(); } catch (x) { fail(x); } }}><label className="field"><Req>{t('appeal')}</Req><textarea required minLength={10} maxLength={2000} rows={4} placeholder={t('appeal_ph')} value={body} onChange={(e) => setBody(e.target.value)} /></label><button className="btn main" style={{ justifySelf: 'start' }}>{t('appeal')}</button></form>}</section>;
}
