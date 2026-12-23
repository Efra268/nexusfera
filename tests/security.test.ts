import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { minorBirthdate, person, type Client } from './helpers';

// Adversarial checks: each asserts that an attack FAILS. Runs in CI on every change.
let a: Client, b: Client, kid: Client, dm: string, post: string;
beforeAll(async () => {
  [a, b, kid] = [await person(), await person(), await person({ birthdate: minorBirthdate() })];
  dm = (await a.ok('POST', '/conversations', { kind: 'direct', members: [b.id] })).id;
  await a.ok('POST', `/conversations/${dm}/messages`, { body: 'privado' });
  post = (await a.ok('POST', '/posts', { body: 'de A' })).id;
});
afterAll(closeDb);
const G = { host: 'nx.test', cookie: '', origin: 'http://nx.test' };

describe('access control', () => {
  it('no session, forged token and role escalation are refused', async () => {
    expect((await new (a.constructor as any)().call('GET', '/me')).status).toBe(401);
    const forged = new (a.constructor as any)(); forged.cookie = 'nx_session=' + 'a'.repeat(43);
    expect((await forged.call('GET', '/me')).status).toBe(401);
    expect((await a.call('GET', '/admin/overview')).status).toBe(403);
    expect((await a.call('GET', '/mod/reports')).status).toBe(403);
    await a.call('PUT', `/admin/users/${a.id}/role`, { role: 'admin' });
    expect((await a.ok('GET', '/me')).me.role).toBe('user');
  });
  it('one account cannot touch another account\'s data', async () => {
    expect((await kid.call('GET', `/conversations/${dm}`)).status).toBe(404);
    expect((await kid.call('POST', `/conversations/${dm}/messages`, { body: 'x' })).status).toBe(404);
    await b.call('DELETE', `/posts/${post}`);
    expect((await a.ok('GET', `/posts/${post}`)).post.id).toBe(post);
    expect((await b.call('PATCH', `/users/${a.id}`, { name: 'hack' })).status).toBe(404);
  });
});
describe('CSRF', () => {
  it('writes require our own Origin', async () => {
    for (const origin of ['https://evil.test', ''])
      expect((await a.raw('POST', '/posts', { body: 'x' }, { origin })).status).toBe(403);
    expect((await a.ok('POST', '/posts', { body: 'legítimo' })).id).toBeDefined();
  });
});
describe('injection', () => {
  it('SQL and oversized input are inert', async () => {
    expect((await a.call('GET', `/users/${encodeURIComponent("' OR '1'='1")}`)).status).toBe(404);
    await a.ok('GET', `/people?q=${encodeURIComponent("'; DROP TABLE users;--")}`);
    expect((await a.ok('GET', '/me')).me.id).toBe(a.id); // users table intact
    expect((await a.call('POST', '/posts', { body: 'x'.repeat(200000) })).status).toBe(413);
    expect((await a.call('GET', '/posts/not-a-uuid')).status).toBe(404);
  });
});

describe('deeper isolation', () => {
  it('a private community leaks nothing to non-members', async () => {
    const slug = (await a.ok('POST', '/communities', { name: `Priv ${Math.random().toString(36).slice(2, 7)}`, description: 'x', topic: 'science', isPrivate: true })).slug;
    const cp = (await a.ok('POST', '/posts', { body: 'secreto', communitySlug: slug })).id;
    const view = await b.ok('GET', `/communities/${slug}`);
    expect(view.community.can_read).toBe(false);
    expect(view.posts).toEqual([]);
    expect((await b.call('GET', `/posts/${cp}`)).status).toBe(404);
    expect((await b.call('POST', `/posts/${cp}/comments`, { body: 'x' })).status).toBe(404);
    expect((await b.call('PUT', `/posts/${cp}/reaction`, { kind: 'like' })).status).toBe(404);
    expect((await b.call('GET', `/communities/${slug}/members`)).status).toBe(403);
  });
  it('poll votes cannot be forged or doubled', async () => {
    const poll = (await a.ok('POST', '/posts', { body: 'q', poll: ['A', 'B'] }));
    const other = (await a.ok('POST', '/posts', { body: 'q2', poll: ['X', 'Y'] }));
    expect((await b.call('POST', `/posts/${poll.id}/vote`, { option: other.poll[0].id })).status).toBeGreaterThanOrEqual(400);
    await b.ok('POST', `/posts/${poll.id}/vote`, { option: poll.poll[0].id });
    await b.call('POST', `/posts/${poll.id}/vote`, { option: poll.poll[1].id });
    const got = (await b.ok('GET', `/posts/${poll.id}`)).post;
    expect(got.poll.reduce((s: number, o: any) => s + o.votes, 0)).toBe(1);
  });
  it('media belongs to its owner and under-age signup is refused', async () => {
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const m = await a.ok('POST', '/media', PNG);
    expect((await b.call('POST', '/posts', { media: [m.id] })).status).toBe(400);
    expect((await b.call('PUT', `/media/${m.id}/parts/1`, PNG)).status).toBe(404);
    const y = new Date().getFullYear() - 12;
    expect((await new (a.constructor as any)().call('POST', '/auth/signup', { email: `k${Date.now()}@e.test`, password: 'correct horse x', name: 'K', handle: `k${Date.now()}`, birthdate: `${y}-01-01`, locale: 'es', interests: [], terms: true })).data.error).toBe('too_young');
  });
});
