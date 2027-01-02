'use client';
import dynamic from 'next/dynamic';
import { ArrowLeft, ClipboardList, ArrowUp, Hash, ImagePlus, LogOut, Pin, ShieldCheck, Sparkles, TriangleAlert, UserPlus, UsersRound, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Seal } from '@/components/Seal';
import { ReportDialog } from '@/components/Report';
import { Avatar, Dialog, Empty, Load, RichText } from '@/components/ui';
import { Picker, Sticker } from '@/components/Picker';
import { AudioNote, RecordButton } from '@/components/Voice';
import { ago, api, uploadFile, useApi, useApp, usePolling } from '@/lib/client';
import { decrypt, encrypt, ensurePublished, safetyNumber } from '@/lib/e2e';
import type { Key } from '@/lib/i18n';
const Teamwork = dynamic(() => import('./teamwork').then((m) => m.Teamwork), { ssr: false, loading: () => <div className="pad mute small">…</div> });

export function Messages() {
  const { t, locale, refresh } = useApp();
  const router = useRouter(), id = useSearchParams().get('c');
  const q = useApi<any[]>('/conversations');
  const [make, setMake] = useState(false);
  const { load } = q;
  usePolling(load, 8000);
  const changed = useCallback(() => { load(); refresh(); }, [load, refresh]);
  return <div className={`panes${id ? ' one' : ''}`}>
    <section className="list"><div className="top"><h1>{t('messages')}</h1><button className="btn slim main" onClick={() => setMake(true)}>{t('new_message')}</button></div>
      <Load q={q}>{(d) => d.length ? <ul className="items">{d.map((c) => <li key={c.id}><button aria-current={c.id === id} onClick={() => router.push(`/messages?c=${c.id}`)}><Face c={c} /><span className="grow" style={{ minWidth: 0 }}><span className="row"><strong className="grow clip" style={{ fontWeight: 600 }}>{c.other?.name ?? c.title}<Seal v={c.other?.verified} /></strong><span className="small mute">{ago(c.last_message_at, locale)}</span></span><span className="row"><span className="small mute clip grow">{c.preview ? (c.preview.startsWith('e1:') ? `🔒 ${t('message')}` : c.preview) : t(c.kind as Key)}</span>{c.unread > 0 && <span className="badge">{c.unread}</span>}</span></span></button></li>)}</ul> : <Empty>{t('no_conversations')}</Empty>}</Load></section>
    <section className="pane">{id && <h1 className="vh only-small">{t('messages')}</h1>}{id ? <Talk key={id} id={id} onChange={changed} /> : <Empty>{t('pick_conversation')}</Empty>}</section>
    {make && <NewChat onClose={() => setMake(false)} onOpen={(c) => { setMake(false); load(); router.push(`/messages?c=${c}`); }} />}
  </div>;
}
const Face = ({ c, size = 42 }: { c: any; size?: number }) => c.other ? <Avatar p={c.other} size={size} link={false} /> : <span className="avatar" style={{ width: size, height: size, background: 'var(--violet)' }}>{c.kind === 'channel' ? <Hash size={20} /> : <UsersRound size={20} />}</span>;
function Talk({ id, onChange }: { id: string; onChange(): void }) {
  const { t, locale, me, fail, refresh } = useApp();
  const [dec, setDec] = useState<Record<string, string>>({});
  const router = useRouter();
  const [c, setC] = useState<any>(null), [error, setError] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false), [report, setReport] = useState<string | null>(null), [leave, setLeave] = useState(false), [consult, setConsult] = useState(false);
  const last = useRef<string | undefined>(undefined), log = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const pull = useCallback(async () => {
    try {
      const d = await api('GET', `/conversations/${id}${last.current ? `?after=${encodeURIComponent(last.current)}` : ''}`);
      last.current = d.messages.at(-1)?.created_at ?? last.current;
      setC((o: any) => { const have = new Set(o?.messages.map((m: any) => m.id)); return { ...d, messages: [...(o?.messages ?? []), ...d.messages.filter((m: any) => !have.has(m.id))] }; });
      if (d.messages.length) onChange();
    } catch (e: any) { if (!last.current) setError(e.code); }
  }, [id, onChange]);
  useEffect(() => { pull(); }, [pull]);
  usePolling(pull, 3000);
  const peerKey = c?.kind === 'direct' ? c.members[0]?.public_key : null;
  const active = !!c?.e2e && !!peerKey;
  const [verify, setVerify] = useState<string | null>(null), [keyWarn, setKeyWarn] = useState(false), [works, setWorks] = useState(false), [adding, setAdding] = useState(false);
  // Watches the other person's key: if it ever changes, warn, because a swapped key could mean someone is listening.
  useEffect(() => { if (!active || !peerKey) return; const k = `nx-pk-${id}`, seen = localStorage.getItem(k); if (seen && seen !== peerKey) setKeyWarn(true); localStorage.setItem(k, peerKey); }, [active, peerKey, id]);
  // Publish this device's public key once, so the other adult can turn on encryption.
  useEffect(() => { if (c && me.age >= 18) ensurePublished(me.id, c.my_key, (publicKey) => api('PUT', '/me/keys', { publicKey })).then((k) => { if (k !== c.my_key) { refresh(); pull(); } }).catch(() => {}); }, [c?.my_key, me.id, me.age]);
  // Decrypt incoming ciphertext on this device; a message from another device cannot be read and is marked so.
  useEffect(() => { if (!peerKey || !c) return; for (const m of c.messages) if (m.encrypted && !(m.id in dec)) decrypt(me.id, peerKey, m.body).then((text) => setDec((d) => ({ ...d, [m.id]: text }))).catch(() => setDec((d) => ({ ...d, [m.id]: '\u0000' }))); }, [c?.messages, peerKey, me.id]);
  const n = c?.messages.length;
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [n]);
  const send = async (mediaId?: string) => { if (busy || (!text.trim() && !mediaId)) return; setBusy(true); try { const body = active && !mediaId ? await encrypt(me.id, peerKey!, text) : text; await api('POST', `/conversations/${id}/messages`, { body, mediaId, encrypted: active && !mediaId }); setText(''); await pull(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const sendSticker = async (sticker: string) => { if (busy) return; setBusy(true); try { await api('POST', `/conversations/${id}/messages`, { body: '', encrypted: false, sticker }); await pull(); } catch (e) { fail(e); } finally { setBusy(false); } };
  if (error || !c) return <Load q={{ data: null, error: error || null, load: pull }}>{() => null}</Load>;
  const other = c.kind === 'direct' ? c.members[0] : null, mineLast = c.messages.findLast((m: any) => m.mine);
  const pins = new Set(c.pinned.map((m: any) => m.id));
  const pin = async (m: string, on: boolean) => { try { await api('PUT', `/messages/${m}/pin`, { on }); await pull(); } catch (e) { fail(e); } };
  const read = other?.read_at && mineLast && other.read_at >= mineLast.created_at;
  return <div className="talk"><header><button className="icon only-small" aria-label={t('back')} onClick={() => router.push('/messages')}><ArrowLeft /></button><Face c={{ ...c, other }} size={38} />{c.kind === 'group' && c.role === 'owner' && <button className="icon" aria-label={t('add_members')} title={t('add_members')} onClick={() => setAdding(true)}><UserPlus size={20} /></button>}{c.kind === 'group' && <button className="icon" aria-label={t('tw_title')} title={t('tw_title')} onClick={() => setWorks(true)}><ClipboardList size={20} /></button>}<div className="grow clip"><strong>{other?.name ?? c.title}<Seal v={other?.verified} /></strong><br /><span className="small mute">{other ? (other.online ? t('online') : `@${other.handle}`) : c.kind === 'group' ? [me.name, ...c.members.map((m: any) => m.name)].join(', ') : t('channel')}</span></div>{active && <button className="icon" aria-label={t('verify_e2e')} title={t('verify_e2e')} onClick={async () => setVerify(await safetyNumber(c.my_key, peerKey!))}><ShieldCheck size={19} /></button>}<button className="icon" aria-label={t('leave')} title={t('leave')} onClick={() => setLeave(true)}><LogOut size={19} /></button></header>
    {works && <Dialog title={t('tw_title')} onClose={() => setWorks(false)}><Teamwork scope={{ conversation: id }} /></Dialog>}
    {adding && <AddMembers id={id} inside={c.members} onClose={() => setAdding(false)} onDone={() => { setAdding(false); pull(); }} />}
    <div className="chatlog">{keyWarn && <div className="note" style={{ margin: 'var(--s3) var(--s4)', display: 'flex', gap: '.6rem', alignItems: 'flex-start' }}><TriangleAlert size={18} className="bad" style={{ flex: 'none', marginTop: '.15rem' }} /><div className="small grow">{t('key_changed')}</div><button className="btn slim" onClick={() => setKeyWarn(false)}>{t('key_dismiss')}</button></div>}{!!c.pinned.length && <ul className="pins" aria-label={t('pinned')}>{c.pinned.map((m: any) => <li key={m.id}><Pin size={15} aria-hidden /><button className="grow clip" onClick={() => document.getElementById(`m-${m.id}`)?.scrollIntoView({ block: 'center' })}><strong>{m.name}</strong> {m.encrypted ? (dec[m.id] && dec[m.id] !== '\u0000' ? dec[m.id] : '🔒') : m.body || t('attachment')}</button>{(c.kind !== 'channel' || c.can_write) && <button aria-label={`${t('unpin')}: ${m.body.slice(0, 40)}`} title={t('unpin')} onClick={() => pin(m.id, false)}><X size={15} /></button>}</li>)}</ul>}<div className="log" ref={log}><p className="small mute" style={{ textAlign: 'center', marginBottom: '1rem' }}>{active ? `${t('e2e_on')} ${t('e2e_device')}` : t('not_e2e')}</p>{c.messages.map((m: any) => <div key={m.id} id={`m-${m.id}`} className={`msg${m.mine ? ' me' : ''}`}><div>{m.media_id && (m.media_kind === 'audio' ? <AudioNote id={m.media_id} transcript={m.media_transcript} /> : <Attachment id={m.media_id} />)}{m.sticker && <Sticker refr={m.sticker} size={128} />}{m.encrypted ? (dec[m.id] === '\u0000' ? <span className="mute" style={{ fontStyle: 'italic' }}>{t('cant_read')}</span> : dec[m.id] !== undefined ? <RichText text={dec[m.id]} /> : <span className="mute">{t('loading')}…</span>) : (m.body && <RichText text={m.body} />)}</div><footer>{!m.mine && c.kind !== 'direct' && <span>{m.ai && <Sparkles size={11} aria-hidden style={{ verticalAlign: '-1px' }} />}{m.name}<Seal v={m.verified} /></span>}<time dateTime={m.created_at}>{new Date(m.created_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</time>{m.id === mineLast?.id && read && <span>{t('read')}</span>}{(c.kind !== 'channel' || c.can_write) && <button onClick={() => pin(m.id, !pins.has(m.id))}>{t(pins.has(m.id) ? 'unpin' : 'pin')}</button>}{!m.mine && <button onClick={() => setReport(m.id)}>{t('report')}</button>}</footer></div>)}</div></div>
    {c.can_write ? <form className="ask" style={{ display: 'flex', alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); send(); }}>
      {active && <button type="button" className="icon" aria-label={t('ask_nexus')} title={t('consult_e2e')} onClick={() => setConsult(true)}><Sparkles size={21} /></button>}
      {me.age >= 18 && !active && <><input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { await send((await uploadFile(f)).id); } catch (x) { fail(x); } }} /><button type="button" className="icon" aria-label={t('add_media')} title={t('add_media')} onClick={() => file.current?.click()}><ImagePlus size={21} /></button><RecordButton onDone={(mm) => send(mm.id)} disabled={busy} /></>}
      {!active && <Picker onEmoji={(e) => setText((x) => x + e)} onSticker={sendSticker} up />}
      <textarea rows={1} style={{ resize: 'none', fieldSizing: 'content', maxHeight: '10rem' } as any} maxLength={4000} value={text} placeholder={t('write_message')} aria-label={t('write_message')} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} /><button className="btn main" aria-label={t('send')} disabled={busy || !text.trim()} aria-busy={busy}><ArrowUp size={20} /></button></form> : <p className="ask mute small">{t('channel_readonly')}</p>}
    {verify !== null && <Dialog title={t('verify_e2e')} onClose={() => setVerify(null)}><div className="stack"><p className="mute">{t('safety_help')}</p><p style={{ fontFamily: 'ui-monospace, monospace', fontSize: '1.15rem', letterSpacing: '.02em', background: 'var(--well)', padding: 'var(--s4)', borderRadius: 12, textAlign: 'center' }}>{verify}</p><div className="row end"><button className="btn main" onClick={() => setVerify(null)}>{t('close')}</button></div></div></Dialog>}
    {consult && <ConsultDialog onClose={() => setConsult(false)} />}
    {report && <ReportDialog kind="message" id={report} onClose={() => setReport(null)} />}
    {leave && <Dialog title={t('leave_q')} onClose={() => setLeave(false)}><div className="row end"><button className="btn" onClick={() => setLeave(false)}>{t('cancel')}</button><button className="btn risk" onClick={async () => { try { await api('DELETE', `/conversations/${id}`); onChange(); router.push('/messages'); } catch (e) { fail(e); } }}>{t('leave')}</button></div></Dialog>}
  </div>;
}
/** The group's owner looks people up and adds them; they see the chat from then on. */
function AddMembers({ id, inside, onClose, onDone }: { id: string; inside: { id: string }[]; onClose(): void; onDone(): void }) {
  const { t, me, fail } = useApp();
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const found = useApi<any[]>(text.trim().length > 1 ? `/people?q=${encodeURIComponent(text.trim())}` : null);
  const add = async (person: string) => { if (busy) return; setBusy(true); try { await api('POST', `/conversations/${id}/members`, { members: [person] }); onDone(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <Dialog title={t('add_members')} onClose={onClose}><div className="stack">
    <p className="mute small">{t('add_members_help')}</p>
    <label className="field">{t('people').replace(/^./, (s) => s.toUpperCase())}<input type="search" value={text} placeholder={t('find_person')} onChange={(e) => setText(e.target.value)} /></label>
    {text.trim().length > 1 && <Load q={found}>{(d) => <ul className="items">{d.filter((p) => p.id !== me.id && !inside.some((x) => x.id === p.id)).map((p) => <li key={p.id}><button disabled={busy} onClick={() => add(p.id)}><Avatar p={p} size={32} link={false} /><span>{p.name} <span className="mute small">@{p.handle}</span></span></button></li>)}</ul>}</Load>}
  </div></Dialog>;
}
/**
 * Local NexusIA consult for E2EE chats: the person pastes or selects some text and only that text is
 * sent (POST /ai/consult). The encrypted conversation itself is never read by the server; nothing is
 * stored, and the answer is shown here only — it is never posted into the chat.
 */
function ConsultDialog({ onClose }: { onClose(): void }) {
  const { t, fail } = useApp();
  const [text, setText] = useState(() => { try { return (window.getSelection?.()?.toString() ?? '').slice(0, 4000); } catch { return ''; } });
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async () => { if (!text.trim() || busy) return; setBusy(true); setAnswer(''); try { const r = await api('POST', '/ai/consult', { text }); setAnswer(r.text); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <Dialog title={t('ask_nexus')} onClose={onClose}>
    <div className="stack">
      <p className="mute small">{t('consult_help')}</p>
      <textarea rows={4} maxLength={8000} value={text} placeholder={t('consult_ph')} aria-label={t('consult_ph')} onChange={(e) => setText(e.target.value)} style={{ width: '100%', fontSize: '1rem' }} />
      <div className="row end"><button className="btn main" disabled={!text.trim() || busy} aria-busy={busy} onClick={ask}><Sparkles size={16} /> {t('consult_ask')}</button></div>
      {answer && <div className="note" style={{ whiteSpace: 'pre-wrap' }}><RichText text={answer} /></div>}
    </div>
  </Dialog>;
}
/** The message does not say if its file is a photo or a video, so a photo that cannot be drawn becomes a player. */
function Attachment({ id }: { id: string }) {
  const [video, setVideo] = useState(false);
  return video ? <video src={`/api/media/${id}`} controls playsInline /> : <img src={`/api/media/${id}`} alt="" onError={() => setVideo(true)} />;
}
function NewChat({ onClose, onOpen }: { onClose(): void; onOpen(id: string): void }) {
  const { t, me, fail } = useApp();
  const [kind, setKind] = useState<'direct' | 'group' | 'channel' | 'join'>('direct'), [text, setText] = useState(''), [title, setTitle] = useState(''), [picked, setPicked] = useState<any[]>([]);
  const found = useApi<any[]>(text.trim().length > 1 ? `/people?q=${encodeURIComponent(text.trim())}` : null), channels = useApi<any[]>(kind === 'join' ? '/channels' : null);
  const start = async (members: string[]) => { try { onOpen((await api('POST', '/conversations', { kind, title, members })).id); } catch (e) { fail(e); } };
  const kinds: [typeof kind, Key][] = [['direct', 'direct'], ['group', 'group'], ...(me.age >= 18 ? [['channel', 'channel'] as [typeof kind, Key]] : []), ['join', 'channels']];
  return <Dialog title={t('new_message')} onClose={onClose}><div className="chips">{kinds.map(([k, l]) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(l)}</button>)}</div>
    {(kind === 'group' || kind === 'channel') && <label className="field">{t('title')}<input maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></label>}
    {(kind === 'direct' || kind === 'group') && <><label className="field">{t('people').replace(/^./, (s) => s.toUpperCase())}<input type="search" value={text} placeholder={t('find_person')} onChange={(e) => setText(e.target.value)} /></label>
      {kind === 'group' && !!picked.length && <div className="chips">{picked.map((p) => <button key={p.id} className="chip" aria-pressed onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}>{p.name}</button>)}</div>}
      {text.trim().length > 1 && <Load q={found}>{(d) => { const l = d.filter((p) => p.id !== me.id && !picked.some((x) => x.id === p.id)); return l.length ? <ul className="items">{l.map((p) => <li key={p.id}><button onClick={() => (kind === 'direct' ? start([p.id]) : setPicked([...picked, p]))}><Avatar p={p} size={36} link={false} /><span>{p.name}<Seal v={p.verified} /> <span className="mute">@{p.handle}</span></span></button></li>)}</ul> : <p className="mute">{t('no_results')}</p>; }}</Load>}</>}
    {kind === 'join' && <Load q={channels}>{(d) => d.length ? <ul className="items">{d.map((c) => <li key={c.id}><button onClick={async () => { try { if (!c.joined) await api('POST', `/channels/${c.id}/join`); onOpen(c.id); } catch (e) { fail(e); } }}><Hash size={20} /><span className="grow">{c.title}<br /><span className="small mute">{c.members} {t('members')}</span></span>{!c.joined && <span className="btn slim">{t('join')}</span>}</button></li>)}</ul> : <p className="mute">{t('none')}</p>}</Load>}
    <div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button>{(kind === 'group' || kind === 'channel') && <button className="btn main" disabled={!title.trim() || (kind === 'group' && !picked.length)} onClick={() => start(kind === 'group' ? picked.map((p) => p.id) : [])}>{t('start')}</button>}</div></Dialog>;
}
