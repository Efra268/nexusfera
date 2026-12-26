import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { cacheDel, clearMemoryCache } from '@nexusfera/core/cache/cache';
import { fxConvert, fxHistory } from '@nexusfera/modules/education/fx';
import { person } from './helpers';

// Divisas (currency converter): cross-rate conversion from cached daily rates and the ~30-day chart.
const realFetch = global.fetch;
const RATES = { result: 'success', time_last_update_utc: 'Fri, 26 Dec 2026 00:00:01 +0000', rates: { USD: 1, EUR: 0.9, MXN: 17, JPY: 150, nonsense: 1 } };
const SERIES = { rates: { '2026-12-20': { EUR: 0.88 }, '2026-12-22': { EUR: 0.9 }, '2026-12-21': { EUR: 0.89 } } };

function stub(handler: (url: string) => { status?: number; body: unknown }) {
  global.fetch = (async (input: any) => {
    const url = String(input);
    const { status = 200, body } = handler(url);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as any;
}

beforeEach(() => { clearMemoryCache(); });
afterEach(() => { global.fetch = realFetch; });
afterAll(async () => { await closeDb(); });

describe('currency converter (Divisas)', () => {
  it('converts across currencies via the USD cross-rate, as shown next to another currency', async () => {
    stub(() => ({ body: RATES }));
    const r = await fxConvert({ from: 'EUR', to: 'MXN', amount: 10 });
    expect(r.rate).toBeCloseTo(17 / 0.9, 6);           // 1 EUR in MXN
    expect(r.value).toBeCloseTo(10 * (17 / 0.9), 6);   // 10 EUR in MXN
    expect(r.inverse).toBeCloseTo(0.9 / 17, 6);        // 1 MXN in EUR
  });

  it('rejects malformed currency codes and unknown currencies', async () => {
    stub(() => ({ body: RATES }));
    await expect(fxConvert({ from: 'US', to: 'EUR' })).rejects.toMatchObject({ status: 422 });
    await expect(fxConvert({ from: 'USD', to: 'XXX' })).rejects.toMatchObject({ status: 404 });
  });

  it('builds a time-ordered series for the fluctuation chart, and reports unsupported pairs', async () => {
    stub(() => ({ body: SERIES }));
    const h = await fxHistory({ from: 'USD', to: 'EUR' });
    expect(h.supported).toBe(true);
    expect(h.points.map((p) => p.d)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(h.points.map((p) => p.v)).toEqual([0.88, 0.89, 0.9]);
    clearMemoryCache();
    stub(() => ({ status: 404, body: { message: 'not found' } }));
    const none = await fxHistory({ from: 'USD', to: 'ZZZ' });
    expect(none.supported).toBe(false);
    expect(none.points).toEqual([]);
  });

  it('serves the list and a conversion through the API', async () => {
    stub((url) => (url.includes('frankfurter') ? { body: SERIES } : { body: RATES }));
    const c = await person();
    const list = await c.ok('GET', '/study/fx');
    expect(list.codes).toContain('EUR');
    expect(list.codes).not.toContain('nonsense'); // lowercase keys are dropped
    expect([...list.codes]).toEqual([...list.codes].sort());
    const conv = await c.ok('GET', '/study/fx/convert?from=USD&to=JPY&amount=2');
    expect(conv.value).toBeCloseTo(300, 6);
  });

  it('serves the last-known-good rates (flagged stale) when the provider is down after the fresh TTL', async () => {
    stub(() => ({ body: RATES }));
    const good = await fxConvert({ from: 'EUR', to: 'MXN', amount: 10 });
    expect(good.stale).toBe(false);
    cacheDel('fx.rates.v2'); // the fresh copy expires; the 30-day last-good copy remains
    stub(() => ({ status: 503, body: { message: 'down' } }));
    const stale = await fxConvert({ from: 'EUR', to: 'MXN', amount: 10 });
    expect(stale.stale).toBe(true);
    expect(stale.value).toBeCloseTo(good.value, 6); // same rates, served from cache
  });

  it('raises fx_unreachable only on a cold start with nothing cached', async () => {
    clearMemoryCache();
    stub(() => ({ status: 503, body: {} }));
    await expect(fxConvert({ from: 'USD', to: 'EUR' })).rejects.toMatchObject({ status: 502 });
  });
});
