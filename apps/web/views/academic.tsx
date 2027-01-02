'use client';
import dynamic from 'next/dynamic';
import { ArrowLeft, Check, FileDown, Lightbulb, Plus, Printer, Trash2 } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Markdown } from '@/components/Markdown';
import { Load } from '@/components/ui';
import { ApiError, api, useApi, useApp } from '@/lib/client';
import { download } from '@/lib/export';
import { dirOf, errorText, type Key, type Locale } from '@/lib/i18n';
import { apa, compileReport, type ReportSource } from '@/lib/report';
// Presentations load only when their tab is opened.
const Talks = dynamic(() => import('./talks').then((m) => m.Talks), { ssr: false, loading: () => <div className="pad mute small">…</div> });

type Tab = 'reports' | 'exam' | 'lab' | 'task' | 'talk';
const TABS: [Tab, Key][] = [['reports', 'ac_reports'], ['exam', 'ac_exam'], ['lab', 'ac_lab'], ['task', 'ac_tutor'], ['talk', 'tk_tab']];

type Stage = 'school' | 'highschool' | 'university';
const STAGES: [Stage, Key][] = [['school', 'ac_school'], ['highschool', 'ac_highschool'], ['university', 'ac_university']];
const StageContext = createContext<Stage>('university');

/** The files the teacher handed out: uploaded as study materials, their ids guide what gets written. */
function useAttach() {
  const { t } = useApp();
  const [files, setFiles] = useState<File[]>([]);
  const upload = async () => {
    if (!files.length) return undefined;
    const ids: string[] = [];
    for (const f of files) ids.push((await api<{ id: string }>('POST', `/learn/materials?${new URLSearchParams({ subject: t('ac_title').slice(0, 60), title: f.name.slice(0, 120) })}`, f)).id);
    return ids;
  };
  const input = <label className="field">{t('ac_files')}<small className="mute">{t('ac_files_hint')}</small>
    <input type="file" multiple accept=".pdf,.docx,.pptx,.odt,.odp,.txt,.md,image/jpeg,image/png,image/webp" onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 5))} /></label>;
  return { input, upload };
}

/** Asistencia académica: long reports, exam drills, lab templates and a tutor. All AI work spends the Learn pool. */
export function AcademicHelp() {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>('reports');
  const [open, setOpen] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('university');
  useEffect(() => { const s = localStorage.getItem('nx_stage') as Stage | null; if (s && STAGES.some(([k]) => k === s)) setStage(s); }, []);
  const pick = (s: Stage) => { setStage(s); localStorage.setItem('nx_stage', s); };
  const go = (k: Tab) => { setTab(k); setOpen(null); };
  return <>
    <div className="pad" style={{ paddingBottom: '.4rem' }}><h1>{t('ac_title')}</h1><p className="mute small">{t('ac_honesty')}</p>
      <div className="chips" role="radiogroup" aria-label={t('ac_stage')}>{STAGES.map(([k, l]) => <label key={k} className="chip"><input type="radio" name="stage" checked={stage === k} onChange={() => pick(k)} />{t(l)}</label>)}</div></div>
    <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => go(k)}>{t(l)}</button>)}</div>
    {open && <div className="pad" style={{ paddingBlock: '.6rem 0' }}><button className="btn slim" onClick={() => setOpen(null)}><ArrowLeft size={14} /> {t('back')}</button></div>}
    <StageContext.Provider value={stage}>
    {tab === 'talk' ? <Talks stage={stage} /> : tab === 'reports' ? (open ? <Report id={open} /> : <Reports open={setOpen} />)
      : tab === 'exam' ? (open ? <Exam id={open} /> : <Sessions kind="exam" open={setOpen}><NewExam open={setOpen} /></Sessions>)
      : tab === 'lab' ? (open ? <Lab id={open} /> : <Sessions kind="lab" open={setOpen}><NewLab open={setOpen} /></Sessions>)
      : (open ? <Task id={open} /> : <Sessions kind="task" open={setOpen}><NewTask open={setOpen} /></Sessions>)}
    </StageContext.Provider>
  </>;
}

/** Runs one request at a time and shows its error as a message. */
function useRun() {
  const { t, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); }
    catch (e) { toast(errorText(t, e instanceof ApiError ? e.code : 'server')); }
    finally { setBusy(false); }
  };
  return { busy, run };
}
const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

function Item({ title, meta, onOpen, onDelete }: { title: string; meta: string; onOpen(): void; onDelete(): void }) {
  const { t } = useApp();
  return <li><button className="btn grow" style={{ textAlign: 'start' }} onClick={onOpen}><span>{title}<br /><span className="small mute">{meta}</span></span></button>
    <button className="btn slim" aria-label={t('delete')} title={t('delete')} onClick={() => { if (confirm(`${t('delete')}: ${title}?`)) onDelete(); }}><Trash2 size={14} /></button></li>;
}

// ── Reports ────────────────────────────────────────────────────────────────────
type ReportData = {
  report: { id: string; title: string; search_status: string; locale: Locale };
  sections: { id: string; heading: string; brief: string; content: string }[];
  sources: ReportSource[];
};

function Reports({ open }: { open(id: string): void }) {
  const { t } = useApp(), list = useApi<{ id: string; title: string; sections: number; written: number }[]>('/academic/reports'), { busy, run } = useRun(), stage = useContext(StageContext), attach = useAttach();
  return <div className="pad stack">
    <form className="stack" onSubmit={(e) => { const v = values(e); run(async () => open((await api<ReportData>('POST', '/academic/reports', { stage, material_ids: await attach.upload(), topic: v.topic, instructions: v.instructions || undefined, sections: Number(v.sections), research: v.research === 'on' })).report.id)); }}>
      <label className="field">{t('ac_topic')}<input name="topic" required minLength={3} maxLength={400} /></label>
      <label className="field">{t('ac_instructions')}<textarea name="instructions" rows={3} maxLength={3000} /></label>
      {attach.input}
      <label className="field">{t('ac_sections')}<select name="sections" defaultValue="6">{[3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}</select></label>
      <label className="check"><input type="checkbox" name="research" defaultChecked /><span>{t('ac_research')}</span></label>
      <button className="btn main" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? t('ac_working') : t('ac_create')}</button>
    </form>
    <Load q={list}>{(rows) => <ul className="items">{rows.map((r) => <Item key={r.id} title={r.title} meta={`${r.written}/${r.sections}`} onOpen={() => open(r.id)} onDelete={() => run(async () => { await api('DELETE', `/academic/reports/${r.id}`); list.load(); })} />)}</ul>}</Load>
  </div>;
}

function Report({ id }: { id: string }) {
  const q = useApi<ReportData>(`/academic/reports/${id}`);
  return <Load q={q}>{(d) => <ReportBody d={d} set={q.set} />}</Load>;
}
const SEARCH_NOTE: Record<string, Key> = { fallback: 'ac_search_fallback', unavailable: 'ac_search_unavailable', off: 'ac_search_off' };

function ReportBody({ d, set }: { d: ReportData; set(d: ReportData): void }) {
  const { t } = useApp(), { busy, run } = useRun();
  const [outline, setOutline] = useState<{ id?: string; heading: string; brief: string }[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const lang = d.report.locale, id = d.report.id;
  const doc = compileReport(d.report.title, d.sections, d.sources, lang, { references: t('ac_references'), toConfirm: t('ac_to_confirm') });
  const written = d.sections.some((s) => s.content);
  const html = async () => {
    const [{ renderToStaticMarkup }, { default: ReactMarkdown }, { default: remarkGfm }] = await Promise.all([import('react-dom/server'), import('react-markdown'), import('remark-gfm')]);
    return `<!doctype html><html lang="${lang}" dir="${dirOf(lang)}"><head><meta charset="utf-8"><title>${d.report.title.replace(/[<&]/g, ' ')}</title><style>body{font:12pt/1.8 'Times New Roman',serif;max-width:46rem;margin:2rem auto;padding:0 1rem}h1,h2{line-height:1.3}table{border-collapse:collapse}td,th{border:1px solid #999;padding:.2rem .5rem}</style></head><body>${renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']}>{doc}</ReactMarkdown>)}</body></html>`;
  };
  // The window opens right away (still inside the click), then receives the page.
  const print = async () => { const w = window.open('', '_blank'); if (!w) return; w.document.write(await html()); w.document.close(); w.focus(); w.print(); };

  return <div className="pad stack">
    <h2>{d.report.title}</h2>
    {SEARCH_NOTE[d.report.search_status] && <p className="note">{t(SEARCH_NOTE[d.report.search_status])}</p>}

    {outline ? <div className="stack">
      {outline.map((s, n) => <div key={s.id ?? n} className="row"><input className="grow" aria-label={t('ac_heading')} value={s.heading} maxLength={160} onChange={(e) => setOutline(outline.map((x, i) => (i === n ? { ...x, heading: e.target.value } : x)))} />
        <button className="btn slim" aria-label={t('delete')} onClick={() => setOutline(outline.filter((_, i) => i !== n))}><Trash2 size={14} /></button></div>)}
      <div className="row wrap">
        {outline.length < 12 && <button className="btn slim" onClick={() => setOutline([...outline, { heading: '', brief: '' }])}><Plus size={14} /> {t('ac_add_section')}</button>}
        <button className="btn main" disabled={busy || !outline.some((s) => s.heading.trim())} onClick={() => run(async () => { set(await api('PUT', `/academic/reports/${id}/outline`, { sections: outline.filter((s) => s.heading.trim()) })); setOutline(null); })}>{t('ac_save_outline')}</button>
      </div>
    </div> : <>
      <button className="btn slim" style={{ justifySelf: 'start' }} onClick={() => setOutline(d.sections.map(({ id, heading, brief }) => ({ id, heading, brief })))}>{t('ac_edit_outline')}</button>
      {d.sections.map((s) => <section key={s.id} className="inner stack">
        <h3>{s.heading}</h3>
        {s.brief && !s.content && <p className="mute small">{s.brief}</p>}
        {s.content && <details><summary>{t('ac_document')}</summary><Markdown text={s.content.replace(/\[\?\]/g, `\\[${t('ac_to_confirm')}\\]`)} /></details>}
        <label className="field">{t('ac_notes')}<textarea rows={2} maxLength={2000} value={notes[s.id] ?? ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} /></label>
        <button className="btn" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => run(async () => set(await api('POST', `/academic/reports/${id}/write`, { sectionId: s.id, notes: notes[s.id] || undefined })))}>{busy ? t('ac_working') : t(s.content ? 'ac_rewrite' : 'ac_write')}</button>
      </section>)}
    </>}

    {d.sources.length > 0 && <section className="stack"><h3>{t('ac_sources')}</h3><p className="mute small">{t('ac_verified_hint')}</p>
      <ul className="small" style={{ paddingInlineStart: '1.1rem' }}>{d.sources.map((s) => <li key={s.ref} style={{ overflowWrap: 'anywhere' }}><strong>[{s.ref}] {s.verified ? <><Check size={13} aria-hidden /> {t('ac_verified')}</> : t('ac_to_confirm')}</strong> · <Markdown text={apa(s, lang).reference} /></li>)}</ul></section>}

    {written && <section className="stack"><h3>{t('ac_document')}</h3>
      <div className="row wrap">
        <button className="btn slim" onClick={() => download('nexusfera-report.md', doc, 'text/markdown;charset=utf-8')}><FileDown size={14} /> Markdown</button>
        <button className="btn slim" onClick={async () => download('nexusfera-report.doc', await html(), 'application/msword')}><FileDown size={14} /> Word</button>
        <button className="btn slim" onClick={print}><Printer size={14} /> {t('ac_print')}</button>
      </div>
      <div className="inner" dir={dirOf(lang)} lang={lang}><Markdown text={doc} /></div></section>}
  </div>;
}

// ── Exam drills, labs, tutor ───────────────────────────────────────────────────
function Sessions({ kind, open, children }: { kind: 'exam' | 'lab' | 'task'; open(id: string): void; children: ReactNode }) {
  const { me } = useApp(), list = useApi<{ id: string; title: string; created_at: string; done: boolean }[]>(`/academic/sessions?kind=${kind}`), { run } = useRun();
  return <div className="pad stack">{children}
    <Load q={list}>{(rows) => <ul className="items">{rows.map((r) => <Item key={r.id} title={r.title} meta={`${new Date(r.created_at).toLocaleDateString(me.locale)}${r.done ? ' ✓' : ''}`} onOpen={() => open(r.id)} onDelete={() => run(async () => { await api('DELETE', `/academic/sessions/${r.id}`); list.load(); })} />)}</ul>}</Load>
  </div>;
}

function NewExam({ open }: { open(id: string): void }) {
  const { t } = useApp(), { busy, run } = useRun(), stage = useContext(StageContext), attach = useAttach();
  return <form className="stack" onSubmit={(e) => { const v = values(e); run(async () => open((await api('POST', '/academic/exams', { stage, material_ids: await attach.upload(), subject: v.subject, topic: v.topic, level: v.level })).id)); }}>
    <label className="field">{t('subject')}<input name="subject" required minLength={2} maxLength={60} /></label>
    <label className="field">{t('topic')}<input name="topic" required minLength={2} maxLength={200} /></label>
    <label className="field">{t('level')}<select name="level" defaultValue="intermediate">{(['basic', 'intermediate', 'advanced'] as const).map((l) => <option key={l} value={l}>{t(l)}</option>)}</select></label>
    {attach.input}
    <button className="btn main" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? t('ac_working') : t('ac_new_exam')}</button>
  </form>;
}

function Exam({ id }: { id: string }) {
  const q = useApi<any>(`/academic/exams/${id}`);
  return <Load q={q}>{(d) => <ExamBody d={d} set={q.set} />}</Load>;
}
function ExamBody({ d, set }: { d: any; set(d: any): void }) {
  const { t } = useApp(), { busy, run } = useRun();
  const [mcq, setMcq] = useState<number[]>(() => d.data.mcq.map(() => -1));
  const [open, setOpen] = useState<string[]>(() => d.data.open.map(() => ''));
  const r = d.result;
  return <div className="pad stack">
    <h2>{d.title}</h2>
    {r && <p role="status"><strong style={{ fontSize: '1.4rem' }}>{t('ac_score')}: {r.percent}%</strong></p>}
    {d.data.mcq.map((m: any, n: number) => <fieldset key={n} className="inner stack" style={{ border: 0, gap: '.4rem' }}>
      <legend><Markdown text={`**${n + 1}.** ${m.question}`} /></legend>
      {m.options.map((o: string, i: number) => <label key={i} className="check"><input type="radio" name={`q${n}`} disabled={!!r} checked={(r ? r.mcq[n].chosen : mcq[n]) === i} onChange={() => setMcq(mcq.map((x, k) => (k === n ? i : x)))} />
        <span><Markdown text={o} />{r && i === m.answer && <strong>✓ {t('ac_correct')}</strong>}{r && i === r.mcq[n].chosen && i !== m.answer && <strong className="bad">✗</strong>}</span></label>)}
      {r && <div className="small"><Markdown text={m.explanation} /></div>}
    </fieldset>)}
    {d.data.open.map((o: any, n: number) => <section key={n} className="inner stack">
      <h3>{t(o.type === 'case' ? 'ac_case' : 'ac_development')}</h3><Markdown text={o.prompt} />
      <label className="field">{t('ac_your_answer')}<textarea rows={6} maxLength={6000} readOnly={!!r} value={r ? r.open[n].answer : open[n]} onChange={(e) => setOpen(open.map((x, k) => (k === n ? e.target.value : x)))} /></label>
      {r && <><p><strong>{t('ac_score')}: {r.open[n].score}/10</strong></p>{r.open[n].feedback && <Markdown text={r.open[n].feedback} />}
        {r.open[n].missing?.length > 0 && <><strong>{t('ac_missing')}</strong><ul>{r.open[n].missing.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></>}
        <details><summary>{t('ac_model_answer')}</summary><Markdown text={o.model_answer} /></details></>}
    </section>)}
    {!r && <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => run(async () => set(await api('POST', `/academic/exams/${d.id}`, { mcq, open })))}>{busy ? t('ac_working') : t('ac_submit')}</button>}
  </div>;
}

function NewLab({ open }: { open(id: string): void }) {
  const { t } = useApp(), { busy, run } = useRun(), stage = useContext(StageContext), attach = useAttach();
  return <form className="stack" onSubmit={(e) => { const v = values(e); run(async () => open((await api('POST', '/academic/labs', { stage, material_ids: await attach.upload(), subject: v.subject, topic: v.topic, instructions: v.instructions || undefined })).id)); }}>
    <label className="field">{t('subject')}<input name="subject" required minLength={2} maxLength={60} /></label>
    <label className="field">{t('ac_practice')}<input name="topic" required minLength={2} maxLength={300} /></label>
    <label className="field">{t('ac_instructions')}<textarea name="instructions" rows={3} maxLength={3000} /></label>
    {attach.input}
    <button className="btn main" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? t('ac_working') : t('ac_new_lab')}</button>
  </form>;
}

function Lab({ id }: { id: string }) {
  const q = useApi<any>(`/academic/labs/${id}`);
  return <Load q={q}>{(d) => <LabBody d={d} />}</Load>;
}
function LabBody({ d }: { d: any }) {
  const { t, toast } = useApp(), { busy, run } = useRun(), lab = d.data;
  const [checked, setChecked] = useState<number[]>(d.result?.checked ?? []);
  const [readings, setReadings] = useState<string>(d.result?.readings ?? '');
  const [conclusions, setConclusions] = useState<string>(d.result?.conclusions ?? '');
  const list = (items: string[]) => items.map((x) => `- ${x}`).join('\n');
  const text = () => [`# ${lab.title}`, `## ${t('ac_objective')}`, lab.objective, `## ${t('ac_equipment')}`, list(lab.materials), `## ${t('ac_procedure')}`, lab.procedure.map((x: string, n: number) => `${n + 1}. ${x}`).join('\n'),
    `## ${t('ac_variables')}`, list(lab.variables.map((v: any) => `${v.symbol} — ${v.name} (${v.unit}) ${v.role}`)), `## ${t('ac_calculations')}`, list(lab.calculations.map((c: any) => `${c.name}: ${c.formula}. ${c.explanation}`)),
    `## ${t('ac_readings')}`, readings, `## ${t('ac_conclusions')}`, list(lab.conclusions), conclusions, `## ${t('ac_checklist')}`, lab.checklist.map((x: string, n: number) => `- [${checked.includes(n) ? 'x' : ' '}] ${x}`).join('\n')].join('\n\n') + '\n';
  return <div className="pad stack">
    <h2>{lab.title}</h2>
    <h3>{t('ac_objective')}</h3><Markdown text={lab.objective} />
    {lab.materials.length > 0 && <><h3>{t('ac_equipment')}</h3><Markdown text={list(lab.materials)} /></>}
    <h3>{t('ac_procedure')}</h3><Markdown text={lab.procedure.map((x: string, n: number) => `${n + 1}. ${x}`).join('\n')} />
    {lab.variables.length > 0 && <><h3>{t('ac_variables')}</h3><Markdown text={list(lab.variables.map((v: any) => `**${v.symbol}** ${v.name}${v.unit ? ` (${v.unit})` : ''}${v.role ? ` · ${v.role}` : ''}`))} /></>}
    {lab.calculations.length > 0 && <><h3>{t('ac_calculations')}</h3><Markdown text={list(lab.calculations.map((c: any) => `**${c.name}:** ${c.formula} — ${c.explanation}`))} /></>}
    <label className="field">{t('ac_readings')}<textarea rows={5} maxLength={8000} value={readings} onChange={(e) => setReadings(e.target.value)} /></label>
    <h3>{t('ac_conclusions')}</h3><Markdown text={list(lab.conclusions)} />
    <label className="field">{t('ac_conclusions')}<textarea rows={5} maxLength={8000} value={conclusions} onChange={(e) => setConclusions(e.target.value)} /></label>
    <h3>{t('ac_checklist')}</h3>
    {lab.checklist.map((x: string, n: number) => <label key={n} className="check"><input type="checkbox" checked={checked.includes(n)} onChange={(e) => setChecked(e.target.checked ? [...checked, n] : checked.filter((k) => k !== n))} /><span>{x}</span></label>)}
    <div className="row wrap">
      <button className="btn main" disabled={busy} onClick={() => run(async () => { await api('PUT', `/academic/labs/${d.id}`, { checked, readings, conclusions }); toast(t('changes_saved')); })}>{t('save')}</button>
      <button className="btn slim" onClick={() => download('nexusfera-lab.md', text(), 'text/markdown;charset=utf-8')}><FileDown size={14} /> Markdown</button>
    </div>
  </div>;
}

function NewTask({ open }: { open(id: string): void }) {
  const { t } = useApp(), { busy, run } = useRun(), stage = useContext(StageContext), attach = useAttach();
  return <form className="stack" onSubmit={(e) => { const v = values(e); run(async () => open((await api('POST', '/academic/tasks', { stage, material_ids: await attach.upload(), statement: v.statement, subject: v.subject || undefined })).id)); }}>
    <label className="field">{t('subject')}<input name="subject" maxLength={60} /></label>
    <label className="field">{t('ac_statement')}<textarea name="statement" required minLength={5} maxLength={6000} rows={5} /></label>
    {attach.input}
    <button className="btn main" disabled={busy} style={{ justifySelf: 'start' }}>{t('ac_start')}</button>
  </form>;
}

function Task({ id }: { id: string }) {
  const q = useApi<any>(`/academic/tasks/${id}`);
  return <Load q={q}>{(d) => <TaskBody d={d} set={q.set} />}</Load>;
}
function TaskBody({ d, set }: { d: any; set(d: any): void }) {
  const { t } = useApp(), { busy, run } = useRun();
  const [answer, setAnswer] = useState('');
  const x = d.data, post = (path: string, body?: unknown) => run(async () => set(await api('POST', `/academic/tasks/${d.id}/${path}`, body)));
  return <div className="pad stack">
    <div className="inner"><Markdown text={x.statement} /></div>
    {x.hints.map((h: string, n: number) => <div key={n} className="inner"><Lightbulb size={15} aria-hidden /> <Markdown text={h} /></div>)}
    {x.checks.map((c: any, n: number) => <div key={n} className="inner stack" style={{ gap: '.3rem' }}><span className="small mute">{c.answer}</span><strong>{c.correct ? `✓ ${t('ac_correct')}` : t('ac_incorrect')}</strong><Markdown text={c.feedback} /></div>)}
    {x.solution && <div className="inner"><Markdown text={x.solution} /></div>}
    <label className="field">{t('ac_your_answer')}<textarea rows={4} maxLength={6000} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
    <div className="row wrap">
      <button className="btn main" disabled={busy || !answer.trim()} onClick={() => post('check', { answer })}>{busy ? t('ac_working') : t('ac_check')}</button>
      {x.hints.length < 3 && <button className="btn" disabled={busy} onClick={() => post('hint')}><Lightbulb size={15} /> {t('ac_hint')} ({x.hints.length}/3)</button>}
      {!x.solution && (x.checks.length > 0 || x.hints.length >= 3) && <button className="btn" disabled={busy} onClick={() => post('solution')}>{t('ac_solution')}</button>}
    </div>
  </div>;
}
