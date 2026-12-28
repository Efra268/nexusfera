import { afterAll, describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { closeDb, q } from '@nexusfera/database/client';
import { clientIp } from '@nexusfera/modules/api/routes';
import { DEFAULT_ROUTES } from '@nexusfera/core/model-router/config';
import { providers } from '@nexusfera/integrations/registry';
import { minorBirthdate, person } from './helpers';

afterAll(closeDb);
const req = (h: Record<string, string>) => new Request('http://nx.test', { headers: h });

describe('visitor address behind proxies', () => {
  it('never takes a shared private proxy address as the visitor', () => {
    process.env.TRUST_PROXY = '1';
    expect(clientIp(req({ 'x-forwarded-for': '203.0.113.9, 10.25.1.2' }))).toBe('203.0.113.9');
    expect(clientIp(req({ 'x-forwarded-for': '10.0.0.1' }))).toBe('');
    process.env.RENDER = 'true';
    expect(clientIp(req({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '1.2.3.4, 172.68.0.1, 10.25.1.2' }))).toBe('198.51.100.7');
    delete process.env.RENDER; delete process.env.TRUST_PROXY;
    expect(clientIp(req({ 'x-forwarded-for': '203.0.113.9' }))).toBe('');
  });
});

describe('uploads and payments', () => {
  it('rejects an office file that unpacks into far more than it weighs', async () => {
    const u = await person();
    const bomb = zipSync({ 'word/document.xml': strToU8('<w:p>' + 'a'.repeat(31 * 1024 * 1024) + '</w:p>') });
    expect(bomb.length).toBeLessThan(200_000);
    const r = await u.raw('POST', '/learn/materials?subject=Bio&title=bomba.docx', bomb);
    expect(r.status).toBe(413);
  });
  it('does not let a minor start a payment, and deletes accounts that never paid', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake'; process.env.STRIPE_PRICE_PREMIUM = 'price_fake';
    const child = await person({ birthdate: minorBirthdate() });
    expect(await child.call('POST', '/billing/checkout')).toMatchObject({ status: 403, data: { error: 'adults_only' } });
    await child.ok('POST', '/me/delete', { password: 'correct horse battery' });
    expect(await q('SELECT 1 FROM users WHERE id=$1', [child.id])).toHaveLength(0);
    delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_PRICE_PREMIUM;
  });
});

describe('AI providers', () => {
  it('keeps every default route on a known provider, within the control center limit, without removed models', () => {
    for (const tier of ['fast', 'deep'] as const) {
      expect(DEFAULT_ROUTES[tier].length).toBeLessThanOrEqual(12);
      for (const r of DEFAULT_ROUTES[tier]) expect(providers[r.provider], r.provider).toBeTruthy();
      expect(DEFAULT_ROUTES[tier][0].provider).toBe('gemini');
    }
    expect(JSON.stringify(DEFAULT_ROUTES)).not.toContain('nemotron-3-ultra-550b-a55b:free');
  });
  it('turns Cloudflare on only with both its account and its token', () => {
    expect(providers.cloudflare.configured()).toBe(false);
    process.env.CLOUDFLARE_AI_TOKEN = 't';
    expect(providers.cloudflare.configured()).toBe(false);
    process.env.CLOUDFLARE_ACCOUNT_ID = 'a';
    expect(providers.cloudflare.configured()).toBe(true);
    delete process.env.CLOUDFLARE_AI_TOKEN; delete process.env.CLOUDFLARE_ACCOUNT_ID;
  });
});
