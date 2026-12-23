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
