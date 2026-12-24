'use client';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Chat, useNexus } from '@/components/Nexus';
import { Markdown } from '@/components/Markdown';
import { Load, TopicOrb } from '@/components/ui';
import { ago, api, useApi, useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { TOPICS, topicColor } from '@/lib/topics';
import { ACADEMIC } from '@/lib/academics';
// Subjects can now be any academic area (Law, International Relations, Medicine...), so only the 15 core topics have a t_ label.
const known = (s: string) => (TOPICS as readonly string[]).includes(s);

export function NexusPage() {
  const { t, locale, fail } = useApp();
  const q = useApi<{ id: string; title: string; updated_at: string }[]>('/ai/chats');
  const [open, setOpen] = useState<{ id?: string; n: number }>({ n: 0 }), [here, setHere] = useState<string>();
  const [pane, setPane] = useState(true);
  const go = (id?: string) => { setOpen({ id, n: open.n + 1 }); setHere(id); setPane(true); };
  return <div className={`panes${pane ? ' one' : ''}`}>
    <section className="list"><div className="top"><h1>{t('chats')}</h1><button className="icon" aria-label={t('new_chat')} title={t('new_chat')} onClick={() => go()}><Plus /></button></div>
      <Load q={q}>{(d) => <ul className="items">{d.map((c) => <li key={c.id} style={{ display: 'flex' }}><button aria-current={here === c.id} onClick={() => go(c.id)}><span className="grow clip">{c.title}<br /><span className="small mute">{ago(c.updated_at, locale)}</span></span></button><button style={{ width: 'auto' }} aria-label={`${t('delete_chat')}: ${c.title}`} title={t('delete_chat')} onClick={async () => { try { await api('DELETE', `/ai/chats/${c.id}`); q.set(d.filter((x) => x.id !== c.id)); if (here === c.id) go(); } catch (e) { fail(e); } }}><Trash2 size={17} className="mute" /></button></li>)}</ul>}</Load></section>
    <section className="pane" style={{ display: 'grid', gridTemplateRows: 'auto minmax(0,1fr)' }}><div className="only-small row" style={{ padding: '.3rem .5rem', borderBottom: '1px solid var(--line)' }}><button className="icon" aria-label={t('chats')} onClick={() => setPane(false)}><ArrowLeft /></button>{t('chats')}</div>
      <Chat key={open.n} conversationId={open.id} onConversation={(id) => { setHere(id); q.load(); }} /></section>
  </div>;
}
type QuizQ = { question: string; options: string[]; answer?: number; explanation?: string };
type Quiz = { id: string; subject: string; topic: string; level: string; questions: QuizQ[]; answers: number[] | null; score: number | null };
export function Learn() {
  const { t, ai, me, locale, fail } = useApp();
  const router = useRouter(), id = useSearchParams().get('quiz');
  const q = useApi<{ subjects: any[]; recent: any[]; streak: number }>(id ? null : '/learn');
  const [f, set] = useState({ subject: 'Matemática', topic: '', level: 'basic' }), [busy, setBusy] = useState(false);
  const mats = useApi<any[]>(id ? null : '/learn/materials');
  const matFile = useRef<HTMLInputElement>(null);
  if (id) return <QuizView id={id} />;
  return <><div className="top"><h1>{t('learn_title')}</h1></div>
    <form className="pad stack" style={{ paddingTop: 0 }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { router.push(`/learn?quiz=${(await api<Quiz>('POST', '/learn/quizzes', f)).id}`); } catch (x) { fail(x); } finally { setBusy(false); } }}>
      <label className="field">{t('learn_topic')}<input required minLength={2} maxLength={200} placeholder={t('learn_topic_ph')} value={f.topic} onChange={(e) => set({ ...f, topic: e.target.value })} /></label>
      <div className="row"><label className="field grow">{t('subject')}<select value={f.subject} onChange={(e) => set({ ...f, subject: e.target.value })}>{ACADEMIC.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map((x) => <option key={x} value={x}>{x}</option>)}</optgroup>)}</select></label>
        <label className="field grow">{t('level')}<select value={f.level} onChange={(e) => set({ ...f, level: e.target.value })}>{(['basic', 'intermediate', 'advanced'] as const).map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></label></div>
      {ai ? <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy} aria-busy={busy}>{t(busy ? 'making_quiz' : 'make_quiz')}</button> : <p className="note">{t('ai_off')}</p>}
    </form>
    <section className="pad rule stack">
      <div className="row"><h2 className="grow">{t('my_materials')}</h2>
        <input ref={matFile} type="file" hidden accept=".pdf,.txt,.md,.pptx,.docx,.odp,.odt,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.presentation,application/vnd.oasis.opendocument.text" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; setBusy(true); (async () => { try { await api('POST', `/learn/materials?subject=${encodeURIComponent(f.subject)}&title=${encodeURIComponent((x.name.replace(/\.[^.]+$/, '') || 'Material').slice(0, 120))}`, x); await mats.load(); } catch (err) { fail(err); } finally { setBusy(false); } })(); }} />
        <button type="button" className="btn slim" disabled={busy} onClick={() => matFile.current?.click()}><Plus size={16} />{t('upload_material')}</button>
      </div>
      <p className="note">{t('materials_help')}</p>
      {mats.data?.length ? <ul className="items">{mats.data.map((m) => <li key={m.id}><div className="row grow" style={{ gap: '.5rem', alignItems: 'center' }}><TopicOrb topic={m.subject} /><span className="grow">{m.title}<br /><span className="small mute">{m.subject}</span></span>{ai && <button type="button" className="btn slim" disabled={busy} onClick={async () => { setBusy(true); try { router.push(`/learn?quiz=${(await api<Quiz>('POST', '/learn/quizzes', { subject: m.subject, topic: m.title, level: f.level, material_id: m.id })).id}`); } catch (err) { fail(err); } finally { setBusy(false); } }}>{t('study_this')}</button>}<button type="button" className="icon" aria-label={t('del_material')} title={t('del_material')} onClick={async () => { try { await api('DELETE', `/learn/materials/${m.id}`); await mats.load(); } catch (err) { fail(err); } }}><Trash2 size={18} /></button></div></li>)}</ul> : <p className="mute">{t('no_materials')}</p>}
    </section>
    <Load q={q}>{(d) => <><section className="pad rule stack"><div className="row"><h2 className="grow">{t('progress')}</h2>{d.streak > 0 && <span><strong>{d.streak}</strong> {t('streak')}</span>}</div>
      {d.subjects.length ? d.subjects.map((s) => <div key={s.subject}><div className="row small"><TopicOrb topic={s.subject} /><strong className="grow">{known(s.subject) ? t(`t_${s.subject}` as Key) : s.subject}</strong><span className="mute">{t('average')} {s.average}%</span></div><div className="meter" style={{ '--c': topicColor(s.subject), marginTop: '.4rem' } as any}><i style={{ width: `${s.average}%` }} /></div></div>) : <p className="mute">{t('no_progress')}</p>}</section>
      {!!d.recent.length && <section className="rule"><h2 className="pad" style={{ paddingBottom: '.5rem' }}>{t('recent_quizzes')}</h2><ul className="items">{d.recent.map((r) => <li key={r.id}><button onClick={() => router.push(`/learn?quiz=${r.id}`)}><TopicOrb topic={r.subject} /><span className="grow">{r.topic}<br /><span className="small mute">{t(r.level as Key)}, {ago(r.created_at, locale)}</span></span><strong>{r.score === null ? <span className="mute small">{t('pending')}</span> : `${r.score}%`}</strong></button></li>)}</ul></section>}</>}</Load></>;
}
function QuizView({ id }: { id: string }) {
  const { t, fail } = useApp();
  const router = useRouter(), nexus = useNexus();
  const q = useApi<Quiz>(`/learn/quizzes/${id}`);
  const [a, setA] = useState<Record<number, number>>({});
  return <Load q={q}>{(z) => <form className="quiz pad" onSubmit={async (e) => { e.preventDefault(); try { q.set(await api('POST', `/learn/quizzes/${id}`, { answers: z.questions.map((_, i) => a[i]) })); scrollTo({ top: 0, behavior: 'smooth' }); } catch (x) { fail(x); } }}>
    <button type="button" className="btn slim" onClick={() => router.push('/learn')}><ArrowLeft size={16} />{t('back')}</button>
    <h1 style={{ margin: '1rem 0 .3rem' }}>{z.topic}</h1><p className="mute small" style={{ marginBottom: '1.2rem' }}>{known(z.subject) ? t(`t_${z.subject}` as Key) : z.subject}, {t(z.level as Key).toLowerCase()}. {t('quiz_ai')}</p>
    {z.answers && <p role="status" style={{ marginBottom: '1.2rem', fontSize: '1.3rem' }}>{t('score')}: <strong>{z.score}%</strong></p>}
    {z.questions.map((x, i) => <fieldset key={i} disabled={!!z.answers}><legend><Markdown text={x.question} /></legend>
      {x.options.map((o, j) => <label key={j} className={z.answers ? (j === x.answer ? 'right' : j === z.answers[i] ? 'wrong' : '') : ''}><input type="radio" required name={`q${i}`} checked={(z.answers ? z.answers[i] : a[i]) === j} onChange={() => setA({ ...a, [i]: j })} /><Markdown text={o} /></label>)}
      {z.answers && <div className="note"><Markdown text={x.explanation!} /></div>}</fieldset>)}
    {z.answers ? <button type="button" className="btn main" onClick={() => nexus({ prompt: `${t('tutor_about')}:\n${z.questions.map((x, i) => (x.answer === z.answers![i] ? '' : `- ${x.question}\n`)).join('') || z.topic}` })}>{t('ask_tutor')}</button> : <button className="btn main">{t('check')}</button>}
  </form>}</Load>;
}
