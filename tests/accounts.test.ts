import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { DEFAULT_PREFS, diversify, scoreCandidate } from '@nexusfera/modules/social-network/feed';
import { stripJpegMetadata } from '@nexusfera/modules/multimedia/media';
import { Client, minorBirthdate, PASSWORD, person } from './helpers';

afterAll(closeDb);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const NONE = '00000000-0000-4000-8000-000000000000';

describe('accounts', () => {
  it('refuses under 13s, duplicates, weak passwords and unaccepted terms', async () => {
    const c = new Client(), base = { email: 'a@example.test', password: PASSWORD, name: 'A', handle: 'acc_a', birthdate: '1990-01-01', country: 'SV', locale: 'es', interests: [], terms: true };
    expect((await c.call('POST', '/auth/signup', { ...base, birthdate: `${new Date().getUTCFullYear() - 9}-01-01` })).data.error).toBe('too_young');
    expect((await c.call('POST', '/auth/signup', { ...base, password: 'short' })).status).toBe(400);
    expect((await c.call('POST', '/auth/signup', { ...base, terms: false })).status).toBe(400);
    expect((await c.call('POST', '/auth/signup', base)).status).toBe(200);
    expect((await c.call('POST', '/auth/signup', { ...base, handle: 'acc_b', email: 'A@example.test' })).data.error).toBe('email_taken');
    expect((await c.call('POST', '/auth/signup', { ...base, email: 'b@example.test' })).data.error).toBe('handle_taken');
  });
  it('signs in and out, stores no plain secrets, and throttles guessing', async () => {
    const a = await person(), email = `${a.handle}@example.test`, c = new Client();
    const [row] = await q('SELECT password_hash FROM users WHERE id=$1', [a.id]);
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(await q('SELECT 1 FROM sessions WHERE token_hash=$1', [a.cookie.split('=')[1]])).toHaveLength(0);
    const r = await c.raw('POST', '/auth/login', { email, password: PASSWORD });
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Lax/);
    await a.ok('POST', '/auth/logout');
    expect((await a.call('GET', '/me')).status).toBe(401);
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await c.call('POST', '/auth/login', { email, password: 'wrong password' })).status;
    expect(last).toBe(429);
  });
  it('changing the password closes other sessions; deleting removes the content', async () => {
    const a = await person(), other = new Client();
    other.cookie = (await other.raw('POST', '/auth/login', { email: `${a.handle}@example.test`, password: PASSWORD })).headers.get('set-cookie')!.split(';')[0];
    expect((await a.call('POST', '/me/password', { current: 'nope nope nope', next: 'another long one' })).status).toBe(403);
    await a.ok('POST', '/me/password', { current: PASSWORD, next: 'another long one' });
    expect((await other.call('GET', '/me')).status).toBe(401);
    await a.ok('POST', '/posts', { body: 'bye' });
    expect((await a.ok('GET', '/me/export')).posts).toHaveLength(1);
    await a.ok('POST', '/me/delete', { password: 'another long one' });
    expect(await q('SELECT 1 FROM posts WHERE author_id=$1', [a.id])).toHaveLength(0);
  });
  it('rejects cross-site writes, anonymous access and role bypass', async () => {
    const a = await person();
    expect((await a.call('POST', '/posts', { body: 'x' }, { origin: 'https://evil.example' })).data.error).toBe('bad_origin');
    expect((await a.call('POST', '/posts', { body: 'x' }, { origin: '' })).status).toBe(403);
    expect((await new Client().call('GET', '/feed')).status).toBe(401);
    for (const p of ['/admin/overview', '/admin/ai', '/admin/users', '/mod/reports']) expect((await a.call('GET', p)).status).toBe(403);
  });
});

