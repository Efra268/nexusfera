'use client';
import { ArrowLeft, FileDown, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Markdown } from '@/components/Markdown';
import { Load } from '@/components/ui';
import { ApiError, api, useApi, useApp } from '@/lib/client';
import { download } from '@/lib/export';
import { errorText } from '@/lib/i18n';

type Talk = {
  id: string; title: string;
  data: { minutes: number; slides: { title: string; bullets: string[]; script: string; minutes: number }[] };
  result: { qa: { question: string; answer: string; score: number | null; feedback: string; better: string }[] } | null;
};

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

/** Presentations: a script timed to the minute, then a mock jury. */
export function Talks({ stage }: { stage: 'school' | 'highschool' | 'university' }) {
  const { t, me } = useApp(), { busy, run } = useRun();
  const [open, setOpen] = useState<string | null>(null);
  const list = useApi<{ id: string; title: string; created_at: string }[]>('/academic/sessions?kind=talk', { cache: true });
  const reports = useApi<{ id: string; title: string; written: number }[]>('/academic/reports');
  const materials = useApi<{ id: string; title: string }[]>('/learn/materials');
  if (open) return <div className="stack pad">
    <button className="btn slim" style={{ justifySelf: 'start' }} onClick={() => { setOpen(null); list.load(); }}><ArrowLeft size={14} /> {t('back')}</button>
    <TalkView id={open} />
  </div>;
  const create = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const [kind, id] = v.source.split(':');
    run(async () => setOpen((await api<Talk>('POST', '/academic/talks', { [kind === 'r' ? 'report_id' : 'material_id']: id, minutes: Number(v.minutes), stage })).id));
  };
  const written = (reports.data ?? []).filter((r) => r.written);
  const empty = reports.data && materials.data && !written.length && !materials.data.length;
  return <div className="stack pad">
    <form className="stack" onSubmit={create}>
      <label className="field">{t('tk_source')}<select name="source" required defaultValue=""><option value="" disabled>—</option>
        {written.map((r) => <option key={r.id} value={`r:${r.id}`}>{r.title}</option>)}
        {materials.data?.map((m) => <option key={m.id} value={`m:${m.id}`}>{m.title}</option>)}</select></label>
      {empty && <p className="note small">{t('e_talk_source')}</p>}
      <label className="field">{t('tk_minutes')}<input type="number" name="minutes" min={3} max={45} defaultValue={10} required /></label>
      <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy || !!empty}>{busy ? t('ac_working') : t('tk_create')}</button>
    </form>
    <Load q={list}>{(rows) => <ul className="items">{rows.map((r) => <li key={r.id}><button className="btn grow" style={{ textAlign: 'start' }} onClick={() => setOpen(r.id)}><span>{r.title}<br /><span className="small mute">{new Date(r.created_at).toLocaleDateString(me.locale)}</span></span></button>
      <button className="btn slim" aria-label={t('delete')} onClick={() => { if (confirm(`${t('delete')}: ${r.title}?`)) run(async () => { await api('DELETE', `/academic/sessions/${r.id}`); list.load(); }); }}><Trash2 size={14} /></button></li>)}</ul>}</Load>
  </div>;
}

function TalkView({ id }: { id: string }) {
  const q = useApi<Talk>(`/academic/talks/${id}`);
  return <Load q={q}>{(d) => <TalkBody d={d} set={q.set} />}</Load>;
}
function TalkBody({ d, set }: { d: Talk; set(d: Talk): void }) {
  const { t } = useApp(), { busy, run } = useRun();
  const [answer, setAnswer] = useState('');
  const qa = d.result?.qa ?? [], pending = qa.find((x) => x.score === null);
  const text = () => [`# ${d.title} (${d.data.minutes} min)`, ...d.data.slides.map((s, n) => `## ${n + 1}. ${s.title} — ${s.minutes} min\n\n${s.bullets.map((b) => `- ${b}`).join('\n')}\n\n${s.script}`)].join('\n\n') + '\n';
  return <div className="stack">
    <h2>{d.title}</h2>
    <p className="small mute">{d.data.minutes} min · {d.data.slides.length}</p>
    <button className="btn slim" style={{ justifySelf: 'start' }} onClick={() => download('nexusfera-exposicion.md', text(), 'text/markdown;charset=utf-8')}><FileDown size={14} /> Markdown</button>
    {d.data.slides.map((s, n) => <section key={n} className="inner stack" style={{ gap: '.4rem' }}>
      <div className="row"><h3 className="grow">{n + 1}. {s.title}</h3><span className="chip slim">{s.minutes} min</span></div>
      <ul>{s.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
      <details><summary>{t('tk_script')}</summary><Markdown text={s.script} /></details>
    </section>)}
    <h3>{t('tk_jury')}</h3>
    {qa.map((x, n) => <section key={n} className="inner stack" style={{ gap: '.4rem' }}>
      <strong>{n + 1}. {x.question}</strong>
      {x.score !== null && <><p className="small mute" style={{ whiteSpace: 'pre-wrap' }}>{x.answer}</p><p><strong>{t('ac_score')}: {x.score}/10</strong></p><Markdown text={x.feedback} />
        {x.better && <details><summary>{t('tk_better')}</summary><Markdown text={x.better} /></details>}</>}
    </section>)}
    {pending ? <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { set(await api('POST', `/academic/talks/${d.id}/answer`, { answer })); setAnswer(''); }); }}>
      <label className="field">{t('ac_your_answer')}<textarea rows={5} required maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
      <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy || !answer.trim()}>{busy ? t('ac_working') : t('tk_answer')}</button>
    </form> : qa.length < 8 && <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => run(async () => set(await api('POST', `/academic/talks/${d.id}/question`)))}>{busy ? t('ac_working') : t('tk_ask')}</button>}
  </div>;
}
