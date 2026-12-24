import { one, q } from '@nexusfera/database/client';

export class AppError extends Error {
  constructor(public status: number, public code: string, message?: string) { super(message ?? code); }
}
/** Fixed-window limiter kept in the database so it holds across server instances. */
export async function rateLimit(key: string, max: number, seconds: number) {
  const r = await one<{ hits: number }>(
    `INSERT INTO rate_limits(key,hits,resets_at) VALUES ($1,1,now()+make_interval(secs=>$2))
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN rate_limits.resets_at < now() THEN 1 ELSE rate_limits.hits+1 END,
       resets_at = CASE WHEN rate_limits.resets_at < now() THEN now()+make_interval(secs=>$2) ELSE rate_limits.resets_at END
     RETURNING hits`, [key, seconds]);
  if (r!.hits > max) throw new AppError(429, 'rate_limited');
}
export async function audit(event: string, o: { userId?: string | null; severity?: 'info' | 'warning' | 'critical'; detail?: object } = {}) {
  await q('INSERT INTO audit_log(user_id,event,severity,detail) VALUES ($1,$2,$3,$4)',
    [o.userId ?? null, event, o.severity ?? 'info', JSON.stringify(o.detail ?? {})]);
}
/** Trust the file's own bytes, not the name or declared type. SVG/HTML are never accepted. */
export function sniffMedia(b: Uint8Array): { kind: 'image' | 'video'; mime: string } | null {
  const s = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: 'image', mime: 'image/jpeg' };
  if (s(0, 8) === '\x89PNG\r\n\x1a\n') return { kind: 'image', mime: 'image/png' };
  if (s(0, 6) === 'GIF87a' || s(0, 6) === 'GIF89a') return { kind: 'image', mime: 'image/gif' };
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return { kind: 'image', mime: 'image/webp' };
  if (s(4, 4) === 'ftyp' && !/^(avif|heic|mif1|qt  )/.test(s(8, 4))) return { kind: 'video', mime: 'video/mp4' };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: 'video', mime: 'video/webm' };
  return null;
}

/** Sniffs a voice-note container for the dedicated audio endpoint. WebM/Ogg are treated as audio here. */
export function sniffAudio(b: Uint8Array): { kind: 'audio'; mime: string } | null {
  const s = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  if (s(0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg' };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: 'audio', mime: 'audio/webm' };
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WAVE') return { kind: 'audio', mime: 'audio/wav' };
  if (s(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return { kind: 'audio', mime: 'audio/mpeg' };
  if (s(4, 4) === 'ftyp' && /^(M4A|mp4|isom|dash)/.test(s(8, 4))) return { kind: 'audio', mime: 'audio/mp4' };
  return null;
}
