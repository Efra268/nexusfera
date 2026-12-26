'use client';
import { CalendarClock, ImagePlus, ListChecks, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Post } from '@nexusfera/modules/social-network/posts';
import { api, uploadFile, useApp } from '@/lib/client';
import { RecordButton } from '@/components/Voice';
import type { Key } from '@/lib/i18n';
import { TOPICS } from '@/lib/topics';
import { Avatar, Menu } from './ui';

const AI: [string, Key][] = [['improve', 'improve'], ['shorten', 'shorten'], ['hashtags', 'hashtags'], ['es', 'to_es'], ['en', 'to_en'], ['fr', 'to_fr']];
export function Composer({ onPost, communitySlug, quote, question, topic: here = '' }: { topic?: string; question?: boolean; onPost(p: Post): void; communitySlug?: string; quote?: Post }) {
  const { me, t, ai, toast, fail } = useApp();
  const [text, setText] = useState(''), [before, setBefore] = useState<string | null>(null);
  const [media, setMedia] = useState<{ id: string; kind: string }[]>([]);
  const [poll, setPoll] = useState<string[] | null>(null);
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState<'public' | 'close'>('public');
  const [when, setWhen] = useState(''), [showWhen, setShowWhen] = useState(false);
  const personal = !communitySlug && !quote;
  useEffect(() => setTopic(here), [here]);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const options = poll?.map((o) => o.trim()).filter(Boolean) ?? [];
  const ready = !busy && (text.trim() || (!question && (media.length || quote))) && (!poll || (options.length >= 2 && text.trim()));
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const scheduledAt = personal && when ? new Date(when).toISOString() : undefined;
  const publish = () => run(async () => {
    const p = await api<Post>('POST', '/posts', { body: text, media: media.map((m) => m.id), poll: options, topic: topic || undefined, communitySlug, repostOf: quote?.id, audience: personal ? audience : undefined, scheduledAt, kind: question ? 'question' : undefined });
    setText(''); setMedia([]); setPoll(null); setTopic(here); setBefore(null); setAudience('public'); setWhen(''); setShowWhen(false); toast(scheduledAt ? t('scheduled_ok') : t('published')); onPost(p);
  });
  const localMin = () => { const d = new Date(Date.now() + 60_000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const ph = t(question ? 'question_ph' : 'compose_ph');
  return <div className="composer" style={quote ? { padding: 0, border: 0 } : undefined}>
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <Avatar p={me} link={false} />
      <textarea className="grow" rows={2} maxLength={5000} value={text} placeholder={ph} aria-label={ph} onChange={(e) => { setText(e.target.value); setBefore(null); }} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ready) publish(); }} />
    </div>
    {before !== null && <p className="small mute">{t('ai_write')} <button className="btn slim" onClick={() => { setText(before); setBefore(null); }}>{t('undo')}</button></p>}
    {media.length > 0 && <div className="row wrap">{media.map((m) => <div key={m.id} style={{ position: 'relative' }}>{m.kind === 'image' ? <img src={`/api/media/${m.id}`} alt="" style={{ height: 96, borderRadius: 10 }} /> : m.kind === 'audio' ? <audio controls src={`/api/media/${m.id}`} style={{ height: 40 }} /> : <video src={`/api/media/${m.id}`} style={{ height: 96, borderRadius: 10 }} />}<button className="icon" style={{ position: 'absolute', top: 2, right: 2, background: 'var(--bg)', width: 30, height: 30 }} aria-label={t('remove')} onClick={() => setMedia((x) => x.filter((y) => y.id !== m.id))}><X size={16} /></button></div>)}</div>}
    {poll && <div className="stack" style={{ gap: '.5rem' }}>{poll.map((o, i) => <div className="row" key={i}><input maxLength={80} value={o} aria-label={`${t('option')} ${i + 1}`} placeholder={`${t('option')} ${i + 1}`} onChange={(e) => setPoll(poll.map((x, j) => (j === i ? e.target.value : x)))} /><button className="icon" aria-label={t('remove')} onClick={() => setPoll(poll.length > 2 ? poll.filter((_, j) => j !== i) : null)}><X size={18} /></button></div>)}{poll.length < 6 && <button className="btn slim" style={{ justifySelf: 'start' }} onClick={() => setPoll([...poll, ''])}>{t('add_option')}</button>}</div>}
    <div className="tools">
      <input ref={file} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={(e) => { const files = [...(e.target.files ?? [])].slice(0, 4 - media.length); e.target.value = ''; run(async () => { for (const f of files) { const m = await uploadFile(f); setMedia((x) => [...x, m]); } }); }} />
      <button className="icon" title={t('add_media')} aria-label={t('add_media')} disabled={busy || media.length > 3} onClick={() => file.current?.click()}><ImagePlus size={21} /></button>
      <RecordButton onDone={(m) => setMedia((x) => [...x, m])} disabled={busy || media.length > 3} />
      {!question && <button className="icon" title={t('add_poll')} aria-label={t('add_poll')} disabled={!!poll} onClick={() => setPoll(['', ''])}><ListChecks size={21} /></button>}
      {ai && <Menu side="left" label={t('ai_write')} icon={<Sparkles size={21} />}>{AI.map(([mode, k]) => <button key={mode} disabled={!text.trim() || busy} onClick={() => run(async () => { const was = text; setText((await api('POST', '/ai/rewrite', { text: was, mode })).text); setBefore(was); })}>{t(k)}</button>)}</Menu>}
      <select value={topic} aria-label={t('topic')} onChange={(e) => setTopic(e.target.value)}><option value="">{t('topic_auto')}</option>{TOPICS.map((x) => <option key={x} value={x}>{t(`t_${x}`)}</option>)}</select>
      {personal && <select value={audience} aria-label={t('audience')} onChange={(e) => setAudience(e.target.value as 'public' | 'close')}><option value="public">{t('aud_everyone')}</option><option value="close">{t('aud_close')}</option></select>}
      {personal && <button className={`icon${showWhen || when ? ' on' : ''}`} title={t('schedule')} aria-label={t('schedule')} aria-pressed={showWhen || !!when} onClick={() => setShowWhen((s) => !s)}><CalendarClock size={21} /></button>}
      <span className="grow" />
      <button className="btn main" disabled={!ready} aria-busy={busy} onClick={publish}>{t(when ? 'schedule' : question ? 'ask_question' : 'publish')}</button>
    </div>
    {personal && showWhen && <div className="row" style={{ alignItems: 'center', gap: '.5rem', marginTop: '.5rem' }}><label className="small mute">{t('schedule_for')}</label><input type="datetime-local" value={when} min={localMin()} onChange={(e) => setWhen(e.target.value)} />{when && <button className="btn slim" onClick={() => setWhen('')}>{t('clear')}</button>}</div>}
  </div>;
}
