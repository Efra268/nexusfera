import { afterAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { person } from './helpers';

afterAll(closeDb);

async function admin() {
  const a = await person();
  await q("UPDATE users SET role='admin' WHERE id=$1", [a.id]);
  return a;
}

describe('Nexusfera Plus (base entitlement)', () => {
  it('is off by default and an admin can grant then remove it', async () => {
    const boss = await admin();
    const u = await person();
    expect((await u.ok('GET', '/me')).me.plus).toBe(false);

    await boss.ok('PUT', `/admin/users/${u.id}/plus`, { days: 30 });
    const me1 = (await u.ok('GET', '/me')).me;
    expect(me1.plus).toBe(true);
    expect(me1.plus_until).toBeTruthy();

    await boss.ok('PUT', `/admin/users/${u.id}/plus`, { days: 0 });
    expect((await u.ok('GET', '/me')).me.plus).toBe(false);
  });

  it('cannot be granted by a normal user', async () => {
    const [a, b] = [await person(), await person()];
    expect((await a.call('PUT', `/admin/users/${b.id}/plus`, { days: 30 })).status).toBe(403);
  });

  it('gates exclusive frames to Plus members and shows plus on the profile', async () => {
    const boss = await admin();
    const u = await person();
    const handle = (await u.ok('GET', '/me')).me.handle;
    expect((await u.call('PATCH', '/me', { frame: 'aura' })).status).toBe(403);

    await boss.ok('PUT', `/admin/users/${u.id}/plus`, { days: 10 });
    await u.ok('PATCH', '/me', { frame: 'aura' });
    const prof = (await u.ok('GET', `/users/${handle}`)).profile;
    expect(prof.plus).toBe(true);
    expect(prof.frame).toBe('aura');
  });
});
