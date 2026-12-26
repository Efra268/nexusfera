'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, uploadFile, useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { Avatar, Dialog, Empty } from './ui';

type Tray = { id: string; handle: string; name: string; avatar_id: string | null; verified: any; frame: string | null; unseen: boolean; count: number };
type Story = { id: string; media_id: string; kind: 'image' | 'video'; audience: string; created_at: string; mine: boolean; views: number; seen: boolean };
const AUDS = ['public', 'followers', 'close', 'select'] as const;

export function StoryBar() {
  const { me, t } = useApp();
  const [trays, setTrays] = useState<Tray[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [add, setAdd] = useState(false);
  const load = useCallback(() => { api<Tray[]>('GET', '/stories').then(setTrays).catch(() => setTrays([])); }, []);
  useEffect(() => { load(); }, [load]);
  if (!trays) return null;
  const mine = trays.find((x) => x.id === me.id);
  return <>
    <div className="trays">
      <div className="tray-add">
        <button onClick={() => (mine ? setOpen(trays.findIndex((y) => y.id === me.id)) : setAdd(true))}>
          <span style={{ position: 'relative', display: 'inline-block' }}>
            <Avatar p={me} size={56} link={false} ring={mine ? (mine.unseen ? 'unseen' : 'seen') : null} />
            <span className="plus" role="button" aria-label={t('story_new')} onClick={(e) => { e.stopPropagation(); setAdd(true); }}>+</span>
          </span>
          <span className="tname">{t('story_your')}</span>
        </button>
      </div>
      {trays.filter((x) => x.id !== me.id).map((x) => <button key={x.id} onClick={() => setOpen(trays.indexOf(x))}>
        <Avatar p={x} size={56} link={false} ring={x.unseen ? 'unseen' : 'seen'} />
        <span className="tname">{x.name}</span>
      </button>)}
    </div>
    {open !== null && <StoryViewer authors={trays} start={open} onClose={() => { setOpen(null); load(); }} />}
    {add && <UploadStory onClose={(did) => { setAdd(false); if (did) load(); }} />}
  </>;
}

function StoryViewer({ authors, start, onClose }: { authors: Tray[]; start: number; onClose: () => void }) {
  const { t, locale, fail } = useApp();
  const [ai, setAi] = useState(start);
  const [si, setSi] = useState(0);
  const [data, setData] = useState<{ author: any; stories: Story[] } | null>(null);
  const [len, setLen] = useState(5);
  const [paused, setPaused] = useState(false);
  const [viewers, setViewers] = useState<{ count: number; viewers: any[] } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { setData(null); setSi(0); api<{ author: any; stories: Story[] }>('GET', `/stories/user/${authors[ai].id}`).then(setData).catch(onClose); }, [ai]);
  const stories = data?.stories ?? [];
  const cur = stories[si];
  const next = () => { if (si < stories.length - 1) setSi(si + 1); else if (ai < authors.length - 1) setAi(ai + 1); else onClose(); };
  const prev = () => { if (si > 0) setSi(si - 1); else if (ai > 0) setAi(ai - 1); };
  useEffect(() => {
    clearTimeout(timer.current);
    if (!cur) return;
    setLen(cur.kind === 'image' ? 5 : 15);
    if (!cur.mine) api('POST', `/stories/${cur.id}/view`, {}).catch(() => { /* silent */ });
    if (cur.kind === 'image' && !paused) timer.current = setTimeout(next, 5000);
    return () => clearTimeout(timer.current);
  }, [cur, paused]);
  if (!data) return <div className="story-wrap" onClick={onClose} aria-hidden="true" />;
  if (!stories.length) { onClose(); return null; }
  const del = async () => { try { await api('DELETE', `/stories/${cur.id}`); const rest = stories.filter((s) => s.id !== cur.id); if (!rest.length) { next(); } else { setData({ ...data, stories: rest }); setSi(Math.min(si, rest.length - 1)); } } catch (e) { fail(e); } };
  return <div className="story-wrap">
    <div className="story-bars">{stories.map((s, i) => <span key={s.id} className={i < si ? 'done' : i === si ? 'now' : ''}><i style={i === si ? { animationDuration: `${len}s`, animationPlayState: paused ? 'paused' : 'running' } : undefined} /></span>)}</div>
    <button className="story-nav" style={{ left: 0 }} aria-label={t('back')} onClick={prev} />
    <button className="story-nav" style={{ right: 0 }} aria-label={t('story_next')} onClick={next} />
    {cur.kind === 'image'
      ? <img className="story-media" src={`/api/media/${cur.media_id}`} alt="" />
      : <video className="story-media" src={`/api/media/${cur.media_id}`} autoPlay muted playsInline onLoadedMetadata={(e) => setLen(e.currentTarget.duration || 15)} onEnded={next} />}
    <div className="story-head">
      <Avatar p={data.author} size={38} />
      <div className="grow clip"><strong>{data.author.name}</strong><br /><span className="small">{ago(cur.created_at, locale)}</span></div>
      <button aria-label={t('close')} style={{ color: '#fff', fontSize: '1.4rem', background: 'none', border: 0, cursor: 'pointer' }} onClick={onClose}>✕</button>
    </div>
    {cur.mine && <div className="story-foot">
      <button className="btn slim" onClick={() => { setPaused(true); api<{ count: number; viewers: any[] }>('GET', `/stories/${cur.id}/viewers`).then(setViewers).catch(fail); }}>👁 {cur.views} {t('story_views')}</button>
      <span className="grow" />
      <button className="btn slim" onClick={del}>🗑 {t('story_delete')}</button>
    </div>}
    {viewers && <Dialog title={`${t('story_viewers')} · ${viewers.count}`} onClose={() => { setViewers(null); setPaused(false); }}>
      {viewers.viewers.length ? <ul className="items">{viewers.viewers.map((v) => <li key={v.id} className="row" style={{ padding: '.4rem 0' }}><Avatar p={v} size={38} /><span className="grow clip"><strong>{v.name}</strong><br /><span className="small mute">@{v.handle} · {ago(v.seen_at, locale)}</span></span></li>)}</ul> : <Empty>{t('story_no_viewers')}</Empty>}
    </Dialog>}
  </div>;
}

function UploadStory({ onClose }: { onClose: (did: boolean) => void }) {
  const { t, fail } = useApp();
  const [audience, setAudience] = useState<typeof AUDS[number]>('public');
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [chosen, setChosen] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (audience !== 'select' || term.trim().length < 2) { setResults([]); return; }
    const h = setTimeout(() => api<any[]>('GET', `/people?q=${encodeURIComponent(term.trim())}`).then((r) => setResults(r.slice(0, 8))).catch(() => { /* ignore */ }), 300);
    return () => clearTimeout(h);
  }, [term, audience]);
  const pick = (p: any) => { if (!chosen.some((c) => c.id === p.id)) setChosen([...chosen, p]); setTerm(''); setResults([]); };
  const go = async (f: File) => {
    setBusy(true);
    try {
      const m = await uploadFile(f);
      await api('POST', '/stories', { media_id: m.id, audience, allow: audience === 'select' ? chosen.map((c) => c.id) : [] });
      onClose(true);
    } catch (e) { fail(e); setBusy(false); }
  };
  return <Dialog title={t('story_new')} onClose={() => onClose(false)}>
    <div className="stack" style={{ gap: '1rem' }}>
      <div className="field">{t('story_who')}
        <div className="chips">{AUDS.map((a) => <button type="button" key={a} className="chip" aria-pressed={audience === a} onClick={() => setAudience(a)}>{t(`aud_${a}` as Key)}</button>)}</div>
      </div>
      {audience === 'select' && <div className="field">{t('story_pick_people')}
        {!!chosen.length && <div className="chips">{chosen.map((c) => <button type="button" key={c.id} className="chip" aria-pressed onClick={() => setChosen(chosen.filter((x) => x.id !== c.id))}>{c.name} ✕</button>)}</div>}
        <input placeholder={t('story_search_ph')} aria-label={t('story_search_ph')} value={term} onChange={(e) => setTerm(e.target.value)} />
        {!!results.length && <ul className="items">{results.map((p) => <li key={p.id} className="row" style={{ padding: '.3rem 0', cursor: 'pointer' }} onClick={() => pick(p)}><Avatar p={p} size={34} link={false} /><span className="grow clip"><strong>{p.name}</strong> <span className="mute small">@{p.handle}</span></span></li>)}</ul>}
      </div>}
      <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) go(x); }} />
      <button className="btn main" disabled={busy} aria-busy={busy} onClick={() => file.current?.click()}>{busy ? t('making_summary') : t('story_file')}</button>
    </div>
  </Dialog>;
}
