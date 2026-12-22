import { mkdir, open, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { projectRoot } from '@nexusfera/database/client';

/** Where files live. MEDIA_STORAGE=netlify uses Netlify Blobs; otherwise a folder on disk. Keys never contain user text. */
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
export const storage = (): Storage => (process.env.MEDIA_STORAGE === 'netlify' ? netlify : disk);
