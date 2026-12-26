import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { setSetting } from '@nexusfera/core/model-router/config';
import { tuning } from '@nexusfera/core/model-router/router';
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
