import { one, q } from '@nexusfera/database/client';
import { AppError, rateLimit, sniffAudio, sniffMedia } from '@nexusfera/security/guard';
import { enqueue } from '@nexusfera/core/jobs/queue';
import { scanUpload } from '@nexusfera/security/scan';
import { transcribe } from '@nexusfera/integrations/transcribe';
import { storage } from './storage';
import { VISIBLE as STORY_VISIBLE } from '../social-network/stories';

export const LIMITS = { image: 8 * 1024 * 1024, video: 80 * 1024 * 1024, audio: 12 * 1024 * 1024 };
/** Size of every part but the last, and the most a single answer carries. */
export const PART = 4 * 1024 * 1024;
const key = (id: string, part: number) => (part ? `${id}.${part}` : id); // id is always a database uuid, never user text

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
/** Stores a whole file, or the first part of one of `total` bytes. */
export async function saveMedia(ownerId: string, bytes: Uint8Array, total = bytes.length) {
  await rateLimit(`upload:${ownerId}`, 40, 3600);
  const kind = sniffMedia(bytes);
  if (!kind) throw new AppError(415, 'bad_file_type');
  if (total > LIMITS[kind.kind]) throw new AppError(413, 'file_too_big');
  const parts = total > bytes.length ? Math.ceil(total / PART) : 1;
  if (parts > 1 && bytes.length !== PART) throw new AppError(400, 'bad_part');
  if (kind.mime === 'image/jpeg') {
    if (parts > 1) throw new AppError(413, 'file_too_big'); // its hidden location could not be removed
    bytes = stripJpegMetadata(bytes);
  }
  if (parts === 1) await scanUpload(bytes, kind.mime, ownerId); // a file in parts is scanned once it is whole
  const m = await one('INSERT INTO media(owner_id,kind,mime,bytes,parts) VALUES ($1,$2,$3,$4,$5) RETURNING id,kind,mime,parts,received', [ownerId, kind.kind, kind.mime, parts > 1 ? total : bytes.length, parts]);
  await storage().put(key(m!.id, 0), bytes);
  return m!;
}
/** Stores a voice note (single part) and queues its transcription for subtitles. */
export async function saveAudio(ownerId: string, bytes: Uint8Array) {
  await rateLimit(`upload:${ownerId}`, 40, 3600);
  const kind = sniffAudio(bytes);
  if (!kind) throw new AppError(415, 'bad_file_type');
  if (bytes.length > LIMITS.audio) throw new AppError(413, 'file_too_big');
  await scanUpload(bytes, kind.mime, ownerId);
  const m = await one('INSERT INTO media(owner_id,kind,mime,bytes,parts) VALUES ($1,$2,$3,$4,1) RETURNING id,kind,mime,parts,received', [ownerId, 'audio', kind.mime, bytes.length]);
  await storage().put(key(m!.id, 0), bytes);
  await enqueue('audio.transcribe', { mediaId: m!.id }, { dedupe: `tr:${m!.id}` });
  return m!;
}
export async function savePart(ownerId: string, id: string, n: number, bytes: Uint8Array) {
  const m = await one('SELECT mime,bytes,parts,received FROM media WHERE id=$1 AND owner_id=$2', [id, ownerId]);
  if (!m) throw new AppError(404, 'not_found');
  if (n !== m.received || n >= m.parts || bytes.length !== Math.min(PART, m.bytes - n * PART)) throw new AppError(400, 'bad_part');
  await storage().put(key(id, n), bytes);
  if (n + 1 === m.parts && process.env.UPLOAD_SCAN_URL) {
    // Checked before the file is marked complete, so a rejected one is never served.
    const whole: Buffer[] = [];
    for (let i = 0; i < m.parts; i++) whole.push((await storage().read(key(id, i), 0, PART))!);
    try { await scanUpload(Buffer.concat(whole), m.mime, ownerId); }
    catch (e) { await deleteFiles([{ id, parts: m.parts }]); await q('DELETE FROM media WHERE id=$1', [id]); throw e; }
  }
  await q('UPDATE media SET received=$2 WHERE id=$1 AND received=$3', [id, n + 1, n]);
}
/** Transcribe a stored voice note into subtitles. Idempotent; a no-op if the key is unset. */
export async function transcribeMedia(mediaId: string) {
  const m = await one('SELECT id,mime,bytes,parts,received FROM media WHERE id=$1 AND kind=$2', [mediaId, 'audio']);
  if (!m || m.received !== m.parts) return;
  const buf = await storage().read(key(m.id, 0), 0, m.bytes);
  if (!buf) return;
  const tr = await transcribe(new Uint8Array(buf), m.mime);
  if (tr) await q('UPDATE media SET transcript=$2, transcript_lang=$3 WHERE id=$1', [m.id, tr.text, tr.lang]);
}
export async function deleteFiles(files: { id: string; parts: number }[]) {
  await Promise.all(files.flatMap((f) => Array.from({ length: f.parts }, (_, n) => storage().remove(key(f.id, n)))));
}

/** A file is as private as the place it was shared in. */
export async function serveMedia(viewerId: string, id: string, range: string | null): Promise<Response> {
  const m = await one(
    `SELECT m.mime, m.bytes, m.parts FROM media m WHERE m.id=$1 AND m.received=m.parts AND (m.owner_id=$2
      OR EXISTS (SELECT 1 FROM profiles WHERE avatar_id=m.id)
      OR EXISTS (SELECT 1 FROM profiles WHERE cover_id=m.id::text)
      OR EXISTS (SELECT 1 FROM stories s WHERE s.media_id=m.id AND ${STORY_VISIBLE.replaceAll('$1', '$2')})
      OR EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id=pm.post_id LEFT JOIN communities c ON c.id=p.community_id
         WHERE pm.media_id=m.id AND p.hidden_at IS NULL AND (c.id IS NULL OR NOT c.is_private OR EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id=c.id AND cm.user_id=$2 AND cm.role<>'pending')))
      OR EXISTS (SELECT 1 FROM comments cc JOIN posts p ON p.id=cc.post_id LEFT JOIN communities c ON c.id=p.community_id
         WHERE cc.media_id=m.id AND cc.hidden_at IS NULL AND p.hidden_at IS NULL AND (c.id IS NULL OR NOT c.is_private OR EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id=c.id AND cm.user_id=$2 AND cm.role<>'pending')))
      OR EXISTS (SELECT 1 FROM messages x JOIN conversation_members cm ON cm.conversation_id=x.conversation_id WHERE x.media_id=m.id AND cm.user_id=$2 AND x.created_at>=cm.joined_at))`, [id, viewerId]);
  if (!m) throw new AppError(404, 'not_found');
  const total = m.bytes as number;
  const r = range?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0, end = total - 1;
  if (r && (r[1] || r[2])) {
    if (r[1]) { start = +r[1]; if (r[2]) end = Math.min(+r[2], end); } else start = Math.max(0, total - +r[2]);
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${total}` } });
    end = Math.min(end, start + PART - 1, m.parts > 1 ? (Math.floor(start / PART) + 1) * PART - 1 : end);
  }
  const headers = { 'content-type': m.mime, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600', ...(r ? { 'content-range': `bytes ${start}-${end}/${total}` } : {}) };
  const read = async (from: number, to: number) => {
    const part = m.parts > 1 ? Math.floor(from / PART) : 0;
    const buf = await storage().read(key(id, part), from - part * PART, to - from + 1);
    if (!buf) throw new AppError(404, 'not_found');
    return buf;
  };
  if (r || m.parts === 1) return new Response(new Uint8Array(await read(start, end)), { status: r ? 206 : 200, headers });
  let at = 0;
  return new Response(new ReadableStream({
    async pull(c) { if (at >= total) return c.close(); const to = Math.min(at + PART, total) - 1; c.enqueue(await read(at, to)); at = to + 1; },
  }), { headers });
}
