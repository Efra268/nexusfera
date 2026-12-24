import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';

/** Built-in sticker names, served as /stickers/<name>.svg by the web app. */
export const BUILTIN = ['heart', 'laugh', 'wow', 'sad', 'fire', 'party', 'clap', 'thumbsup', 'star', 'cry', 'love', 'cool'] as const;

/**
 * Validate a sticker reference against the sender. Returns the reference to store, or
 * throws. "p:<name>" is a built-in; "m:<uuid>" is one of the sender's own images.
 */
export async function validateSticker(me: Me, ref: string): Promise<string> {
  if (ref.startsWith('p:')) {
    if (!(BUILTIN as readonly string[]).includes(ref.slice(2))) throw new AppError(400, 'bad_sticker');
    return ref;
  }
  if (ref.startsWith('m:')) {
    const mediaId = ref.slice(2);
    if (!/^[0-9a-f-]{36}$/i.test(mediaId)) throw new AppError(400, 'bad_sticker');
    if (!(await one('SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND received=parts', [mediaId, me.id]))) throw new AppError(400, 'bad_sticker');
    return ref;
  }
  throw new AppError(400, 'bad_sticker');
}

/** The viewer's own saved stickers (newest first) and the built-in set. */
export async function listStickers(me: Me) {
  const mine = await q<{ id: string; media_id: string }>('SELECT id, media_id FROM stickers WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100', [me.id]);
  return { builtin: BUILTIN, mine };
}

/** Save an uploaded image as one of the user's stickers. */
export async function createSticker(me: Me, mediaId: string) {
  if (!(await one('SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND received=parts', [mediaId, me.id]))) throw new AppError(400, 'bad_media');
  if ((await one<{ n: number }>('SELECT count(*)::int AS n FROM stickers WHERE owner_id=$1', [me.id]))!.n >= 100) throw new AppError(400, 'too_many_stickers');
  const [s] = await q<{ id: string; media_id: string }>('INSERT INTO stickers(owner_id,media_id) VALUES ($1,$2) RETURNING id, media_id', [me.id, mediaId]);
  return s;
}

export async function deleteSticker(me: Me, id: string) {
  if (!(await q('DELETE FROM stickers WHERE id=$1 AND owner_id=$2 RETURNING id', [id, me.id])).length) throw new AppError(404, 'not_found');
  return { ok: true };
}
