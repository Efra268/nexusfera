'use client';
import { useId, useState } from 'react';
import type { Kind, Verified } from '@nexusfera/modules/verification/verification';
import { api, useApi, useApp } from '@/lib/client';
import type { Key, Tr } from '@/lib/i18n';
import { TOPICS, topicColor } from '@/lib/topics';
import { Req } from './ui';

type Shown = Pick<Verified, 'kind' | 'topic' | 'title'>;
export type Draft = { kind: Kind; topic: string; title: string };
// The colour helps, but the words always say what was checked. A candidacy is an outline: it is not an office.
const COLORS: Record<Kind, string> = { founder: '', expert: '', creator: '#e0218f', media: '#1677ff', official: '#0b8f62', candidate: '#0b8f62' };
export const sealText = (t: Tr, v: Shown) => t(`v_${v.kind}`, { t: v.topic ? t(`t_${v.topic}` as Key) : '' });
const EDGE = Array.from({ length: 20 }, (_, i) => { const a = (i * Math.PI) / 10, r = i % 2 ? 10 : 11.8; return `${(12 + r * Math.sin(a)).toFixed(2)},${(12 - r * Math.cos(a)).toFixed(2)}`; }).join(' ');

export function Seal({ v }: { v?: Shown | null }) {
  const { t } = useApp(), id = useId();
  if (!v) return null;
  const label = `${t('verified_word')}: ${sealText(t, v)}${v.title ? `, ${v.title}` : ''}`, gold = v.kind === 'founder', outline = v.kind === 'candidate';
  const color = gold ? `url(#${id})` : v.kind === 'expert' ? topicColor(v.topic ?? '') : COLORS[v.kind];
  return <svg className="seal" viewBox="0 0 24 24" role="img" aria-label={label}><title>{label}</title>
    {gold && <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffe48a" /><stop offset=".45" stopColor="#e9ab1c" /><stop offset="1" stopColor="#a86a00" /></linearGradient></defs>}
    <polygon points={EDGE} fill={outline ? 'none' : color} stroke={color} strokeWidth={outline ? 2 : 1.2} strokeLinejoin="round" />
    <path d="M7.3 12.4l3.1 3.1 6.3-6.7" fill="none" stroke={outline ? color : v.kind === 'expert' ? 'var(--bg)' : gold ? '#3b2500' : '#fff'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
/** On the profile the badge explains itself. */
export function SealNote({ v }: { v: Verified }) {
  const { t } = useApp();
  return <div className="note"><p><strong>{sealText(t, v)}</strong>{v.title && `. ${v.title}`}</p><p className="small mute">{t('v_meaning')}</p></div>;
}
export function ClaimFields({ d, set }: { d: Draft; set(d: Draft): void }) {
  const { t } = useApp();
  const kinds: [Kind, Key][] = [['founder', 'v_founder'], ['expert', 'k_expert'], ['creator', 'k_creator'], ['media', 'v_media'], ['official', 'v_official'], ['candidate', 'v_candidate']];
  return <><label className="field">{t('v_kind')}<select value={d.kind} onChange={(e) => set({ ...d, kind: e.target.value as Kind })}>{kinds.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></label>
    {(d.kind === 'expert' || d.kind === 'creator') && <label className="field">{t('topic')}<select value={d.topic} onChange={(e) => set({ ...d, topic: e.target.value })}>{TOPICS.map((x) => <option key={x} value={x}>{t(`t_${x}`)}</option>)}</select></label>}
    <label className="field"><Req>{t('v_title')}</Req><input required minLength={2} maxLength={80} value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} /><small>{t('v_title_hint')}</small></label>
    <p>{t('v_badge')}: <strong>{sealText(t, d)}</strong><Seal v={d} /></p></>;
}
export function VerificationSection() {
  const { me, t, toast, fail } = useApp();
  const q = useApi<{ verified: Verified | null; request: any }>('/me/verification');
  const [d, set] = useState<Draft>({ kind: 'creator', topic: me.interests[0] ?? 'entertainment', title: '' }), [proof, setProof] = useState(''), [open, setOpen] = useState(false);
  if (!q.data) return null;
  const { verified: v, request: r } = q.data;
  return <section className="pad rule stack"><h2>{t('verification')}</h2>
    {v ? <p>{sealText(t, v)}{v.title && `. ${v.title}`}<Seal v={v} /></p> : <p className="mute">{t(me.age < 18 ? 'e_verification_adults' : 'v_ask')}</p>}
    {r?.status === 'open' && <p className="note">{t('v_waiting')} <strong>{sealText(t, r)}</strong></p>}{r?.status === 'rejected' && !v && <p className="note">{t('v_rejected', { n: r.note })}</p>}
    {!v && r?.status !== 'open' && me.age >= 18 && (open ? <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api('POST', '/me/verification', { ...d, proof }); toast(t('v_sent')); setOpen(false); q.load(); } catch (x) { fail(x); } }}><ClaimFields d={d} set={set} />
      <label className="field"><Req>{t('v_proof')}</Req><textarea required minLength={20} maxLength={2000} rows={4} value={proof} onChange={(e) => setProof(e.target.value)} /><small>{t('v_proof_hint')}</small></label><button className="btn main" style={{ justifySelf: 'start' }}>{t('v_send')}</button></form> : <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setOpen(true)}>{t('v_send')}</button>)}</section>;
}
