import { one, q } from '@nexusfera/database/client';
import { AppError, rateLimit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';

export const MAX_MATERIAL = 10 * 1024 * 1024; // 10 MiB per file
const MAX_CHARS = 60_000; // how much extracted text we keep per material
const isPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // "%PDF"

/** Pull readable text out of a PDF or a plain-text/Markdown file. Other formats are rejected. */
async function extract(bytes: Uint8Array): Promise<string> {
  if (isPdf(bytes)) {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const doc = await getDocumentProxy(bytes);
    const { text } = await extractText(doc, { mergePages: true });
    return text;
  }
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (/\u0000/.test(text.slice(0, 4096))) throw new AppError(415, 'bad_file_type'); // binary, not notes
  return text;
}

export async function saveMaterial(me: Me, bytes: Uint8Array, subject: string, title: string) {
  await rateLimit(`material:${me.id}`, 30, 3600);
  if (bytes.length > MAX_MATERIAL) throw new AppError(413, 'file_too_big');
  let text: string;
  try { text = (await extract(bytes)).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }
  catch (e) { if (e instanceof AppError) throw e; throw new AppError(422, 'bad_material'); }
  if (text.length < 20) throw new AppError(422, 'empty_material'); // scanned images carry no text
  text = text.slice(0, MAX_CHARS);
  return one(
    'INSERT INTO materials(user_id,subject,title,text,chars) VALUES ($1,$2,$3,$4,$5) RETURNING id,subject,title,chars,created_at',
    [me.id, subject, title, text, text.length],
  );
}

export const listMaterials = (me: Me) =>
  q('SELECT id,subject,title,chars,created_at FROM materials WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100', [me.id]);

/** The full text, only to its owner. Used to build exercises from the material. */
export async function materialText(me: Me, id: string) {
  const m = await one('SELECT subject,title,text FROM materials WHERE id=$1 AND user_id=$2', [id, me.id]);
  if (!m) throw new AppError(404, 'not_found');
  return m as { subject: string; title: string; text: string };
}

export async function deleteMaterial(me: Me, id: string) {
  const m = await one('DELETE FROM materials WHERE id=$1 AND user_id=$2 RETURNING id', [id, me.id]);
  if (!m) throw new AppError(404, 'not_found');
  return { ok: true };
}
