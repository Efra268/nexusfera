import { one, q, toVector } from '@nexusfera/database/client';
import { AppError, rateLimit, sniffMedia } from '@nexusfera/security/guard';
import { scanUpload } from '@nexusfera/security/scan';
import { readImageText } from './ocr';
import { emit, on } from '@nexusfera/core/event-system/bus';
import { embed } from '@nexusfera/integrations/embeddings';
import type { Me } from '../auth/auth';

// Index a material by meaning after upload, so search finds it even by a synonym.
on('material.saved', async ({ id, text }) => {
  const e = await embed(text);
  await q('UPDATE materials SET embedding=$2::vector, embedding_model=$3 WHERE id=$1', [id, toVector(e.vector), e.model]);
});

export const MAX_MATERIAL = (Number(process.env.AI_MAX_UPLOAD_MB) || 50) * 1024 * 1024; // max per study file; cap bills via AI_MAX_UPLOAD_MB
const MAX_UNPACKED = 30 * 1024 * 1024;
const MAX_ENTRIES = 5_000, MAX_PAGES = 600; // an office file or PDF beyond these is not study notes
const MAX_CHARS = 60_000; // how much extracted text we keep per material
const isPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // "%PDF"
const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04; // "PK\x03\x04": pptx, docx, odp…

const decodeEntities = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&'); // last, so it never double-decodes
/** Turns one office XML part into plain text: paragraph tags become line breaks, every other tag is dropped. */
function xmlText(xml: string, paraTags: string[]): string {
  xml = xml.replace(/<a:br\s*\/?>/g, '\n').replace(/<text:line-break\s*\/?>/g, '\n');
  for (const tag of paraTags) xml = xml.split(`</${tag}>`).join('\n');
  return decodeEntities(xml.replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ');
}
/** Slides (.pptx/.odp), documents (.docx/.odt) and the like are ZIPs of XML; read only the text parts, skipping images. */
async function fromOffice(bytes: Uint8Array): Promise<string> {
  const { unzipSync, strFromU8 } = await import('fflate');
  // Only the parts that hold text, and never more than MAX_UNPACKED in total (zip bombs).
  let unpacked = 0, entries = 0;
  const files = unzipSync(bytes, { filter: (f) => {
    if (++entries > MAX_ENTRIES) throw new AppError(413, 'file_too_big');
    if (!/^(ppt\/slides\/slide\d+\.xml|word\/document\.xml|content\.xml)$/.test(f.name)) return false;
    if ((unpacked += f.originalSize) > MAX_UNPACKED) throw new AppError(413, 'file_too_big');
    return true;
  } });
  const slides = Object.keys(files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.match(/\d+/)![0], 10) - parseInt(b.match(/\d+/)![0], 10));
  if (slides.length) return slides.map((n) => xmlText(strFromU8(files[n]), ['a:p'])).join('\n\n'); // PowerPoint
  if (files['word/document.xml']) return xmlText(strFromU8(files['word/document.xml']), ['w:p']); // Word
  if (files['content.xml']) return xmlText(strFromU8(files['content.xml']), ['text:p', 'text:h']); // OpenDocument
  throw new AppError(422, 'bad_material');
}

/** Pull readable text out of a PDF, a slide deck or office document, or a plain-text/Markdown file. Other formats are rejected. */
async function extract(bytes: Uint8Array): Promise<string> {
  if (isPdf(bytes)) {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const doc = await getDocumentProxy(bytes.slice()); // pdf.js takes ownership of the buffer it is given
    if (doc.numPages > MAX_PAGES) throw new AppError(413, 'file_too_big');
    const { text } = await extractText(doc, { mergePages: true });
    return text;
  }
  if (isZip(bytes)) return fromOffice(bytes);
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (/\u0000/.test(text.slice(0, 4096))) throw new AppError(415, 'bad_file_type'); // binary, not notes
  return text;
}

export async function saveMaterial(me: Me, bytes: Uint8Array, subject: string, title: string) {
  await rateLimit(`material:${me.id}`, 30, 3600);
  if (bytes.length > MAX_MATERIAL) throw new AppError(413, 'file_too_big');
  const image = sniffMedia(bytes);
  if (image && (image.kind !== 'image' || image.mime === 'image/gif')) throw new AppError(415, 'bad_file_type');
  await scanUpload(bytes, image?.mime ?? (isPdf(bytes) ? 'application/pdf' : 'application/octet-stream'), me.id);
  const tidy = (t: string) => t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  let text: string;
  if (image) text = tidy(await readImageText(me, bytes, image.mime));
  else {
    try { text = tidy(await extract(bytes)); }
    catch (e) { if (e instanceof AppError) throw e; throw new AppError(422, 'bad_material'); }
    if (text.length < 20 && isPdf(bytes)) text = tidy(await readImageText(me, bytes, 'application/pdf')); // a scan
  }
  if (text.length < 20) throw new AppError(422, 'empty_material'); // nothing readable
  text = text.slice(0, MAX_CHARS);
  const m = await one(
    'INSERT INTO materials(user_id,subject,title,text,chars) VALUES ($1,$2,$3,$4,$5) RETURNING id,subject,title,chars,created_at',
    [me.id, subject, title, text, text.length],
  );
  await emit('material.saved', { id: (m as { id: string }).id, text: `${title} ${subject} ${text.slice(0, 4000)}` });
  return m;
}

export const listMaterials = (me: Me) =>
  q('SELECT id,subject,title,chars,created_at FROM materials WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100', [me.id]);

/** Hybrid search over the user's own materials: keyword (tsvector) blended with meaning (embedding). */
export async function searchMaterials(me: Me, text: string) {
  const e = await embed(text);
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  return q(
    `SELECT id, subject, title FROM (
       SELECT id, subject, title,
         (CASE WHEN embedding_model=$5 THEN 1-(embedding <=> $4::vector) ELSE 0 END) AS sim,
         ts_rank(to_tsvector('simple', title || ' ' || subject || ' ' || text), plainto_tsquery('simple', $2)) AS lex
       FROM materials WHERE user_id=$1 AND (
         to_tsvector('simple', title || ' ' || subject || ' ' || text) @@ plainto_tsquery('simple', $2)
         OR title ILIKE $3 OR subject ILIKE $3 OR text ILIKE $3
         OR (embedding_model=$5 AND (embedding <=> $4::vector) < 0.55))
     ) s ORDER BY sim*0.6 + LEAST(lex,1)*0.4 DESC, title LIMIT 20`,
    [me.id, text, like, toVector(e.vector), e.model],
  );
}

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
