'use client';
import { useState } from 'react';
import { ClaimFields, Seal, sealText, type Draft } from '@/components/Seal';
import { Dialog, Empty, Load, RichText } from '@/components/ui';
import { ago, api, useApi, useApp } from '@/lib/client';
import { countryName } from '@/lib/countries';
import type { Key } from '@/lib/i18n';

function Decide({ title, label, days, onClose, onDone }: { title: string; label: string; days?: boolean; onClose(): void; onDone(note: string, days: number): Promise<void> }) {
  const { t, fail } = useApp();
  const [note, setNote] = useState(''), [n, setN] = useState(7);
  return <Dialog title={title} onClose={onClose}><label className="field">{t('reason_note')}<textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>{days && <label className="field">{t('days')}<input type="number" min={1} max={365} value={n} onChange={(e) => setN(+e.target.value)} /></label>}<div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn risk" disabled={!note.trim() || !(n >= 1 && n <= 365)} onClick={async () => { try { await onDone(note, n); onClose(); } catch (e) { fail(e); } }}>{label}</button></div></Dialog>;
}
export function Moderation() {
  const { t, locale, fail } = useApp();
  const [tab, setTab] = useState<'reports' | 'appeals'>('reports'), [act, setAct] = useState<{ id: string; action: 'hide_content' | 'suspend' | 'ban' } | null>(null);
  const reports = useApi<any[]>(tab === 'reports' ? '/mod/reports' : null), appeals = useApi<any[]>(tab === 'appeals' ? '/mod/appeals' : null);
  const send = async (id: string, b: object) => { await api('POST', `/mod/reports/${id}`, b); reports.load(); };
  return <><div className="top"><h1>{t('moderation')}</h1></div><div className="tabs" role="tablist">{(['reports', 'appeals'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{t(x)}</button>)}</div>
    {tab === 'reports' ? <Load q={reports}>{(d) => d.length ? d.map((r) => <article key={r.id} className="case"><div className="row wrap"><h2 className={r.priority >= 80 ? 'bad' : ''}>{t(`r_${r.reason}` as Key)}</h2><span className="small mute">{ago(r.created_at, locale)}</span></div>
      <p>{r.target_name} <span className="mute">@{r.target_handle}</span> <span className="small mute">{t('prior', { n: r.prior_actions })}</span></p>{r.reporter_handle && <p className="small mute">{t('reported_by', { h: r.reporter_handle })}</p>}{r.details && <p>{r.details}</p>}
      <div><p className="small mute">{t('evidence')}</p><blockquote>{r.evidence || '–'}</blockquote></div>
      <div className="row wrap"><button className="btn slim" onClick={() => send(r.id, { action: 'dismiss' }).catch(fail)}>{t('a_dismiss')}</button>{['post', 'comment'].includes(r.target_kind) && <button className="btn slim" onClick={() => setAct({ id: r.id, action: 'hide_content' })}>{t('hide')}</button>}<button className="btn slim" onClick={() => setAct({ id: r.id, action: 'suspend' })}>{t('suspend')}</button><button className="btn slim risk" onClick={() => setAct({ id: r.id, action: 'ban' })}>{t('ban')}</button></div></article>) : <Empty>{t('queue_empty')}</Empty>}</Load>
      : <Load q={appeals}>{(d) => d.length ? d.map((a) => <article key={a.id} className="case"><p><strong>{a.name}</strong> <span className="mute">@{a.handle}, {ago(a.created_at, locale)}</span></p><blockquote>{a.body}</blockquote><div className="row">{([[true, 'accept_appeal'], [false, 'reject']] as [boolean, Key][]).map(([accept, k]) => <button key={k} className="btn slim" onClick={async () => { try { await api('POST', `/mod/appeals/${a.id}`, { accept }); appeals.load(); } catch (e) { fail(e); } }}>{t(k)}</button>)}</div></article>) : <Empty>{t('queue_empty')}</Empty>}</Load>}
    {act && <Decide title={t(`a_${act.action}` as Key)} label={t(act.action === 'hide_content' ? 'hide' : act.action)} days={act.action === 'suspend'} onClose={() => setAct(null)} onDone={(note, days) => send(act.id, { action: act.action, note, days })} />}</>;
}
export function Admin() {
  const { t } = useApp();
  const [tab, setTab] = useState<'overview' | 'users' | 'verification' | 'ai' | 'feedback'>('overview');
  return <><div className="top"><h1>{t('admin')}</h1></div><div className="tabs" role="tablist">{(['overview', 'users', 'verification', 'ai', 'feedback'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{t(x)}</button>)}</div>{tab === 'overview' ? <Overview /> : tab === 'users' ? <Users /> : tab === 'verification' ? <Verifications /> : tab === 'ai' ? <AiPanel /> : <Feedback />}</>;
}
function Overview() {
  const { t, locale } = useApp();
  const q = useApi('/admin/overview');
  return <Load q={q}>{(d: any) => { const max = Math.max(1, ...d.signups.map((s: any) => s.n)); const ig = d.integrations ?? {}; const ok = (b: boolean) => <span className={b ? 'good' : 'mute'}>{t(b ? 'active' : 'degraded')}</span>; return <div className="pad stack" style={{ gap: '2.5rem' }}>
    <dl className="facts">{([['users', 'users_total'], ['active_day', 'active_day'], ['posts_day', 'posts_day'], ['messages_day', 'messages_day'], ['open_reports', 'open_reports'], ['open_verifications', 'verification'], ['failed_logins', 'failed_logins'], ['app_installs', 'downloads']] as [string, Key][]).map(([k, l]) => <div key={k}><dt>{t(l)}</dt><dd>{d.totals[k].toLocaleString(locale)}</dd></div>)}<div><dt>{t('db')} ({d.database.engine})</dt><dd>{d.database.latency_ms} ms</dd></div><div><dt>{t('ratings')}</dt><dd>{d.rating?.count ? `${d.rating.avg} ★ · ${d.rating.count}` : '—'}</dd></div></dl>
    <section><h2 style={{ marginBottom: '.6rem' }}>{t('integrations')}</h2><ul className="row wrap" style={{ gap: '.5rem 1.6rem', listStyle: 'none', padding: 0 }}>
      <li>Email (SMTP): {ok(ig.email)}</li><li>Web Push: {ok(ig.push)}</li><li>Groq ({t('subtitles')}): {ok(ig.voice_subtitles)}</li><li>Sentry: {ok(ig.errors)}</li><li>Cron: {ok(ig.cron_protected)}</li><li>IA: {ok(ig.ai)}</li>
      <li>Cache: <span className={ig.cache === 'redis' ? 'good' : 'mute'}>{ig.cache === 'redis' ? 'Redis' : t('degraded')}</span></li>
      <li>Media: <span className={ig.media === 'db' || ig.media === 'netlify' ? 'good' : 'mute'}>{ig.media}</span></li>
    </ul></section>
    <section><h2 style={{ marginBottom: '1rem' }}>{t('signups14')}</h2><div className="bars">{d.signups.map((s: any) => <div key={s.day} title={`${s.day}: ${s.n}`}><span>{s.n || ''}</span><i style={{ height: `${(80 * s.n) / max}%` }} /><span>{+s.day.slice(8, 10)}</span></div>)}</div></section>
    <section><h2 style={{ marginBottom: '.6rem' }}>{t('alerts')}</h2>{d.alerts.length ? <div className="scroll"><table className="data"><thead><tr><th>{t('date')}</th><th>{t('event')}</th><th>{t('user')}</th><th>{t('details')}</th></tr></thead><tbody>{d.alerts.map((a: any) => <tr key={a.id}><td>{ago(a.created_at, locale)}</td><td className={a.severity === 'critical' ? 'bad' : ''}>{a.event}</td><td>{a.handle && `@${a.handle}`}</td><td className="mute">{a.detail && Object.entries(a.detail).map(([k, v]) => `${k}: ${v}`).join(', ')}</td></tr>)}</tbody></table></div> : <p className="mute">{t('none')}</p>}</section></div>; }}</Load>;
}
function Ratings() {
  const { t, locale } = useApp();
  const q = useApi<any>('/admin/ratings');
  return <Load q={q}>{(d) => <section className="stack"><h2>{t('ratings')}</h2>
    {d.count ? <>
      <p className="row" style={{ gap: '1rem', alignItems: 'baseline' }}><strong style={{ fontSize: '1.8rem' }}>{d.avg} ★</strong><span className="mute">{t('ratings_count', { n: d.count })}</span></p>
      <ul className="stack" style={{ gap: '.2rem', listStyle: 'none', padding: 0, maxWidth: 360 }}>{[5, 4, 3, 2, 1].map((s) => { const n = d[`s${s}`] ?? 0; return <li key={s} className="row" style={{ gap: '.5rem', alignItems: 'center' }}><span style={{ width: '2.2rem' }}>{s} ★</span><i style={{ display: 'inline-block', height: 8, borderRadius: 4, background: 'var(--accent)', width: `${(100 * n) / d.count}%`, minWidth: n ? 6 : 0 }} /><span className="small mute">{n}</span></li>; })}</ul>
      {d.recent?.some((r: any) => r.comment) && <div className="scroll"><table className="data"><thead><tr><th>{t('date')}</th><th>★</th><th>{t('details')}</th><th>{t('user')}</th></tr></thead><tbody>{d.recent.filter((r: any) => r.comment).map((r: any, i: number) => <tr key={i}><td>{ago(r.updated_at, locale)}</td><td>{r.stars}</td><td style={{ whiteSpace: 'pre-wrap', maxWidth: 420 }}>{r.comment}</td><td>{r.handle ? `@${r.handle}` : '—'}</td></tr>)}</tbody></table></div>}
    </> : <Empty>{t('no_feedback')}</Empty>}
  </section>}</Load>;
}
function Feedback() {
  const { t, locale } = useApp();
  const q = useApi<any[]>('/admin/feedback');
  return <div className="pad stack" style={{ gap: '2.5rem' }}>
    <Ratings />
    <section className="stack"><h2>{t('feedback')}</h2><Load q={q}>{(d) => d.length ? <div className="scroll"><table className="data"><thead><tr><th>{t('date')}</th><th>{t('feedback_label')}</th><th>{t('user')}</th><th>{t('details')}</th></tr></thead><tbody>{d.map((f) => <tr key={f.id}><td>{ago(f.created_at, locale)}</td><td style={{ whiteSpace: 'pre-wrap', maxWidth: 420 }}><strong className={f.kind === 'bug' ? 'bad' : ''}>{t(f.kind === 'bug' ? 'feedback_bug' : 'feedback_idea')}</strong><br />{f.message}</td><td>{f.handle ? `@${f.handle}` : '—'}</td><td className="small mute">{[f.path, f.locale, f.app].filter(Boolean).join(' · ')}</td></tr>)}</tbody></table></div> : <Empty>{t('no_feedback')}</Empty>}</Load></section>
  </div>;
}
function Users() {
  const { t, me, locale, fail } = useApp();
  const [text, setText] = useState(''), [act, setAct] = useState<{ id: string; action: 'suspend' | 'ban' | 'reinstate' } | null>(null);
  const [badge, setBadge] = useState<any>(null), [role, setRole] = useState<{ u: any; role: string } | null>(null), [plusU, setPlusU] = useState<any>(null);
  const q = useApi<any[]>(`/admin/users?q=${encodeURIComponent(text)}`);
  return <div className="pad stack"><input type="search" value={text} placeholder={t('find_person')} aria-label={t('find_person')} onChange={(e) => setText(e.target.value)} /><Load q={q}>{(d) => <div className="scroll"><table className="data"><thead><tr><th>{t('user')}</th><th>{t('email')}</th><th>{t('country')}</th><th>{t('status')}</th><th>{t('role')}</th><th /></tr></thead><tbody>{d.map((u) => <tr key={u.id}><td>{u.name}<Seal v={u.verified} /><br /><span className="mute">@{u.handle}</span><br /><span className="small mute">{t('joined', { d: new Date(u.created_at).toLocaleDateString(locale) })} · {u.last_seen_at ? t('last_seen', { d: ago(u.last_seen_at, locale) }) : t('never_seen')}</span></td><td>{u.email}</td><td>{countryName(u.country, locale) || '—'}</td><td className={u.status === 'active' ? '' : 'bad'}>{t(u.status as Key)}{u.status === 'suspended' && u.suspended_until && <><br /><span className="small">{t('until', { d: new Date(u.suspended_until).toLocaleDateString(locale) })}</span></>}{u.plus_until && new Date(u.plus_until) > new Date() && <><br /><span className="small" style={{ color: 'var(--accent)' }}>{t('plus_title')} · {t('until', { d: new Date(u.plus_until).toLocaleDateString(locale) })}</span></>}</td>
    <td>{u.id === me.id ? u.role : <select aria-label={`${t('role')} @${u.handle}`} style={{ width: 'auto', padding: '.3rem' }} value={u.role} onChange={(e) => { if (e.target.value !== u.role) setRole({ u, role: e.target.value }); }}><option value="user">{t('user')}</option><option value="moderator">{t('moderator')}</option><option value="admin">{t('admin')}</option></select>}</td>
    <td><span className="row" style={{ gap: '.4rem' }}><button className="btn slim" onClick={() => setBadge(u)}>{t('v_badge')}</button><button className="btn slim" onClick={() => setPlusU(u)}>{t('plus_title')}</button>{u.id !== me.id && <>{u.status === 'active' ? <><button className="btn slim" onClick={() => setAct({ id: u.id, action: 'suspend' })}>{t('suspend')}</button><button className="btn slim risk" onClick={() => setAct({ id: u.id, action: 'ban' })}>{t('ban')}</button></> : <button className="btn slim" onClick={() => setAct({ id: u.id, action: 'reinstate' })}>{t('reinstate')}</button>}</>}</span></td></tr>)}</tbody></table></div>}</Load>
    {role && <RoleDialog u={role.u} role={role.role} onClose={() => setRole(null)} onDone={q.load} />}
    {badge && <BadgeDialog u={badge} onClose={() => setBadge(null)} onDone={q.load} />}
    {plusU && <PlusDialog u={plusU} onClose={() => setPlusU(null)} onDone={q.load} />}
    {act && <Decide title={t(`a_${act.action}` as Key)} label={t(act.action)} days={act.action === 'suspend'} onClose={() => setAct(null)} onDone={async (note, days) => { await api('POST', `/admin/users/${act.id}/sanction`, { action: act.action, note, days }); q.load(); }} />}</div>;
}
type Rt = { provider: string; model: string };
const lines = (r: Rt[]) => r.map((x) => `${x.provider}/${x.model}`).join('\n');
const parse = (s: string): Rt[] => s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => ({ provider: l.split('/')[0], model: l.split('/').slice(1).join('/') }));
function AiPanel() {
  const { t, locale, fail, toast, refresh } = useApp();
  const q = useApi('/admin/ai');
  const [f, set] = useState<{ fast: string; deep: string; nexus: number; learn: number; off: string[] } | null>(null);
  return <Load q={q}>{(d: any) => { const v = f ?? { fast: lines(d.routes.fast), deep: lines(d.routes.deep), nexus: d.nexus_limit, learn: d.learn_limit, off: d.disabled_agents }; return <div className="pad stack" style={{ gap: '2.5rem' }}>
    <label className="check note" style={{ borderInlineStart: d.paused ? '3px solid var(--danger)' : undefined }}><input type="checkbox" checked={d.paused} onChange={async (e) => { try { await api('PUT', '/admin/ai', { routes: d.routes, nexus_limit: d.nexus_limit, learn_limit: d.learn_limit, disabled_agents: d.disabled_agents, paused: e.target.checked }); toast(t('changes_saved')); q.load(); refresh(); } catch (x) { fail(x); } }} /><span>{t('ai_pause')}<small>{t('ai_pause_hint')}</small></span></label>
    <section className="stack"><h2>{t('providers')}</h2><ul className="row wrap" style={{ gap: '.5rem 1.6rem' }}>{d.providers.map((p: any) => <li key={p.id}>{p.label}: <span className={p.configured ? 'good' : 'mute'}>{t(p.configured ? 'configured' : 'missing_key')}</span></li>)}</ul></section>
    <section><h2 style={{ marginBottom: '.6rem' }}>{t('usage30')}</h2>{d.usage.length ? <div className="scroll"><table className="data"><thead><tr><th>{t('model')}</th><th>{t('calls')}</th><th>{t('failed')}</th><th>{t('tokens')}</th><th>{t('cost')}</th><th>{t('latency')}</th></tr></thead><tbody>{d.usage.map((u: any) => <tr key={u.provider + u.model}><td>{u.model}<br /><span className="mute">{u.provider}</span></td><td>{u.calls}</td><td>{u.failed}</td><td>{(u.input ?? 0).toLocaleString(locale)} / {(u.output ?? 0).toLocaleString(locale)}</td><td>{u.cost_unknown ? t('cost_unknown') : `$${(u.cost ?? 0).toFixed(4)}`}</td><td>{u.latency ? `${(u.latency / 1000).toFixed(1)} s` : '–'}</td></tr>)}</tbody></table></div> : <p className="mute">{t('none')}</p>}</section>
    {!!d.errors.length && <section><h2>{t('last_errors')}</h2><ul className="small stack" style={{ marginTop: '.6rem', gap: '.5rem' }}>{d.errors.map((e: any, i: number) => <li key={i}><strong>{e.model}</strong> <span className="mute">{ago(e.created_at, locale)}: {e.error}</span></li>)}</ul></section>}
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api('PUT', '/admin/ai', { routes: { fast: parse(v.fast), deep: parse(v.deep) }, nexus_limit: v.nexus, learn_limit: v.learn, disabled_agents: v.off, paused: d.paused }); set(null); toast(t('changes_saved')); q.load(); refresh(); } catch (x) { fail(x); } }}><div><h2>{t('routing')}</h2><p className="mute small">{t('routing_hint')}</p></div>
      <label className="field">{t('tier_fast')}<textarea rows={7} spellCheck={false} value={v.fast} onChange={(e) => set({ ...v, fast: e.target.value })} /></label><label className="field">{t('tier_deep')}<textarea rows={7} spellCheck={false} value={v.deep} onChange={(e) => set({ ...v, deep: e.target.value })} /></label>
      <div className="row wrap" style={{ gap: '1rem' }}><label className="field grow">{t('nexus_limit')}<input type="number" min={1} max={100000} value={v.nexus} onChange={(e) => set({ ...v, nexus: +e.target.value })} /></label><label className="field grow">{t('learn_limit')}<input type="number" min={1} max={100000} value={v.learn} onChange={(e) => set({ ...v, learn: +e.target.value })} /></label></div>
      <div className="field">{t('active_agents')}<div className="chips">{d.agents.map((a: string) => <button type="button" key={a} className="chip" aria-pressed={!v.off.includes(a)} onClick={() => set({ ...v, off: v.off.includes(a) ? v.off.filter((x: string) => x !== a) : [...v.off, a] })}>{t(`ag_${a}` as Key)}</button>)}</div></div>
      <button className="btn main" style={{ justifySelf: 'start' }}>{t('save_changes')}</button></form></div>; }}</Load>;
}
function RoleDialog({ u, role, onClose, onDone }: { u: any; role: string; onClose(): void; onDone(): void }) {
  const { t, fail, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const risky = role === 'admin' || role === 'moderator' || u.role === 'admin';
  return <Dialog title={t('role_change')} onClose={onClose}><div className="stack">
    <p>{t('role_to', { h: u.handle })}</p>
    <p className="note"><strong>{t((role === 'user' ? 'user' : role === 'moderator' ? 'moderator' : 'admin') as Key)}</strong> — {t(`role_can_${role}` as Key)}</p>
    <div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button><button className={`btn ${risky ? 'risk' : 'main'}`} disabled={busy} aria-busy={busy} onClick={async () => { setBusy(true); try { await api('PUT', `/admin/users/${u.id}/role`, { role }); toast(t('changes_saved')); onDone(); onClose(); } catch (x) { fail(x); setBusy(false); } }}>{t('role_change')}</button></div>
  </div></Dialog>;
}
function PlusDialog({ u, onClose, onDone }: { u: any; onClose(): void; onDone(): void }) {
  const { t, locale, fail, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const active = u.plus_until && new Date(u.plus_until) > new Date();
  const grant = (days: number) => async () => { setBusy(true); try { await api('PUT', `/admin/users/${u.id}/plus`, { days }); toast(t('changes_saved')); onDone(); onClose(); } catch (x) { fail(x); setBusy(false); } };
  return <Dialog title={t('plus_title')} onClose={onClose}><div className="stack">
    <p>{t('plus_to', { h: u.handle })}</p>
    <p className="note">{active ? <><strong>{t('plus_active')}</strong> · {t('until', { d: new Date(u.plus_until).toLocaleDateString(locale) })}</> : t('plus_free')}</p>
    <div className="row end" style={{ flexWrap: 'wrap' }}><button className="btn" onClick={onClose}>{t('cancel')}</button>{active && <button className="btn risk" disabled={busy} onClick={grant(0)}>{t('plus_remove')}</button>}<button className="btn" disabled={busy} onClick={grant(30)}>{t('plus_grant_30')}</button><button className="btn main" disabled={busy} onClick={grant(365)}>{t('plus_grant_365')}</button></div>
  </div></Dialog>;
}
function BadgeDialog({ u, onClose, onDone }: { u: any; onClose(): void; onDone(): void }) {
  const { t, fail, toast } = useApp();
  const [d, set] = useState<Draft>({ kind: u.verified?.kind ?? 'creator', topic: u.verified?.topic ?? 'entertainment', title: u.verified?.title ?? '' });
  const save = async (verified: Draft | null) => { try { await api('PUT', `/admin/users/${u.id}/verified`, { verified }); toast(t('changes_saved')); onDone(); onClose(); } catch (e) { fail(e); } };
  return <Dialog title={`${t('v_badge')}: @${u.handle}`} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); save(d); }}><ClaimFields d={d} set={set} /><p className="small mute">{t('v_check')}</p><div className="row end wrap"><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>{u.verified && <button type="button" className="btn risk" onClick={() => save(null)}>{t('v_remove')}</button>}<button className="btn main">{t('v_approve')}</button></div></form></Dialog>;
}
function Verifications() {
  const { t, locale, fail } = useApp();
  const q = useApi<any[]>('/admin/verifications');
  const [titles, setTitles] = useState<Record<string, string>>({}), [no, setNo] = useState<string | null>(null);
  const decide = async (id: string, body: object) => { await api('POST', `/admin/verifications/${id}`, body); q.load(); };
  return <><p className="pad small mute" style={{ paddingBottom: 0 }}>{t('v_check')}</p><Load q={q}>{(d) => d.length ? d.map((r) => <article key={r.id} className="case"><h2>{sealText(t, r)}<Seal v={r} /></h2><p><a href={`/u/${r.handle}`} target="_blank"><strong>{r.name}</strong></a> <span className="mute">@{r.handle}{r.country && `, ${countryName(r.country, locale)}`}. {t('joined', { d: new Date(r.joined).toLocaleDateString(locale) })}</span></p>
    <label className="field">{t('v_title')}<input maxLength={80} value={titles[r.id] ?? r.title} onChange={(e) => setTitles({ ...titles, [r.id]: e.target.value })} /></label><blockquote><RichText text={r.proof} /></blockquote>
    <div className="row"><button className="btn slim main" onClick={() => decide(r.id, { approve: true, title: titles[r.id] ?? r.title }).catch(fail)}>{t('v_approve')}</button><button className="btn slim" onClick={() => setNo(r.id)}>{t('reject')}</button></div></article>) : <Empty>{t('queue_empty')}</Empty>}</Load>
    {no && <Decide title={t('reject')} label={t('reject')} onClose={() => setNo(null)} onDone={(note) => decide(no, { approve: false, note })} />}</>;
}
