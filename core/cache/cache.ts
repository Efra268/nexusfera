/**
 * Small cache with two backends, chosen at runtime:
 *  - Upstash Redis over its REST API when UPSTASH_REDIS_REST_URL + _TOKEN are set (shared
 *    across all servers — the right choice on a multi-instance or sleeping-then-woken host).
 *  - An in-process TTL map otherwise (works with zero config, e.g. local dev and the free tier
 *    before Upstash keys are added).
 *
 * Every call is best-effort: a cache miss or a backend error must never break the request, so
 * failures fall through to the producer. Do NOT cache private or per-recipient data under a
 * shared key — pass a key that includes the viewer when results differ per user.
 */

type Entry = { v: unknown; exp: number };
const MAX_KEYS = 1000;
const mem = new Map<string, Entry>();

function memGet<T>(key: string): T | undefined {
  const e = mem.get(key);
  if (!e) return undefined;
  if (e.exp < Date.now()) { mem.delete(key); return undefined; }
  // refresh LRU position
  mem.delete(key);
  mem.set(key, e);
  return e.v as T;
}
function memSet(key: string, v: unknown, ttlSec: number): void {
  if (mem.size >= MAX_KEYS) { const oldest = mem.keys().next().value; if (oldest !== undefined) mem.delete(oldest); }
  mem.set(key, { v, exp: Date.now() + ttlSec * 1000 });
}

const REST_URL = process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
export const usingRedis = Boolean(REST_URL && REST_TOKEN);

async function redis(command: (string | number)[]): Promise<unknown> {
  const res = await fetch(REST_URL!, {
    method: 'POST',
    headers: { authorization: `Bearer ${REST_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`upstash ${res.status}`);
  return (await res.json() as { result: unknown }).result;
}

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  if (usingRedis) {
    try {
      const raw = await redis(['GET', key]);
      return raw == null ? undefined : (JSON.parse(String(raw)) as T);
    } catch { return memGet<T>(key); }
  }
  return memGet<T>(key);
}

export async function cacheSet(key: string, value: unknown, ttlSec: number): Promise<void> {
  if (usingRedis) {
    try { await redis(['SET', key, JSON.stringify(value), 'EX', Math.max(1, Math.round(ttlSec))]); return; }
    catch { /* fall through to memory */ }
  }
  memSet(key, value, ttlSec);
}

export async function cacheDel(key: string): Promise<void> {
  if (usingRedis) { try { await redis(['DEL', key]); return; } catch { /* ignore */ } }
  mem.delete(key);
}

/** Return the cached value for `key`, or run `producer`, cache its result for `ttlSec`, and return it. */
export async function cached<T>(key: string, ttlSec: number, producer: () => Promise<T>): Promise<T> {
  const hit = await cacheGet<T>(key);
  if (hit !== undefined) return hit;
  const fresh = await producer();
  // Never cache undefined/null — treat as "nothing to remember" so we retry next time.
  if (fresh !== undefined && fresh !== null) await cacheSet(key, fresh, ttlSec);
  return fresh;
}

/** Test-only: drop everything from the in-process map. No effect on Redis. */
export function clearMemoryCache(): void { mem.clear(); }
