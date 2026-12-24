import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { Client, person } from './helpers';

afterAll(closeDb);

describe('health probe', () => {
  it('is public and reports the database engine without secrets', async () => {
    const r = await new Client().call('GET', '/health');
    expect(r.status).toBe(200);
    expect(r.data.ok).toBe(true);
    expect(typeof r.data.db).toBe('string');
    expect(JSON.stringify(r.data)).not.toMatch(/key|secret|password/i);
  });
});

describe('beta feedback', () => {
  it('needs a signed-in account', async () => {
    const r = await new Client().call('POST', '/feedback', { kind: 'bug', message: 'anon' });
    expect(r.status).toBe(401);
  });

  it('stores a report with its context and shows it to an admin', async () => {
    const u = await person();
    expect((await u.ok('POST', '/feedback', { kind: 'bug', message: 'el scroll se traba', path: '/videos', locale: 'es', app: 'pwa 2026-12-24' })).ok).toBe(true);
    const admin = await person({ role: 'admin' });
    const list = await admin.ok('GET', '/admin/feedback');
    const mine = list.find((f: any) => f.message === 'el scroll se traba');
    expect(mine).toBeTruthy();
    expect(mine.kind).toBe('bug');
    expect(mine.path).toBe('/videos');
  });

  it('is closed to non-admins', async () => {
    const u = await person();
    const r = await u.call('GET', '/admin/feedback');
    expect(r.status).toBe(403);
  });
});
