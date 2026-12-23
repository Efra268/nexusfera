import { mkdir, open, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { projectRoot, q } from '@nexusfera/database/client';

/** Where files live. MEDIA_STORAGE=db (default) keeps bytes in Postgres so they survive restarts; =netlify uses Netlify Blobs; =disk a local folder (ephemeral on most hosts). Keys never contain user text. */
type Storage = { put(key: string, b: Uint8Array): Promise<void>; read(key: string, start: number, length: number): Promise<Buffer | null>; remove(key: string): Promise<void> };
const dir = () => process.env.UPLOAD_DIR ?? path.join(projectRoot(), '.data/uploads');
const disk: Storage = {
  async put(key, b) { await mkdir(dir(), { recursive: true }); await writeFile(path.join(dir(), key), b); },
  async read(key, start, length) {
    const f = await open(path.join(dir(), key)).catch(() => null);
    if (!f) return null;
    try { const buf = Buffer.alloc(length); const { bytesRead } = await f.read(buf, 0, length, start); return buf.subarray(0, bytesRead); } finally { await f.close(); }
  },
  remove: (key) => rm(path.join(dir(), key), { force: true }),
};
const blobs = async () => (await import('@netlify/blobs')).getStore({ name: 'media', consistency: 'strong' });
const netlify: Storage = {
  async put(key, b) { await (await blobs()).set(key, b.slice().buffer as ArrayBuffer); },
  async read(key, start, length) { const b = await (await blobs()).get(key, { type: 'arrayBuffer' }); return b && Buffer.from(b).subarray(start, start + length); },
  async remove(key) { await (await blobs()).delete(key); },
};
/** Bytes in Postgres: one row per file or 4 MiB part. Survives host restarts that wipe local disk. */
const db: Storage = {
  async put(key, b) { await q('INSERT INTO blobs(key,data) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET data=excluded.data', [key, Buffer.from(b)]); },
  async read(key, start, length) {
    const rows = await q('SELECT substring(data from $2 for $3) AS chunk FROM blobs WHERE key=$1', [key, start + 1, length]);
    return rows.length ? Buffer.from(rows[0].chunk) : null;
  },
  async remove(key) { await q('DELETE FROM blobs WHERE key=$1', [key]); },
};
/** Cloudflare R2 (S3-compatible). Credentials come from R2_* env vars; files live outside the database. */
let r2client: { c: any; base: string } | null = null;
const r2sign = async () => {
  if (!r2client) {
    const { AwsClient } = await import('aws4fetch');
    const acct = process.env.R2_ACCOUNT_ID, bucket = process.env.R2_BUCKET;
    if (!acct || !bucket || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) throw new Error('R2 is not configured');
    r2client = { c: new AwsClient({ accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY, region: 'auto', service: 's3' }), base: `https://${acct}.r2.cloudflarestorage.com/${bucket}` };
  }
  return r2client;
};
const r2url = (base: string, key: string) => `${base}/${encodeURIComponent(key)}`;
const r2fail = async (what: string, r: Response) => {
  const body = await r.text().catch(() => '');
  const msg = `r2 ${what} ${r.status}: ${body.slice(0, 300)}`;
  console.error('[r2]', msg);
  return new Error(msg);
};
const r2: Storage = {
  async put(key, b) { const { c, base } = await r2sign(); const r = await c.fetch(r2url(base, key), { method: 'PUT', body: Buffer.from(b), headers: { 'content-length': String(b.length) } }); if (!r.ok) throw await r2fail('put', r); },
  async read(key, start, length) {
    const { c, base } = await r2sign();
    const r = await c.fetch(r2url(base, key), { headers: { range: `bytes=${start}-${start + length - 1}` } });
    if (r.status === 404 || r.status === 416) return null;
    if (r.status !== 200 && r.status !== 206) throw await r2fail('read', r);
    return Buffer.from(await r.arrayBuffer());
  },
  async remove(key) { const { c, base } = await r2sign(); const r = await c.fetch(r2url(base, key), { method: 'DELETE' }); if (!r.ok && r.status !== 404) throw await r2fail('remove', r); },
};
export const storage = (): Storage => {
  switch (process.env.MEDIA_STORAGE) {
    case 'netlify': return netlify;
    case 'disk': return disk;
    case 'r2': return r2;
    default: return db;
  }
};
