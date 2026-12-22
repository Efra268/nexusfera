import { mkdir, open, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { one, projectRoot } from '@nexusfera/database/client';
import { AppError, rateLimit, sniffMedia } from '@nexusfera/security/guard';

export const LIMITS = { image: 8 * 1024 * 1024, video: 80 * 1024 * 1024 };
const dir = () => process.env.UPLOAD_DIR ?? path.join(projectRoot(), '.data/uploads');
const file = (id: string) => path.join(dir(), id); // id is always a database uuid, never user text

/** Drops EXIF/XMP blocks from JPEGs: phones store the GPS position of the photo there. */
export function stripJpegMetadata(b: Uint8Array): Uint8Array {
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const len = 2 + (b[i + 2] << 8 | b[i + 3]);
    if (b[i + 1] !== 0xe1) out.push(b.subarray(i, i + len));
    i += len;
  }
  out.push(b.subarray(i));
  return Buffer.concat(out);
}
export async function saveMedia(ownerId: string, bytes: Uint8Array) {
  await rateLimit(`upload:${ownerId}`, 40, 3600);
  const kind = sniffMedia(bytes);
  if (!kind) throw new AppError(415, 'bad_file_type');
  if (bytes.length > LIMITS[kind.kind]) throw new AppError(413, 'file_too_big');
  if (kind.mime === 'image/jpeg') bytes = stripJpegMetadata(bytes);
  const m = await one('INSERT INTO media(owner_id,kind,mime,bytes) VALUES ($1,$2,$3,$4) RETURNING id,kind,mime', [ownerId, kind.kind, kind.mime, bytes.length]);
  await mkdir(dir(), { recursive: true });
  await writeFile(file(m!.id), bytes);
  return m!;
}
export const deleteFiles = (ids: string[]) => Promise.all(ids.map((id) => rm(file(id), { force: true })));

/** A file is as private as the place it was shared in. */
export async function serveMedia(viewerId: string, id: string, range: string | null): Promise<Response> {
  const m = await one(
    `SELECT m.mime, m.bytes FROM media m WHERE m.id=$1 AND (m.owner_id=$2
      OR EXISTS (SELECT 1 FROM profiles WHERE avatar_id=m.id)
      OR EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id=pm.post_id LEFT JOIN communities c ON c.id=p.community_id
         WHERE pm.media_id=m.id AND p.hidden_at IS NULL AND (c.id IS NULL OR NOT c.is_private OR EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id=c.id AND cm.user_id=$2 AND cm.role<>'pending')))
      OR EXISTS (SELECT 1 FROM messages x JOIN conversation_members cm ON cm.conversation_id=x.conversation_id WHERE x.media_id=m.id AND cm.user_id=$2))`, [id, viewerId]);
  if (!m) throw new AppError(404, 'not_found');
  const total = m.bytes as number;
  const r = range?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0, end = total - 1;
  if (r && (r[1] || r[2])) {
    if (r[1]) { start = +r[1]; if (r[2]) end = Math.min(+r[2], end); } else start = Math.max(0, total - +r[2]);
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${total}` } });
    end = Math.min(end, start + 4 * 1024 * 1024 - 1);
  }
  const f = await open(file(id)).catch(() => { throw new AppError(404, 'not_found'); });
  try {
    const buf = Buffer.alloc(end - start + 1);
    await f.read(buf, 0, buf.length, start);
    return new Response(buf, {
      status: r ? 206 : 200,
      headers: { 'content-type': m.mime, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600', ...(r ? { 'content-range': `bytes ${start}-${end}/${total}` } : {}) },
    });
  } finally { await f.close(); }
}
