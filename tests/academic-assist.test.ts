import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { resetCooldowns, tuning } from '@nexusfera/core/model-router/router';
import { retrieveSources } from '@nexusfera/core/model-router/research';
import { setSetting } from '@nexusfera/core/model-router/config';
import { checkCitations } from '@nexusfera/modules/education/academic';
import { apa, compileReport, type ReportSource } from '../apps/web/lib/report';
import { fakeAi, minorBirthdate, person } from './helpers';

// The fake model answers by looking at what it is asked to do.
const reply = (body: any) => {
  const sys: string = body.messages[0].content;
  if (sys.includes('You plan a long academic report')) return { text: JSON.stringify({ title: 'La fotosíntesis', sections: [{ heading: 'Introducción', brief: 'contexto' }, { heading: 'Fase luminosa', brief: 'detalle' }, { heading: 'Conclusiones', brief: 'cierre' }] }) };
  if (sys.includes('You write ONE section')) return { text: 'Las plantas fijan carbono [S1]. Algo sin respaldo [S9]. Otro dato (Inventado, 1999).\n===SUMMARY===\nRESUMEN-DE-ESTA-SECCION' };
  if (sys.includes('mock mid-term exam')) return { text: JSON.stringify({ mcq: [0, 1, 2].map((n) => ({ question: `P${n}`, options: ['a', 'b', 'c', 'd'], answer: 1, explanation: 'porque sí' })), open: [{ type: 'case', prompt: 'Caso', rubric: ['idea'], model_answer: 'MODELO' }] }) };
  if (sys.includes('You grade written exam answers')) return { text: JSON.stringify({ grades: [{ score: 5, feedback: 'a medias', missing: ['idea'] }] }) };
  if (sys.includes('lab report TEMPLATE')) return { text: JSON.stringify({ title: 'Péndulo', objective: 'Medir g', procedure: ['Colgar'], conclusions: ['¿Qué observaste?'], checklist: ['Datos anotados'] }) };
  if (sys.includes('patient tutor')) return { text: 'Pista: ¿qué fórmula usarías?' };
  if (sys.includes("judge the student's answer")) return { text: JSON.stringify({ correct: false, feedback: 'revisa el signo' }) };
  return { text: 'Solución paso a paso' };
};

const WORK = { DOI: '10.1000/abc', title: ['Photosynthesis basics'], author: [{ family: 'García', given: 'Ana María' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['Plant Journal'], type: 'journal-article', volume: '4', page: '1-9' };
const realFetch = globalThis.fetch;
const outside: string[] = [];
let crossrefDown = false;
let ai: Awaited<ReturnType<typeof fakeAi>>;

beforeAll(async () => {
  tuning.backoffMs = 1;
  ai = await fakeAi(reply);
  process.env.OPENAI_API_KEY = 'test';
  process.env.OPENAI_BASE_URL = ai.url;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (url.includes('api.crossref.org') || url.includes('api.tavily.com')) {
      outside.push(url);
      if (url.includes('tavily')) return Response.json({ results: [{ url: 'https://www.example.org/x', title: 'Blog', content: 'texto' }] });
      return crossrefDown ? new Response('no', { status: 503 }) : Response.json({ message: { items: [WORK] } });
    }
    return realFetch(input, init);
  }) as typeof fetch;
});
afterEach(() => {
  delete process.env.SEARCH_PROVIDER; delete process.env.TAVILY_API_KEY;
  crossrefDown = false; outside.length = 0;
});
afterAll(async () => { globalThis.fetch = realFetch; ai.close(); await closeDb(); });

describe('citation checks', () => {
  const sources = [{ ref: 'S1', authors: ['García, Ana'], year: '2020' }];
  it('keeps real markers and flags invented ones', () => {
    expect(checkCitations('a [S1] b [S7] c [S1, S8]', sources)).toBe('a [S1] b [?] c [S1][?]');
  });
  it('flags a hand-written author-year nobody retrieved, and leaves a listed one alone', () => {
    expect(checkCitations('x (García, 2020) y (Pérez, 2018, p. 4).', sources)).toBe('x (García, 2020) y (Pérez, 2018, p. 4) [?].');
  });
  it('compiles APA 7 with the "to be confirmed" mark in the text and in the references', () => {
    const base = { type: 'journal', title: 'T', authors: ['García, Ana'], year: '2020', container: 'J', publisher: '', volume: '4', issue: '', pages: '1-9', doi: '10.1000/abc', url: '' } as const;
    const good: ReportSource = { ...base, authors: ['García, Ana'], ref: 'S1', verified: true };
    const web: ReportSource = { ...base, type: 'web', title: 'Blog', authors: [], year: '', doi: '', url: 'https://example.org', ref: 'S2', verified: false };
    const unused: ReportSource = { ...good, ref: 'S3', title: 'No citada' };
    const doc = compileReport('Título', [{ heading: 'Uno', content: 'Dato [S1]. Otro [S2]. Sin fuente [?].' }, { heading: 'Vacía', content: '' }], [good, web, unused], 'es', { references: 'Referencias', toConfirm: 'por confirmar' });
    expect(doc).toContain('(García, 2020)');
    expect(doc).toContain('Sin fuente [por confirmar]');
    expect(doc.match(/\[por confirmar\]/g)).toHaveLength(3); // S2 in text, S2 in the list, and the bare [?]
    expect(doc).toContain('## Referencias');
    expect(doc).toContain('https://doi.org/10.1000/abc');
    expect(doc).not.toContain('No citada');
    expect(doc).not.toContain('## Vacía');
    expect(apa(good, 'es').reference).toMatch(/^García, A\. \(2020\)/);
  });
});

describe('source retrieval', () => {
  it('uses Crossref without any key and marks its DOI records verified', async () => {
    const r = await retrieveSources('fotosíntesis');
    expect(r.status).toBe('ok');
    expect(r.sources[0]).toMatchObject({ doi: '10.1000/abc', verified: true });
  });
  it('falls back to Crossref when the web provider has no key', async () => {
    process.env.SEARCH_PROVIDER = 'tavily';
    expect((await retrieveSources('x y')).status).toBe('fallback');
    expect(outside.some((u) => u.includes('tavily'))).toBe(false);
  });
  it('never verifies web results, and never sends a minor to open web search', async () => {
    process.env.SEARCH_PROVIDER = 'tavily'; process.env.TAVILY_API_KEY = 'k';
    expect((await retrieveSources('x y')).sources[0]).toMatchObject({ type: 'web', verified: false });
    outside.length = 0;
    await retrieveSources('x y', { minor: true });
    expect(outside.every((u) => u.includes('crossref'))).toBe(true);
  });
  it('degrades cleanly when the search is down or turned off', async () => {
    crossrefDown = true;
    expect(await retrieveSources('x y')).toEqual({ sources: [], status: 'unavailable' });
    process.env.SEARCH_PROVIDER = 'off'; outside.length = 0;
    expect(await retrieveSources('x y')).toEqual({ sources: [], status: 'off' });
    expect(outside).toHaveLength(0);
  });
});

describe('long report pipeline', () => {
  it('outlines, writes section by section with memory, and flags bad citations', async () => {
    const u = await person(), other = await person();
    const made = await u.ok('POST', '/academic/reports', { topic: 'La fotosíntesis' });
    const id = made.report.id;
    expect(made.sections).toHaveLength(3);
    expect(made.sources[0]).toMatchObject({ ref: 'S1', verified: true });

    const first = await u.ok('POST', `/academic/reports/${id}/write`, { sectionId: made.sections[0].id });
    expect(first.sections[0].content).toContain('[S1]');
    expect(first.sections[0].content).not.toContain('[S9]');
    expect(first.sections[0].content).toContain('(Inventado, 1999) [?]');
    expect(first.sections[0].content).not.toContain('RESUMEN');

    await u.ok('POST', `/academic/reports/${id}/write`, { sectionId: made.sections[1].id });
    expect(ai.calls.at(-1).messages[1].content).toContain('RESUMEN-DE-ESTA-SECCION'); // memory from Postgres

    const edited = await u.ok('PUT', `/academic/reports/${id}/outline`, { sections: [{ id: made.sections[1].id, heading: 'Renombrada' }, { heading: 'Nueva' }] });
    expect(edited.sections.map((s: any) => s.heading)).toEqual(['Renombrada', 'Nueva']);
    expect(edited.sections[0].content).toContain('[S1]');

    expect((await other.call('GET', `/academic/reports/${id}`)).status).toBe(404);
    expect((await other.call('DELETE', `/academic/reports/${id}`)).status).toBe(404);
    const usage = await q<{ purpose: string }>('SELECT DISTINCT purpose FROM ai_usage WHERE user_id=$1', [u.id]);
    expect(usage.map((x) => x.purpose).sort()).toEqual(['academic-outline', 'academic-section']);
    expect((await u.ok('GET', '/me/export')).academic_reports.length).toBeGreaterThan(0);
  });

  it('says so when no sources could be searched', async () => {
    crossrefDown = true;
    const made = await (await person()).ok('POST', '/academic/reports', { topic: 'Un tema cualquiera' });
    expect(made.report.search_status).toBe('unavailable');
    expect(made.sources).toEqual([]);
  });

  it('obeys the emergency pause before calling anything outside', async () => {
    const u = await person();
    await setSetting('ai.paused', true);
    const calls = ai.calls.length;
    const r = await u.call('POST', '/academic/reports', { topic: 'Con la pausa puesta' });
    expect(r).toMatchObject({ status: 503, data: { error: 'ai_paused' } });
    expect(outside).toHaveLength(0);
    expect(ai.calls).toHaveLength(calls);
    await setSetting('ai.paused', false);
  });

  it('stops at the Learn pool limit', async () => {
    const u = await person();
    await setSetting('ai.learn_limit', 1);
    await u.ok('POST', '/academic/reports', { topic: 'Primero', research: false });
    expect((await u.call('POST', '/academic/reports', { topic: 'Segundo', research: false })).status).toBe(429);
    await setSetting('ai.learn_limit', 200);
  });
});

describe('Gemini and no-provider fallback', () => {
  it('hands off to another provider when Gemini fails', async () => {
    const broken = await fakeAi(() => ({ status: 500 }));
    process.env.GEMINI_API_KEY = 'g'; process.env.GOOGLE_GEMINI_BASE_URL = broken.url; resetCooldowns();
    const made = await (await person()).ok('POST', '/academic/reports', { topic: 'Con Gemini caído', research: false });
    expect(broken.calls.length).toBeGreaterThan(0);
    expect(made.sections).toHaveLength(3);
    delete process.env.GEMINI_API_KEY; delete process.env.GOOGLE_GEMINI_BASE_URL; broken.close(); resetCooldowns();
  });
  it('answers a clear error with no AI key at all', async () => {
    const u = await person();
    delete process.env.OPENAI_API_KEY;
    const r = await u.call('POST', '/academic/reports', { topic: 'Sin ninguna clave', research: false });
    expect(r).toMatchObject({ status: 503, data: { error: 'ai_not_configured' } });
    expect((await u.ok('GET', '/academic/reports'))).toEqual([]);
    process.env.OPENAI_API_KEY = 'test';
  });
});

describe('exams, labs and tutor', () => {
  it('hides the answers until submitted, then grades once', async () => {
    const u = await person({ birthdate: minorBirthdate() });
    const e = await u.ok('POST', '/academic/exams', { subject: 'Física', topic: 'Cinemática', level: 'basic' });
    expect(ai.calls.at(-1).messages[0].content).toContain('minor');
    expect(JSON.stringify(e)).not.toContain('MODELO');
    expect(JSON.stringify(e)).not.toContain('porque sí');
    const done = await u.ok('POST', `/academic/exams/${e.id}`, { mcq: [1, 0, 1], open: ['mi respuesta'] });
    expect(done.result.percent).toBe(63); // 2 right + 0.5 of 4 items
    expect(done.data.open[0].model_answer).toBe('MODELO');
    expect((await u.call('POST', `/academic/exams/${e.id}`, { mcq: [1, 1, 1], open: [''] })).status).toBe(409);
  });
  it('saves a lab template with the student’s own notes', async () => {
    const u = await person();
    const lab = await u.ok('POST', '/academic/labs', { subject: 'Física', topic: 'Péndulo simple' });
    const saved = await u.ok('PUT', `/academic/labs/${lab.id}`, { checked: [0], readings: 'T=2.0 s', conclusions: '' });
    expect(saved.result).toMatchObject({ checked: [0], readings: 'T=2.0 s' });
  });
  it('gives hints first and opens the solution only after trying', async () => {
    const u = await person();
    const task = await u.ok('POST', '/academic/tasks', { statement: 'Resuelve 2x + 3 = 7' });
    expect((await u.call('POST', `/academic/tasks/${task.id}/solution`)).data.error).toBe('try_first');
    const hinted = await u.ok('POST', `/academic/tasks/${task.id}/hint`);
    expect(hinted.data.hints).toHaveLength(1);
    const checked = await u.ok('POST', `/academic/tasks/${task.id}/check`, { answer: 'x = -2' });
    expect(checked.data.checks[0]).toMatchObject({ correct: false });
    expect((await u.ok('POST', `/academic/tasks/${task.id}/solution`)).data.solution).toContain('paso a paso');
  });
});

describe('teacher files and study level', () => {
  const GUIDE = 'RUBRICA DEL DOCENTE: el informe debe tener Introduccion, Metodologia y Discusion.';
  const upload = async (u: Awaited<ReturnType<typeof person>>) => {
    const r = await u.raw('POST', '/learn/materials?subject=Biologia&title=rubrica.txt', new TextEncoder().encode(GUIDE));
    return ((await r.json()) as { id: string }).id;
  };
  it('guides the outline, every section, the lab, the exam and the tutor', async () => {
    const u = await person(), id = await upload(u);
    const made = await u.ok('POST', '/academic/reports', { topic: 'Informe guiado', material_ids: [id], stage: 'school', research: false });
    expect(ai.calls.at(-1).messages[1].content).toContain('RUBRICA DEL DOCENTE');
    expect(ai.calls.at(-1).messages[0].content).toContain('primary');
    expect(made.report).toMatchObject({ stage: 'school', hasFiles: true });
    expect(JSON.stringify(made)).not.toContain('RUBRICA DEL DOCENTE'); // the files' text stays on the server
    await u.ok('POST', `/academic/reports/${made.report.id}/write`, { sectionId: made.sections[0].id });
    expect(ai.calls.at(-1).messages[1].content).toContain('RUBRICA DEL DOCENTE');
    expect(ai.calls.at(-1).messages[0].content).toContain('150-250 words');

    for (const [path, body] of [['labs', { subject: 'Biologia', topic: 'Osmosis' }], ['exams', { subject: 'Biologia', topic: 'Celula', level: 'basic' }], ['tasks', { statement: 'Explica la osmosis' }]] as const) {
      const made = await u.ok('POST', `/academic/${path}`, { ...body, material_ids: [id], stage: 'highschool' });
      expect(made.data.files).toEqual(['rubrica.txt']);
      expect(JSON.stringify(made)).not.toContain('RUBRICA DEL DOCENTE');
      if (path === 'tasks') await u.ok('POST', `/academic/tasks/${made.id}/hint`);
      expect(ai.calls.at(-1).messages[1].content).toContain('RUBRICA DEL DOCENTE');
    }
  });
  it('refuses another person’s file before spending anything', async () => {
    const owner = await person(), thief = await person(), id = await upload(owner);
    const calls = ai.calls.length;
    expect((await thief.call('POST', '/academic/labs', { subject: 'Bio', topic: 'Osmosis', material_ids: [id] })).status).toBe(404);
    expect(ai.calls).toHaveLength(calls);
    expect((await q('SELECT 1 FROM ai_usage WHERE user_id=$1', [thief.id]))).toHaveLength(0);
  });
});
