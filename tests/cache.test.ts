import { beforeEach, describe, expect, it } from 'vitest';
import { cached, cacheDel, cacheGet, cacheSet, clearMemoryCache } from '@nexusfera/core/cache/cache';

beforeEach(clearMemoryCache);

describe('cache', () => {
  it('stores and reads a value', async () => {
    await cacheSet('k1', { a: 1 }, 60);
    expect(await cacheGet<{ a: number }>('k1')).toEqual({ a: 1 });
    expect(await cacheGet('missing')).toBeUndefined();
  });

  it('runs the producer once, then serves from cache', async () => {
    let calls = 0;
    const run = () => cached('k2', 60, async () => { calls++; return calls; });
    expect(await run()).toBe(1);
    expect(await run()).toBe(1); // cached, producer not called again
    expect(calls).toBe(1);
  });

  it('recomputes once the entry is no longer fresh', async () => {
    let calls = 0;
    const run = () => cached('k3', -1, async () => { calls++; return calls; }); // negative TTL: always stale
    await run();
    const second = await run();
    expect(second).toBe(2); // recomputed because the entry was not fresh
  });

  it('forgets a deleted key', async () => {
    await cacheSet('k4', 'v', 60);
    await cacheDel('k4');
    expect(await cacheGet('k4')).toBeUndefined();
  });
});
