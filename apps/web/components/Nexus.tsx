'use client';
import { ArrowUp, Square, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ChatEvent } from '@nexusfera/modules/ai/assistant';
import { ApiError, api, useApp } from '@/lib/client';
import { errorText, type Key } from '@/lib/i18n';
import { Markdown } from './Markdown';
import { Sphere } from './Sphere';
import { Mark, Orb } from './ui';

export const AGENTS = [['stem', 'var(--cyan)'], ['humanities', '#8a4df5'], ['health', '#22c55e'], ['law', '#d4a017'], ['intl', '#0d9488'], ['business', '#84cc16'], ['debate', 'var(--magenta)'], ['news', '#f59a23'], ['creative', '#ff4668'], ['translation', '#2f7dff'], ['web', '#38bdf8']] as const;
type AgentState = 'working' | 'done' | 'failed';
type Turn = { role: 'user' | 'assistant'; content: string; agents?: Record<string, AgentState>; busy?: boolean; model?: string; warn?: 'partial' | 'truncated' | 'stopped'; error?: string };
export type About = { kind: 'post' | 'article'; id: string };

export function Chat({ conversationId, about, prompt, onConversation }: { conversationId?: string; about?: About; prompt?: string; onConversation?(id: string): void }) {
  const { t, ai } = useApp();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const conv = useRef<string | undefined>(conversationId), stop = useRef<AbortController | null>(null), log = useRef<HTMLDivElement>(null), asked = useRef(false);

  useEffect(() => {
    if (!conversationId || conversationId === conv.current && turns.length) return;
    conv.current = conversationId;
    api('GET', `/ai/chats/${conversationId}`).then((c) => setTurns(c.messages.map((m: any) => ({ role: m.role, content: m.content, model: m.model, agents: Object.fromEntries(m.agents.map((a: string) => [a, 'done'])) })))).catch((e) => setLoadError(e.code));
  }, [conversationId]);
  useEffect(() => { const el = log.current; if (el && turns.length && el.scrollHeight - el.scrollTop - el.clientHeight < 260) el.scrollTop = el.scrollHeight; }, [turns]);

  const send = useCallback(async (q: string) => {
    q = q.trim();
    if (!q || stop.current) return;
    const ctl = (stop.current = new AbortController());
    setBusy(true); setText('');
    setTurns((x) => [...x, { role: 'user', content: q }, { role: 'assistant', content: '', busy: true }]);
    requestAnimationFrame(() => log.current?.scrollTo(0, log.current.scrollHeight));
    const patch = (f: (l: Turn) => Partial<Turn>) => setTurns((x) => [...x.slice(0, -1), { ...x[x.length - 1], ...f(x[x.length - 1]) }]);
    try {
      const first = !conv.current;
      const r = await fetch('/api/ai/chat', { method: 'POST', signal: ctl.signal, body: JSON.stringify({ text: q, conversationId: conv.current, about: first ? about : undefined, agents: picked.length ? picked : undefined }) });
      if (!r.ok || !r.body) throw new ApiError((await r.json().catch(() => ({}))).error ?? 'server');
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '', ended = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split('\n'); buf = lines.pop()!;
        let add = '';
        for (const l of lines) {
          if (!l) continue;
          const e: ChatEvent = JSON.parse(l);
          if (e.type === 'delta') add += e.text;
          else if (e.type === 'conversation') { conv.current = e.id; onConversation?.(e.id); }
          else if (e.type === 'plan') patch(() => ({ agents: Object.fromEntries(e.agents.map((a) => [a, 'working'])) }));
          else if (e.type === 'agent') patch((x) => ({ agents: { ...x.agents, [e.agent]: e.status } }));
          else if (e.type === 'done') { ended = true; patch(() => ({ model: e.model, warn: e.truncated ? 'truncated' : e.partial ? 'partial' : undefined })); }
          else if (e.type === 'error') { ended = true; patch(() => ({ error: e.code })); }
        }
        if (add) patch((x) => ({ content: x.content + add }));
      }
      if (!ended) patch(() => ({ error: 'ai_interrupted' }));
    } catch (e) {
      patch(() => (ctl.signal.aborted ? { warn: 'stopped' } : { error: e instanceof ApiError ? e.code : 'network' }));
    } finally { stop.current = null; setBusy(false); patch(() => ({ busy: false })); }
  }, [about, picked, onConversation]);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { if (prompt && ai && !asked.current) { asked.current = true; send(prompt); } }, [prompt, ai, send]);

  const working = turns.at(-1)?.busy ? turns.at(-1)!.agents ?? {} : null;
  const nodes = useMemo(() => AGENTS.map(([id, color]) => ({ color, active: working ? working[id] === 'working' : undefined })), [working]);
  const presets: Key[] = about?.kind === 'post' ? ['p_explain', 'p_debate', 'p_summary'] : about?.kind === 'article' ? ['p_context', 'p_compare', 'p_debate'] : ['s1', 's2', 's3', 's4'];
  return (
    <div className="chat">
      <div className="log" ref={log}>
        {loadError && <p className="bad">{errorText(t, loadError)}</p>}
        {!turns.length && !loadError && !conversationId && <div className="hello">
          <div style={{ width: 'min(11rem, 40vw)' }}><Sphere nodes={nodes} filler={18} /></div>
          <h2>{about ? t(about.kind === 'post' ? 'about_post' : 'about_article') : t('nexus_intro')}</h2>
          {ai ? <ul>{presets.map((k) => <li key={k}><button onClick={() => send(t(k))}>{t(k)}</button></li>)}</ul> : <p className="note">{t('ai_off')}</p>}
        </div>}
        {turns.map((m, i) => m.role === 'user' ? <p key={i} className="mine">{m.content}</p> : <article key={i} aria-busy={m.busy}>
          <div className="team">
            {m.busy && !m.content && <div style={{ width: '3rem' }}><Sphere nodes={nodes} filler={10} /></div>}
            {m.busy && !m.agents ? t('thinking') : Object.entries(m.agents ?? {}).map(([a, s]) => <span key={a} className={s}><Orb color={AGENTS.find((x) => x[0] === a)?.[1] ?? 'var(--mute)'} />{t(`ag_${a}` as Key)}</span>)}
          </div>
          <Markdown text={m.content} />
          {m.warn && m.warn !== 'stopped' && <p className="small mute">{t(m.warn)}</p>}
          {m.error && <p className="bad" role="alert">{errorText(t, m.error)}</p>}
          {!m.busy && i === turns.length - 1 && turns[i - 1]?.role === 'user' && <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap', marginTop: '.4rem' }}>
            {(m.error || m.warn === 'stopped') ? <button className="btn slim" onClick={() => send(turns[i - 1].content)}>{t('retry')}</button>
              : <>{m.warn === 'truncated' && <button className="btn slim" onClick={() => send(t('continue_prompt'))}>{t('continue_')}</button>}
                <button className="btn slim" onClick={() => send(turns[i - 1].content)}>{t('regenerate')}</button></>}
          </div>}
          {m.model && !m.busy && !m.error && <p className="mute" style={{ fontSize: '.72rem', marginTop: '.3rem' }}>{t('answered_by', { m: m.model })}</p>}
        </article>)}
      </div>
      <div className="ask">
        <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <textarea rows={1} value={text} maxLength={8000} placeholder={t('nexus_ph')} aria-label={t('nexus_ph')} disabled={!ai} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
          {busy ? <button type="button" className="btn" aria-label={t('stop')} onClick={() => stop.current?.abort()}><Square size={18} /></button> : <button className="btn main" aria-label={t('send')} disabled={!text.trim() || !ai}><ArrowUp size={20} /></button>}
        </form>
        <div className="chips" role="group" aria-label={t('choose_agents')} title={t('choose_agents')}>{AGENTS.filter(([a]) => a !== 'web').map(([a, c]) => <button key={a} type="button" className="chip" style={{ fontSize: '.8rem', padding: '.18rem .65rem' }} aria-pressed={picked.includes(a)} onClick={() => setPicked((x) => x.includes(a) ? x.filter((y) => y !== a) : x.length < 3 ? [...x, a] : x)}><Orb color={c} />{t(`ag_${a}` as Key)}</button>)}</div>
        <p className="mute" style={{ fontSize: '.76rem' }}>{t('ai_note')}</p>
      </div>
    </div>
  );
}
type Open = { about?: About; prompt?: string };
const Ctx = createContext<(o?: Open) => void>(() => {});
export const useNexus = () => useContext(Ctx);
/** Nexus from anywhere: a side panel that knows what the person is looking at. */
export function NexusProvider({ children }: { children: ReactNode }) {
  const { t } = useApp();
  const [open, setOpen] = useState<(Open & { n: number }) | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open && !ref.current?.open) ref.current?.showModal(); }, [open]);
  const show = useCallback((o: Open = {}) => setOpen({ ...o, n: Date.now() }), []);
  return <Ctx.Provider value={show}>{children}{open && <dialog ref={ref} className="dock" aria-label="Nexus" onClose={() => setOpen(null)} onClick={(e) => e.target === ref.current && ref.current?.close()}>
    <header><span className="brand"><Mark size={26} />Nexus</span><button className="icon" aria-label={t('close')} onClick={() => ref.current?.close()}><X /></button></header>
    <Chat key={open.n} about={open.about} prompt={open.prompt} />
  </dialog>}</Ctx.Provider>;
}
