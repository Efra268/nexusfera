import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, one, q } from '@nexusfera/database/client';
import { addAiComment } from '@nexusfera/modules/social-network/posts';
import { person, type Client } from './helpers';

afterAll(closeDb);

describe('Preguntas y respuestas en comunidades', () => {
  let ask: Client, ana: Client, ben: Client, mod: Client, out: Client, slug: string;
  const question = (c: Client, extra = {}) => c.raw('POST', '/posts', { body: '¿Cómo se despeja x en 2x + 3 = 7?', communitySlug: slug, kind: 'question', ...extra });
  const answer = async (c: Client, post: string, body: string) => { await c.ok('POST', `/posts/${post}/comments`, { body }); return (await c.ok('GET', `/posts/${post}`)).comments.find((x: any) => x.body === body).id as string; };
  const index = async (c: Client) => (await ask.ok('GET', `/users/${c.handle}/academic`)).contribution;
  beforeAll(async () => {
    [ask, ana, ben, mod, out] = await Promise.all([person(), person(), person(), person(), person()]);
    slug = (await mod.ok('POST', '/communities', { name: 'Álgebra', description: 'Dudas', topic: 'math', isPrivate: false })).slug;
    for (const c of [ask, ana, ben]) await c.ok('POST', `/communities/${slug}/join`);
  });

  it('only accepts a question with text, inside a community and without a poll', async () => {
    for (const bad of [{ communitySlug: undefined }, { body: '  ' }, { poll: ['a', 'b'] }]) {
      const r = await question(ask, bad); expect(r.status).toBe(400); expect((await r.json()).error).toBe('bad_question');
    }
    expect((await question(out)).status).toBe(403);
    const p = await ask.ok('POST', '/posts', { body: 'Publicación normal', communitySlug: slug });
    expect(p.question).toBeNull();
  });

  it('orders answers by votes, puts the verified solution first and rewards its author', async () => {
    const p = await (await question(ask)).json();
    expect(p.question).toEqual({ solution_id: null, can_solve: true });
    const first = await answer(ana, p.id, 'x = 2'), second = await answer(ben, p.id, 'Resta 3 y divide entre 2');
    await ask.ok('POST', `/posts/${p.id}/comments`, { body: '¿Seguro?', parentId: first });
    await ask.ok('PUT', `/comments/${second}/like`, { on: true });
    let c = (await ask.ok('GET', `/posts/${p.id}`)).comments;
    expect(c.map((x: any) => x.id).slice(0, 2)).toEqual([second, first]);
    expect((await q('SELECT kind FROM notifications WHERE user_id=$1 AND target=$2', [ask.id, `/p/${p.id}`])).map((n) => n.kind)).toEqual(['answer', 'answer']);

    const before = await index(ana);
    expect((await ask.ok('PUT', `/posts/${p.id}/solution`, { commentId: first })).question.solution_id).toBe(first);
    c = (await ask.ok('GET', `/posts/${p.id}`)).comments;
    expect(c[0].id).toBe(first);
    const after = await index(ana);
    expect([after.solutions - before.solutions, after.index - before.index]).toEqual([1, 5]);
    expect(await one('SELECT 1 FROM notifications WHERE user_id=$1 AND kind=$2', [ana.id, 'solution'])).toBeTruthy();

    // Choosing another answer moves the points; clearing it or deleting the answer removes them.
    await mod.ok('PUT', `/posts/${p.id}/solution`, { commentId: second });
    expect([(await index(ana)).solutions, (await index(ben)).solutions]).toEqual([0, 1]);
    await ben.ok('DELETE', `/comments/${second}`);
    expect((await index(ben)).solutions).toBe(0);
    expect((await ask.ok('GET', `/posts/${p.id}`)).post.question.solution_id).toBeNull();
  });

  it('filters questions by state', async () => {
    const open = await (await question(ask)).json(), done = await (await question(ask)).json();
    await ask.ok('PUT', `/posts/${done.id}/solution`, { commentId: await answer(ana, done.id, 'Así') });
    const get = async (f = '') => (await ana.ok('GET', `/communities/${slug}/questions${f}`)).map((x: any) => x.id);
    expect(await get('?filter=solved')).toEqual([done.id]);
    expect(await get('?filter=open')).toContain(open.id);
    expect(await get('?filter=open')).not.toContain(done.id);
    expect(await get()).toEqual(expect.arrayContaining([open.id, done.id]));
    // A hidden solution no longer solves anything.
    await q('UPDATE comments SET hidden_at=now() WHERE post_id=$1', [done.id]);
    expect(await get('?filter=solved')).toEqual([]);
  });

  it('lets only the asker or the staff verify, and never rewards oneself', async () => {
    const p = await (await question(ask)).json();
    const a = await answer(ana, p.id, 'Una respuesta'), own = await answer(ask, p.id, 'Ya lo resolví'), staff = await answer(mod, p.id, 'La del equipo');
    const put = async (c: Client, commentId: string) => (await c.raw('PUT', `/posts/${p.id}/solution`, { commentId })).status;
    expect(await put(ana, a)).toBe(403);
    expect(await put(out, a)).toBe(403);
    expect(await put(mod, staff)).toBe(403);
    expect((await ana.raw('PUT', `/comments/${a}/like`, { on: true })).status).toBe(403); // nor votes for their own answer
    expect(await put(ask, own)).toBe(200);
    expect((await index(ask)).solutions).toBe(0);
    const reply = await (async () => { await ana.ok('POST', `/posts/${p.id}/comments`, { body: 'En el hilo', parentId: a }); return (await ana.ok('GET', `/posts/${p.id}`)).comments.find((x: any) => x.body === 'En el hilo').id; })();
    expect(await put(ask, reply)).toBe(404); // a reply is not an answer
    expect(await put(ask, (await addAiComment(p.id, 'Respuesta de la IA', null))!)).toBe(404);
    const other = await ask.ok('POST', '/posts', { body: 'No es pregunta', communitySlug: slug });
    expect((await ask.raw('PUT', `/posts/${other.id}/solution`, { commentId: null })).status).toBe(404);
  });

  it('keeps questions of a private community, and people who blocked each other, out of sight', async () => {
    const priv = (await mod.ok('POST', '/communities', { name: 'Tutoría privada', description: '', topic: 'math', isPrivate: true })).slug;
    const p = await mod.ok('POST', '/posts', { body: '¿Privada?', communitySlug: priv, kind: 'question' });
    expect(await out.ok('GET', `/communities/${priv}/questions`)).toEqual([]);
    expect((await out.raw('PUT', `/posts/${p.id}/solution`, { commentId: null })).status).toBe(404);
    const open = await (await question(ask)).json();
    await answer(ben, open.id, 'Respuesta de Ben');
    await ana.ok('PUT', `/users/${ben.id}/block`, { on: true });
    expect((await ana.ok('GET', `/posts/${open.id}`)).comments).toEqual([]);
  });
});
