import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * One small query layer over two engines:
 *  - DATABASE_URL set   -> a real PostgreSQL server (needs the pgvector extension)
 *  - DATABASE_URL unset -> embedded PostgreSQL (PGlite) in .data/, for development and tests
 * Values always travel as parameters; never interpolate user input into SQL text.
 */
export type Row = Record<string, any>;
export type Query = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
type Engine = { kind: 'pg' | 'pglite'; q: Query; tx<T>(fn: (q: Query) => Promise<T>): Promise<T>; exec(sql: string): Promise<void>; close(): Promise<void> };

export function projectRoot(): string {
  if (process.env.NEXUSFERA_ROOT) return process.env.NEXUSFERA_ROOT;
  const cwd = process.cwd();
  for (const up of ['.', '..', '../..']) { const d = path.resolve(/* turbopackIgnore: true */ cwd, up); if (existsSync(path.join(d, 'database/migrations'))) return d; }
  return cwd;
}
/** ISO text with microseconds, as PostgreSQL stores them: cutting them would make "newer than" return the same row again. */
const iso = (v: string) => new Date(v).toISOString().slice(0, -1) + (v.match(/\.(\d+)/)?.[1] ?? '').padEnd(6, '0').slice(3, 6) + 'Z';

async function openPg(url: string): Promise<Engine> {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(1184, iso as any);
  pg.types.setTypeParser(1082, (v) => v);
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL ?? 10) });
  pool.on('error', (e) => console.error('[db] idle client error', e.message));
  return {
    kind: 'pg',
    async q(sql, params) {
      const run = async () => (await pool.query(sql, params as any[])).rows as any;
      // Serverless hosts freeze the process and the database hangs up meanwhile. Reading again is always safe.
      try { return await run(); } catch (e: any) { if (/^\s*SELECT/i.test(sql) && /terminat|ECONNRESET|closed/i.test(`${e.code} ${e.message}`)) return run(); throw e; }
    },
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn(async (sql, params) => (await c.query(sql, params as any[])).rows as any);
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally { c.release(); }
    },
    exec: async (sql) => { await pool.query(sql); },
    close: () => pool.end(),
  };
}

async function openPglite(dir: string): Promise<Engine> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { vector } = await import('@electric-sql/pglite-pgvector');
  if (!dir.startsWith('memory:')) mkdirSync(path.dirname(dir), { recursive: true });
  const db = await PGlite.create(dir, { extensions: { vector }, parsers: { 1184: iso, 1082: (v: string) => v } });
  return {
    kind: 'pglite',
    q: async (sql, params) => (await db.query(sql, params as any[])).rows as any,
    tx: (fn) => db.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any)) as any,
    exec: async (sql) => { await db.exec(sql); },
    close: () => db.close(),
  };
}

async function migrate(e: Engine) {
  const dir = path.join(projectRoot(), 'database/migrations');
  await e.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if ((await e.q('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).length) continue;
    // The lock and the ledger row live in the same transaction, so parallel servers apply each file once.
    const body = readFileSync(path.join(dir, name), 'utf8');
    await e.exec(`BEGIN; SELECT pg_advisory_xact_lock(727274);
      DO $nx$ BEGIN IF EXISTS (SELECT 1 FROM schema_migrations WHERE name='${name}') THEN RAISE EXCEPTION 'already-applied'; END IF; END $nx$;
      ${body}
      INSERT INTO schema_migrations(name) VALUES ('${name}'); COMMIT;`).catch(async (err) => {
      await e.exec('ROLLBACK').catch(() => {});
      if (!String(err?.message).includes('already-applied')) throw err;
    });
  }
}

const g = globalThis as unknown as { __nxdb?: Promise<Engine> };
export function engine(): Promise<Engine> {
  return (g.__nxdb ??= (async () => {
    const url = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL;
    if (!url && process.env.NODE_ENV === 'production' && process.env.ALLOW_EMBEDDED_DB !== '1')
      throw new Error('DATABASE_URL is required in production (set ALLOW_EMBEDDED_DB=1 to try the build locally).');
    const e = url ? await openPg(url) : await openPglite(process.env.PGLITE_DIR ?? path.join(projectRoot(), '.data/pg'));
    await migrate(e);
    // For hosts without a console. An account id, never an email: anyone could sign up with someone else's email.
    if (process.env.ADMIN_USER_ID) await e.q(`UPDATE users SET role='admin' WHERE id::text=$1 AND role<>'admin'`, [process.env.ADMIN_USER_ID]);
    if (process.env.ADMIN_USER_ID) await e.q(`UPDATE profiles SET verified=$2 WHERE user_id::text=$1 AND verified IS NULL`, [process.env.ADMIN_USER_ID, JSON.stringify({ kind: 'founder', topic: null, title: 'NEXUSFERA', since: new Date().toISOString() })]);
    return e;
  })().catch((err) => { g.__nxdb = undefined; throw err; }));
}
export const q: Query = async (sql, params) => (await engine()).q(sql, params);
export const one = async <T = Row>(sql: string, params?: unknown[]): Promise<T | undefined> => (await q<T>(sql, params))[0];
export const tx = async <T>(fn: (q: Query) => Promise<T>): Promise<T> => (await engine()).tx(fn);
export const closeDb = async () => { if (g.__nxdb) { await (await g.__nxdb).close(); g.__nxdb = undefined; } };
export const toVector = (v: number[]) => `[${v.map((x) => +x.toFixed(6)).join(',')}]`;
