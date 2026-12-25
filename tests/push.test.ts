import { afterAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { getPrefs, setPrefs, summaryFor } from '@nexusfera/modules/notifications/push';
import '@nexusfera/modules/jobs/handlers';
import { person } from './helpers';

afterAll(closeDb);

describe('web push subscriptions', () => {
  it('subscribes a device, reads status, updates prefs and unsubscribes', async () => {
    const a = await person();
    const sub = { endpoint: 'https://push.example/a-' + a.id, keys: { p256dh: 'BKp256dhTestKeyValue', auth: 'authTestValue' } };
    await a.ok('PUT', '/me/push', sub);
    let status = await a.ok('GET', '/me/push');
    expect(status.subscribed).toBe(true);
    expect(status.prefs).toMatchObject({ enabled: true, social: true, messages: true });
    // With no VAPID env, the server generates and persists a key pair, so a public key is always available.
    expect(typeof status.vapidKey).toBe('string');
    expect(status.vapidKey.length).toBeGreaterThan(20);

    await a.ok('PUT', '/me/push/prefs', { messages: false });
    expect((await getPrefs(a.id)).messages).toBe(false);

    await a.ok('DELETE', '/me/push', { endpoint: sub.endpoint });
    status = await a.ok('GET', '/me/push');
    expect(status.subscribed).toBe(false);
  });
});

describe('grouped push summary', () => {
  it('summarises counts, respects preferences, and never carries content', async () => {
    const a = await person();
    const s = await summaryFor(a.id, { notifications: 2, messages: 1 });
    expect(s?.body).toContain('2');
    expect(s?.body).toContain('1');
    expect(s?.title).toBe('NEXUSFERA');

    expect(await summaryFor(a.id, { notifications: 0, messages: 0 })).toBeNull(); // nothing to say

    await setPrefs(a.id, { enabled: false });
    expect(await summaryFor(a.id, { notifications: 5, messages: 5 })).toBeNull(); // muted

    await setPrefs(a.id, { enabled: true, social: false, messages: true });
    const onlyMsg = await summaryFor(a.id, { notifications: 9, messages: 2 });
    expect(onlyMsg?.body).toContain('2');
    expect(onlyMsg?.body).not.toContain('9'); // social muted, so social count is dropped
  });

  it('enqueues a debounced push.flush when a mention notification is created', async () => {
    const [a, b] = [await person(), await person()];
    await a.ok('POST', '/posts', { body: `Hola @${b.handle}` });
    const [{ n }] = await q<{ n: string }>(`SELECT count(*) AS n FROM jobs WHERE kind='push.flush' AND payload->>'userId'=$1 AND done_at IS NULL`, [b.id]);
    expect(Number(n)).toBe(1);
  });
});
