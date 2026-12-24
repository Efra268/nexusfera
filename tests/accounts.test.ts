import { describe, expect, it } from 'vitest';
import { Client, PASSWORD, person } from './helpers';

/** Merge a response's Set-Cookie headers into a cookie string, honouring deletions (Max-Age=0 / empty value). */
function jar(r: Response, prev = ''): string {
  const bag: Record<string, string> = {};
  for (const p of prev.split('; ').filter(Boolean)) { const i = p.indexOf('='); bag[p.slice(0, i)] = p.slice(i + 1); }
  for (const c of (r.headers.getSetCookie?.() ?? [])) {
    const first = c.split(';')[0], i = first.indexOf('='), k = first.slice(0, i), v = first.slice(i + 1);
    if (v === '' || /max-age=0\b/i.test(c)) delete bag[k]; else bag[k] = v;
  }
  return Object.entries(bag).map(([k, v]) => `${k}=${v}`).join('; ');
}

describe('multi-account switching', () => {
  it('adds, switches and removes accounts on one device without logging out', async () => {
    const a = await person(), b = await person();
    const aEmail = `${a.handle}@example.test`, bEmail = `${b.handle}@example.test`;

    const dev = new Client();
    // Sign in to A on a fresh device.
    dev.cookie = jar(await dev.raw('POST', '/auth/login', { email: aEmail, password: PASSWORD }));
    expect((await dev.ok('GET', '/me')).me.id).toBe(a.id);
    let accts = (await dev.ok('GET', '/auth/accounts')).accounts;
    // The accounts endpoint re-sets the device cookie (prunes + persists).
    dev.cookie = jar(await dev.raw('GET', '/auth/accounts'), dev.cookie);
    expect(accts.map((x: any) => x.id)).toEqual([a.id]);

    // Add B: this signs in B and makes it active, while A stays signed in.
    dev.cookie = jar(await dev.raw('POST', '/auth/accounts/add', { email: bEmail, password: PASSWORD }), dev.cookie);
    expect((await dev.ok('GET', '/me')).me.id).toBe(b.id);
    accts = (await dev.ok('GET', '/auth/accounts')).accounts;
    expect(accts.map((x: any) => x.id).sort()).toEqual([a.id, b.id].sort());
    expect(accts.find((x: any) => x.active).id).toBe(b.id);

    // Switch back to A without any password.
    dev.cookie = jar(await dev.raw('POST', '/auth/switch', { id: a.id }), dev.cookie);
    expect((await dev.ok('GET', '/me')).me.id).toBe(a.id);

    // Remove B: it is signed out and gone from the device; A remains active.
    dev.cookie = jar(await dev.raw('POST', '/auth/accounts/remove', { id: b.id }), dev.cookie);
    expect((await dev.ok('GET', '/me')).me.id).toBe(a.id);
    expect((await dev.ok('GET', '/auth/accounts')).accounts.map((x: any) => x.id)).toEqual([a.id]);
  });

  it('refuses switching to an account not on the device', async () => {
    const a = await person(), other = await person();
    const dev = new Client();
    dev.cookie = jar(await dev.raw('POST', '/auth/login', { email: `${a.handle}@example.test`, password: PASSWORD }));
    expect((await dev.call('POST', '/auth/switch', { id: other.id })).status).toBe(404);
  });
});

describe('app ratings', () => {
  it('stores a rating, updates it, and shows a summary only to admins', async () => {
    const u = await person();
    expect((await u.call('POST', '/ratings', { stars: 6 })).status).toBe(400); // out of range
    await u.ok('POST', '/ratings', { stars: 5, comment: 'me encanta' });
    expect((await u.ok('GET', '/ratings/me')).stars).toBe(5);
    await u.ok('POST', '/ratings', { stars: 4 }); // one per user: this replaces the previous
    expect((await u.ok('GET', '/ratings/me')).stars).toBe(4);

    const admin = await person({ role: 'admin' });
    const sum = await admin.ok('GET', '/admin/ratings');
    expect(sum.count).toBeGreaterThanOrEqual(1);
    expect(sum.avg).toBeGreaterThan(0);

    expect((await u.call('GET', '/admin/ratings')).status).toBe(403); // not an admin
  });

  it('requires a session to rate', async () => {
    expect((await new Client().call('POST', '/ratings', { stars: 5 })).status).toBe(401);
  });
});
