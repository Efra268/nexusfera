import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, one, q } from '@nexusfera/database/client';
import { setSetting } from '@nexusfera/core/model-router/config';
import { tuning } from '@nexusfera/core/model-router/router';
import { drainJobs, enqueue } from '@nexusfera/core/jobs/queue';
import '@nexusfera/modules/jobs/handlers';
import { fakeAi, person, type Reply } from './helpers';

// Productividad Estudiantil (Fase A): private notes + tasks, and NexusIA conversion.
let script: (b: any) => Reply = () => ({ text: 'ok' });
let ai: Awaited<ReturnType<typeof fakeAi>>;
const sys = (b: any) => b.messages[0].content as string;

beforeAll(async () => {
  ai = await fakeAi((b) => script(b));
  process.env.OPEN_MODELS_BASE_URL = ai.url;
  const r = [{ provider: 'open', model: 'm1' }];
  await setSetting('ai.routes', { fast: r, deep: r });
  Object.assign(tuning, { firstTokenMs: 300, idleMs: 300, backoffMs: 5 });
});
afterAll(async () => { ai.close(); await closeDb(); });

describe('study notes', () => {
  it('creates, edits, lists and deletes private notes', async () => {
    const a = await person();
    const n = await a.ok('POST', '/study/notes', { title: 'Mitosis', body: '# Fases\n- Profase' });
    expect(n.title).toBe('Mitosis');
    const list = await a.ok('GET', '/study/notes');
    expect(list.map((x: any) => x.id)).toContain(n.id);

    await a.ok('PATCH', `/study/notes/${n.id}`, { body: '# Fases\n- Profase\n- Metafase' });
    const after = (await a.ok('GET', '/study/notes')).find((x: any) => x.id === n.id);
    expect(after.body).toContain('Metafase');

    // another user cannot see or touch it
    const b = await person();
    expect((await b.ok('GET', '/study/notes')).some((x: any) => x.id === n.id)).toBe(false);
    expect((await b.call('PATCH', `/study/notes/${n.id}`, { title: 'x' })).status).toBe(404);
    expect((await b.call('DELETE', `/study/notes/${n.id}`)).status).toBe(404);

    await a.ok('DELETE', `/study/notes/${n.id}`);
    expect((await a.ok('GET', '/study/notes')).some((x: any) => x.id === n.id)).toBe(false);
  });

  it('turns a note into flashcards and a summary with NexusIA', async () => {
    const a = await person();
    const n = await a.ok('POST', '/study/notes', { title: 'Álgebra', body: 'Una ecuación lineal es ax+b=0.' });
    script = (b) => sys(b).includes('flashcards')
      ? { text: '{"cards":[{"front":"¿Qué es una ecuación lineal?","back":"ax+b=0"},{"front":"a","back":"coef"},{"front":"b","back":"término"}]}' }
      : { text: '{"points":[{"point":"Una ecuación lineal tiene la forma ax+b=0."}]}' };
    const deck = await a.ok('POST', `/study/notes/${n.id}/flashcards`);
    expect(deck.cards.length).toBeGreaterThanOrEqual(3);
    const sum = await a.ok('POST', `/study/notes/${n.id}/summary`);
    expect(sum.points[0].point).toContain('ax+b=0');
  });
});

describe('study tasks', () => {
  it('adds, completes, edits and deletes tasks scoped to the owner', async () => {
    const a = await person();
    const t = await a.ok('POST', '/study/tasks', { title: 'Entregar informe', subject: 'science', priority: 'high', kind: 'task' });
    expect(t.priority).toBe('high');
    expect(t.done).toBe(false);

    const done = await a.ok('PATCH', `/study/tasks/${t.id}`, { done: true });
    expect(done.done).toBe(true);

    const exam = await a.ok('POST', '/study/tasks', { title: 'Examen final', kind: 'exam', dueAt: '2027-01-15T09:00:00.000Z', remind: true });
    expect(exam.kind).toBe('exam');
    expect(exam.remind).toBe(true);

    const list = await a.ok('GET', '/study/tasks');
    expect(list.map((x: any) => x.id).sort()).toEqual([t.id, exam.id].sort());

    const b = await person();
    expect((await b.call('PATCH', `/study/tasks/${t.id}`, { done: false })).status).toBe(404);
    await a.ok('DELETE', `/study/tasks/${t.id}`);
    expect((await a.ok('GET', '/study/tasks')).some((x: any) => x.id === t.id)).toBe(false);
  });
});

describe('study tools', () => {
  it('builds APA 7 and MLA citations from manual data (no AI)', async () => {
    const a = await person();
    const apa = await a.ok('POST', '/study/cite', { style: 'apa', authors: ['Pérez, J.'], title: 'Un estudio', year: '2020', container: 'Revista X' });
    expect(apa.citation).toContain('Pérez, J.');
    expect(apa.citation).toContain('(2020).');
    expect(apa.citation).toContain('Un estudio.');
    expect(apa.citation).toContain('Revista X.');
    const mla = await a.ok('POST', '/study/cite', { style: 'mla', authors: ['Pérez, J.'], title: 'Un estudio', year: '2020', container: 'Revista X' });
    expect(mla.citation).toContain('"Un estudio."');
    expect(mla.citation).toContain('2020');
    // empty manual data is rejected
    expect((await a.call('POST', '/study/cite', { style: 'apa' })).status).toBe(422);
  });

  it('proofreads and translates text with NexusIA', async () => {
    const a = await person();
    script = (b) => sys(b).includes('proofreader') ? { text: 'Texto corregido.' } : { text: 'Hello world' };
    expect((await a.ok('POST', '/study/proofread', { text: 'testo con herror' })).text).toBe('Texto corregido.');
    expect((await a.ok('POST', '/study/translate', { text: 'hola mundo', to: 'en' })).text).toBe('Hello world');
  });

  it('humanizes a draft with a tone, keeping it an AI (quota) tool', async () => {
    const a = await person();
    script = (b) => sys(b).includes('rewrite') ? { text: 'Texto más natural.' } : { text: '?' };
    expect((await a.ok('POST', '/study/humanize', { text: 'En conclusión, cabe destacar que...', tone: 'essay' })).text).toBe('Texto más natural.');
    expect((await a.call('POST', '/study/humanize', { text: '', tone: 'formal' })).status).toBe(400);
  });
});

describe('study schedule', () => {
  it('manages weekly classes and shows upcoming deadlines, scoped to the owner', async () => {
    const a = await person();
    const c = await a.ok('POST', '/study/classes', { subject: 'math', title: 'Cálculo', weekday: 1, startMin: 480, endMin: 540, location: 'Aula 3' });
    expect(c.weekday).toBe(1);
    expect(c.start_min).toBe(480);

    // an upcoming exam also appears in the schedule view
    const soon = new Date(Date.now() + 2 * 24 * 3600_000).toISOString();
    await a.ok('POST', '/study/tasks', { title: 'Parcial', kind: 'exam', dueAt: soon, remind: true });
    const view = await a.ok('GET', '/study/schedule');
    expect(view.classes.map((x: any) => x.id)).toContain(c.id);
    expect(view.upcoming.some((x: any) => x.title === 'Parcial')).toBe(true);

    const b = await person();
    expect((await b.call('DELETE', `/study/classes/${c.id}`)).status).toBe(404);
    expect((await b.ok('GET', '/study/schedule')).classes.length).toBe(0);
    await a.ok('DELETE', `/study/classes/${c.id}`);
    expect((await a.ok('GET', '/study/schedule')).classes.length).toBe(0);
  });

  it('finds the passage and its source in a pasted text, and drops what the text does not say', async () => {
    const a = await person();
    const text = '“La memoria se construye\ncada día”, escribe María José García en El tiempo interior (Planeta, 2019), página 42.';
    script = () => ({ text: JSON.stringify({ quote: 'La memoria se construye cada día', page: '42', type: 'book', authors: ['García, María José', 'Inventado, Pedro'], year: '2019', date: '', title: 'El tiempo interior', publisher: 'Planeta', edition: '3.ª ed.', container: '', volume: 7 }) });
    const d = await a.ok('POST', '/study/cite/detect', { text });
    expect(d).toMatchObject({ found: true, quote: 'La memoria se construye cada día', page: '42', type: 'book', authors: ['García, María José'], year: '2019', title: 'El tiempo interior', publisher: 'Planeta', edition: '', volume: '' });
    // A bare passage: no source is invented, and the whole text is what gets quoted.
    script = () => ({ text: JSON.stringify({ quote: '', authors: ['Borges, Jorge Luis'], year: '1941', title: 'Ficciones' }) });
    expect(await a.ok('POST', '/study/cite/detect', { text: 'El universo que otros llaman la Biblioteca.' })).toMatchObject({ found: false, quote: 'El universo que otros llaman la Biblioteca.', authors: [], year: '', title: '' });
    script = () => ({ text: 'No puedo ayudarte.' });
    expect((await (await a.raw('POST', '/study/cite/detect', { text })).json()).error).toBe('ai_bad_output');
  });
  it('counts the study day in the reader\'s own time zone, not UTC', async () => {
    const a = await person();
    const id = a.id;
    // A zone whose calendar day differs from UTC right now, whatever the hour.
    const tz = new Date().getUTCHours() >= 10 ? 'Pacific/Kiritimati' : 'Pacific/Pago_Pago';
    await q('UPDATE profiles SET timezone=$2 WHERE user_id=$1', [id, tz]);
    const midnight = `(date_trunc('day', now() AT TIME ZONE $2::text) AT TIME ZONE $2::text)`;
    await q(`INSERT INTO focus_sessions(user_id,minutes,created_at) VALUES ($1,7,${midnight}),($1,100,${midnight} - interval '1 second')`, [id, tz]);
    expect((await a.ok('GET', '/study/focus')).today).toBe(7);
    // A streak already saved under the later UTC day is kept, not reset.
    await q(`INSERT INTO study_streaks(user_id,current,longest,last_day) VALUES ($1,4,4,(now() AT TIME ZONE $2::text)::date + 1)`, [id, tz]);
    expect((await a.ok('POST', '/study/focus', { minutes: 5 })).streak.current).toBe(4);
    const [r] = await q(`SELECT last_day = (now() AT TIME ZONE $2::text)::date AS local FROM study_streaks WHERE user_id=$1`, [id, tz]);
    expect(r.local).toBe(true);
  });
  it('logs Pomodoro focus and bumps the study streak', async () => {
    const a = await person();
    expect((await a.ok('GET', '/study/focus')).streak.current).toBe(0);
    const s1 = await a.ok('POST', '/study/focus', { minutes: 25 });
    expect(s1.today).toBe(25);
    expect(s1.streak.current).toBe(1);
    const s2 = await a.ok('POST', '/study/focus', { minutes: 5 });
    expect(s2.today).toBe(30); // accumulates within the day
    expect(s2.streak.current).toBe(1); // same day keeps the streak at 1
  });

  it('marks a due task reminded when the reminder scan runs', async () => {
    const a = await person();
    // a task due in 1h is inside the 3h task window
    const due = new Date(Date.now() + 60 * 60_000).toISOString();
    const t = await a.ok('POST', '/study/tasks', { title: 'Entregar laboratorio', kind: 'task', dueAt: due, remind: true });
    expect((await one<{ reminded: boolean }>('SELECT reminded FROM study_tasks WHERE id=$1', [t.id]))!.reminded).toBe(false);
    await enqueue('study.reminders', {});
    await drainJobs({ batch: 50 });
    expect((await one<{ reminded: boolean }>('SELECT reminded FROM study_tasks WHERE id=$1', [t.id]))!.reminded).toBe(true);
    // a task far in the future is left for later
    const far = await a.ok('POST', '/study/tasks', { title: 'Lejano', kind: 'task', dueAt: new Date(Date.now() + 10 * 24 * 3600_000).toISOString(), remind: true });
    expect((await one<{ reminded: boolean }>('SELECT reminded FROM study_tasks WHERE id=$1', [far.id]))!.reminded).toBe(false);
    await q('DELETE FROM study_tasks WHERE user_id=$1', [a.id]);
  });
});

describe('class cycles, exams and early reminders', () => {
  it('validates time and date ranges and warns about overlaps', async () => {
    const a = await person();
    // hora_fin > hora_inicio
    expect((await a.call('POST', '/study/classes', { weekday: 1, startMin: 480, endMin: 480 })).status).toBe(422);
    // fecha_fin >= fecha_inicio
    expect((await a.call('POST', '/study/classes', { weekday: 1, startMin: 480, endMin: 540, startDate: '2027-03-01', endDate: '2027-01-01' })).status).toBe(422);

    const c = await a.ok('POST', '/study/classes', { subject: 'math', title: 'Cálculo', weekday: 1, startMin: 480, endMin: 540, modality: 'virtual', teacher: 'Dra. Ruiz', startDate: '2027-02-01', endDate: '2027-06-30' });
    expect(c.modality).toBe('virtual');
    expect(c.teacher).toBe('Dra. Ruiz');
    expect(c.start_date).toContain('2027-02-01');

    // same weekday, overlapping slot and cycle → warned (not blocked)
    const over = await a.ok('POST', '/study/classes/check', { weekday: 1, startMin: 500, endMin: 560, excludeId: c.id ? undefined : undefined });
    expect(over.overlaps.some((x: any) => x.id === c.id)).toBe(true);
    // a non-overlapping slot and a different day do not warn
    expect((await a.ok('POST', '/study/classes/check', { weekday: 1, startMin: 600, endMin: 660 })).overlaps.length).toBe(0);
    expect((await a.ok('POST', '/study/classes/check', { weekday: 2, startMin: 500, endMin: 560 })).overlaps.length).toBe(0);
    await a.ok('DELETE', `/study/classes/${c.id}`);
  });

  it('creates exams linked to a class and surfaces them in the schedule view', async () => {
    const a = await person();
    const c = await a.ok('POST', '/study/classes', { subject: 'science', title: 'Biología', weekday: 3, startMin: 600, endMin: 660 });
    const at = new Date(Date.now() + 2 * 24 * 3600_000).toISOString();
    const e = await a.ok('POST', '/study/exams', { title: 'Examen parcial', subject: 'science', classId: c.id, at, location: 'Lab 2', offsets: [10080, 1440] });
    expect(e.class_id).toBe(c.id);
    expect(e.offsets).toEqual([10080, 1440]);

    const view = await a.ok('GET', '/study/schedule');
    expect(view.exams.some((x: any) => x.id === e.id)).toBe(true);
    expect(view.examsSoon.some((x: any) => x.id === e.id)).toBe(true); // within 3 days

    // an exam cannot link to someone else's class
    const b = await person();
    const bc = await b.ok('POST', '/study/classes', { weekday: 0, startMin: 480, endMin: 540 });
    const be = await a.ok('POST', '/study/exams', { title: 'Ajeno', at, classId: bc.id });
    expect(be.class_id).toBeNull();
    expect((await b.call('DELETE', `/study/exams/${e.id}`)).status).toBe(404); // scoped to owner
    await a.ok('DELETE', `/study/exams/${e.id}`);
    expect((await a.ok('GET', '/study/exams')).some((x: any) => x.id === e.id)).toBe(false);
  });

  it('delivers the most urgent reached lead time once and leaves far exams alone', async () => {
    const a = await person();
    // exam in 2h: the 7d, 3d and 24h lead times have all been reached
    const soon = await a.ok('POST', '/study/exams', { title: 'Oral', at: new Date(Date.now() + 2 * 3600_000).toISOString(), remind: true });
    const far = await a.ok('POST', '/study/exams', { title: 'Lejano', at: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(), remind: true });
    await enqueue('exam.reminders', {});
    await drainJobs({ batch: 50 });
    const reached = (await one<{ reminded: number[] }>('SELECT reminded FROM exams WHERE id=$1', [soon.id]))!.reminded;
    expect(reached).toContain(1440); // every reached lead time is marked, so none re-fires
    expect(reached).toContain(10080);
    expect((await one<{ reminded: number[] }>('SELECT reminded FROM exams WHERE id=$1', [far.id]))!.reminded).toEqual([]);

    // a second scan finds nothing new to mark
    await enqueue('exam.reminders', {});
    await drainJobs({ batch: 50 });
    expect((await one<{ reminded: number[] }>('SELECT reminded FROM exams WHERE id=$1', [soon.id]))!.reminded.sort()).toEqual([...reached].sort());
    await q('DELETE FROM exams WHERE user_id=$1', [a.id]);
  });
});
