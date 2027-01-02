'use client';
import { ArrowLeft, Check, Download, GraduationCap, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { Chat, useNexus } from '@/components/Nexus';
import { Markdown } from '@/components/Markdown';
import { Dialog, Load, Req, TopicOrb } from '@/components/ui';
import { ago, api, useApi, useApp } from '@/lib/client';
import { removeOffline, saveOffline, useSaved } from '@/lib/offline';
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
    <section className="pane" style={{ display: 'grid', gridTemplateRows: 'auto minmax(0,1fr)' }}><div className="only-small row" style={{ padding: '.3rem .5rem', borderBottom: '1px solid var(--line)' }}><button className="icon" aria-label={t('chats')} onClick={() => setPane(false)}><ArrowLeft /></button><span aria-hidden="true">{t('chats')}</span><h1 className="vh">{t('nexus')}</h1></div>
      <Chat key={open.n} conversationId={open.id} onConversation={(id) => { setHere(id); q.load(); }} /></section>
  </div>;
}
type QuizQ = { question: string; options: string[]; answer?: number; explanation?: string };
type Quiz = { id: string; subject: string; topic: string; level: string; questions: QuizQ[]; answers: number[] | null; score: number | null };
export function Learn() {
  const { t, ai, me, locale, fail } = useApp();
  const router = useRouter(), id = useSearchParams().get('quiz');
  const q = useApi<{ subjects: any[]; recent: any[]; streak: number }>(id ? null : '/learn');
  const [f, set] = useState({ subject: 'Matemática', topic: '', level: 'basic' }), [busy, setBusy] = useState(false), [uploading, setUploading] = useState(false);
  const mats = useApi<any[]>(id ? null : '/learn/materials');
  const matFile = useRef<HTMLInputElement>(null);
  const [study, setStudy] = useState<any>(null);
  const [mq, setMq] = useState('');
  const searching = mq.trim().length >= 2;
  const found = useApi<any[]>(searching ? `/learn/materials/search?q=${encodeURIComponent(mq.trim())}` : null);
  if (id) return <QuizView id={id} />;
  const matList = searching ? (found.data ?? []) : (mats.data ?? []);
  return <><div className="top"><h1>{t('learn_title')}</h1><Link className="btn slim" href="/cards"><GraduationCap size={16} />{t('cards_link')}</Link></div>
    <form className="pad stack" style={{ paddingTop: 0 }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { router.push(`/learn?quiz=${(await api<Quiz>('POST', '/learn/quizzes', f)).id}`); } catch (x) { fail(x); } finally { setBusy(false); } }}>
      <label className="field"><Req>{t('learn_topic')}</Req><input required minLength={2} maxLength={200} placeholder={t('learn_topic_ph')} value={f.topic} onChange={(e) => set({ ...f, topic: e.target.value })} /></label>
      <div className="row"><label className="field grow">{t('subject')}<select value={f.subject} onChange={(e) => set({ ...f, subject: e.target.value })}>{ACADEMIC.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map((x) => <option key={x} value={x}>{x}</option>)}</optgroup>)}</select></label>
        <label className="field grow">{t('level')}<select value={f.level} onChange={(e) => set({ ...f, level: e.target.value })}>{(['basic', 'intermediate', 'advanced'] as const).map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></label></div>
      {ai ? <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy || uploading} aria-busy={busy}>{t(busy ? 'making_quiz' : 'make_quiz')}</button> : <p className="note">{t('ai_off')}</p>}
    </form>
    <section className="pad rule stack">
      <div className="row wrap"><h2 style={{ flex: '1 1 auto' }}>{t('my_materials')}</h2>
        <input ref={matFile} type="file" hidden accept="image/jpeg,image/png,image/webp,.pdf,.txt,.md,.pptx,.docx,.odp,.odt,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.presentation,application/vnd.oasis.opendocument.text" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; setUploading(true); (async () => { try { const m = await api<any>('POST', `/learn/materials?subject=${encodeURIComponent(f.subject)}&title=${encodeURIComponent((x.name.replace(/\.[^.]+$/, '') || 'Material').slice(0, 120))}`, x); await mats.load(); if (ai) setStudy(m); } catch (err) { fail(err); } finally { setUploading(false); } })(); }} />
        <button type="button" className="btn slim" disabled={busy || uploading} aria-busy={uploading} onClick={() => matFile.current?.click()}><Plus size={16} />{t('upload_material')}</button>
      </div>
      <p className="note">{t('materials_help')}</p>
      {(mats.data?.length ?? 0) > 3 && <input type="search" placeholder={t('search_materials')} aria-label={t('search_materials')} value={mq} maxLength={100} onChange={(e) => setMq(e.target.value)} />}
      {matList.length ? <ul className="items">{matList.map((m) => <li key={m.id}><div className="row grow" style={{ gap: '.5rem', alignItems: 'center' }}><TopicOrb topic={m.subject} /><span className="grow">{m.title}<br /><span className="small mute">{m.subject}</span></span>{ai && <button type="button" className="btn slim" disabled={busy || uploading} onClick={() => setStudy(m)}>{t('study_this')}</button>}<button type="button" className="icon" aria-label={t('del_material')} title={t('del_material')} onClick={async () => { try { await api('DELETE', `/learn/materials/${m.id}`); await mats.load(); if (searching) await found.load(); } catch (err) { fail(err); } }}><Trash2 size={18} /></button></div></li>)}</ul> : <p className="mute">{searching ? t('no_results') : t('no_materials')}</p>}
    </section>
    <Load q={q}>{(d) => <><section className="pad rule stack"><div className="row"><h2 className="grow">{t('progress')}</h2>{d.streak > 0 && <span><strong>{d.streak}</strong> {t('streak')}</span>}</div>
      {d.subjects.length ? d.subjects.map((s) => <div key={s.subject}><div className="row small"><TopicOrb topic={s.subject} /><strong className="grow">{known(s.subject) ? t(`t_${s.subject}` as Key) : s.subject}</strong><span className="mute">{t('average')} {s.average}%</span></div><div className="meter" style={{ '--c': topicColor(s.subject), marginTop: '.4rem' } as any}><i style={{ width: `${s.average}%` }} /></div></div>) : <p className="mute">{t('no_progress')}</p>}</section>
      {!!d.recent.length && <section className="rule"><h2 className="pad" style={{ paddingBottom: '.5rem' }}>{t('recent_quizzes')}</h2><ul className="items">{d.recent.map((r) => <li key={r.id}><button onClick={() => router.push(`/learn?quiz=${r.id}`)}><TopicOrb topic={r.subject} /><span className="grow">{r.topic}<br /><span className="small mute">{t(r.level as Key)}, {ago(r.created_at, locale)}</span></span><strong>{r.score === null ? <span className="mute small">{t('pending')}</span> : `${r.score}%`}</strong></button></li>)}</ul></section>}</>}</Load>
    {study && <StudyDialog mat={study} level={f.level} onClose={() => setStudy(null)} />}</>;
}
/** Asks how to study an uploaded material — key points, or key points with an explanation — and whether to also make a test. */
function StudyDialog({ mat, level, onClose }: { mat: any; level: string; onClose(): void }) {
  const { t, fail, toast } = useApp();
  const saved = useSaved();
  const router = useRouter();
  const [mode, setMode] = useState<'guide' | 'detailed' | 'points'>('guide');
  const [withTest, setWithTest] = useState(false), [busy, setBusy] = useState(false);
  const [sum, setSum] = useState<null | { points: { point: string; detail?: string }[] }>(null);
  const [guide, setGuide] = useState<null | { overview: string; points: { point: string; detail: string; extra?: string }[] }>(null);
  const [quizId, setQuizId] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    try {
      if (mode === 'guide') setGuide(await api<any>('POST', '/learn/guide', { material_id: mat.id }));
      else setSum(await api<any>('POST', '/learn/summary', { material_id: mat.id, mode }));
      setQuizId(withTest ? (await api<Quiz>('POST', '/learn/quizzes', { subject: mat.subject, topic: mat.title, level, material_id: mat.id })).id : null);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const test = quizId && <button className="btn main" style={{ justifySelf: 'start' }} onClick={() => { onClose(); router.push(`/learn?quiz=${quizId}`); }}>{t('open_test')}</button>;
  return <Dialog title={mat.title} onClose={onClose}>
    {guide ? <div className="stack">
      <div className="row" style={{ alignItems: 'center' }}><h3 className="grow" style={{ margin: 0 }}>{t('study_guide')}</h3>
        <button className="btn slim" aria-pressed={saved.has('guide', mat.id)} onClick={async () => { if (saved.has('guide', mat.id)) { await removeOffline('guide', mat.id); saved.refresh(); } else { await saveOffline('guide', mat.id, mat.title, { title: mat.title, overview: guide.overview, points: guide.points }); saved.refresh(); toast(t('offline_saved')); } }}>{saved.has('guide', mat.id) ? <><Check size={14} /> {t('offline_saved_short')}</> : <><Download size={14} /> {t('save_offline')}</>}</button></div>
      <p className="small mute" style={{ margin: 0 }}>📘 {t('guide_note')}</p>
      {guide.overview && <Markdown text={guide.overview} />}
      <ol className="stack" style={{ paddingInlineStart: '1.2rem', gap: '1rem' }}>{guide.points.map((pt, i) => <li key={i} className="stack" style={{ gap: '.45rem' }}>
        <Markdown text={`**${pt.point}**\n\n${pt.detail}`} />
        {pt.extra && <div className="guide-extra"><span className="guide-tag">✨ {t('ai_expanded')}</span><Markdown text={pt.extra} /></div>}
      </li>)}</ol>
      {test}
    </div> : sum ? <div className="stack">
      <h3 style={{ margin: 0 }}>{t('key_points')}</h3>
      <ol className="stack" style={{ paddingInlineStart: '1.2rem', gap: '.7rem' }}>{sum.points.map((pt, i) => <li key={i}><Markdown text={pt.detail ? `**${pt.point}**\n\n${pt.detail}` : `**${pt.point}**`} /></li>)}</ol>
      {test}
    </div> : <div className="stack">
      <p>{t('study_q')}</p>
      <label className="check"><input type="radio" name="study_mode" checked={mode === 'guide'} onChange={() => setMode('guide')} /><span>{t('study_guide_opt')}</span></label>
      <label className="check"><input type="radio" name="study_mode" checked={mode === 'detailed'} onChange={() => setMode('detailed')} /><span>{t('summary_detailed')}</span></label>
      <label className="check"><input type="radio" name="study_mode" checked={mode === 'points'} onChange={() => setMode('points')} /><span>{t('summary_points')}</span></label>
      <label className="check"><input type="checkbox" checked={withTest} onChange={(e) => setWithTest(e.target.checked)} /><span>{t('also_test')}</span></label>
      <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy} aria-busy={busy} onClick={go}>{t(busy ? 'making_summary' : 'start')}</button>
    </div>}
  </Dialog>;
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
