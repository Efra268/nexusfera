import { createHash } from 'node:crypto';

export const DIMENSIONS = 384;
export type Embedding = { model: string; vector: number[] };
const STOP = new Set('de la que el en y a los del se las por un para con no una su al lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre the of and to in is it for on that this with as are be by an or from at was le les des et est une dans pour qui sur au aux ne pas ce il elle son sa ses par plus avec tout'.split(' '));

/**
 * Local fallback: hashed words and character trigrams. It captures shared vocabulary,
 * NOT meaning, so "coche" and "automóvil" stay apart. Used when no embedding API is configured.
 */
export function lexicalEmbedding(text: string): number[] {
  const v = new Array(DIMENSIONS).fill(0);
  const add = (token: string, w: number) => {
    const h = createHash('md5').update(token).digest();
    v[h.readUInt32LE(0) % DIMENSIONS] += (h[4] & 1 ? 1 : -1) * w;
  };
  const words = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  for (const w of words) {
    if (STOP.has(w)) continue;
    add(w, 1);
    if (w.length > 4) for (let i = 0; i <= w.length - 3; i++) add(`#${w.slice(i, i + 3)}`, 0.3);
  }
  const n = Math.hypot(...v);
  return n ? v.map((x) => x / n) : v;
}
export async function embed(text: string): Promise<Embedding> {
  const key = process.env.OPENAI_API_KEY;
  if (key && process.env.OPENAI_EMBEDDING_MODEL !== 'off') {
    const model = process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small';
    try {
      const r = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, input: text.slice(0, 8000), dimensions: DIMENSIONS }), signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) return { model: `openai/${model}`, vector: (await r.json()).data[0].embedding };
      console.error('[embeddings] openai', r.status);
    } catch (e) { console.error('[embeddings] openai', (e as Error).message); }
  }
  return { model: 'local/lexical-v1', vector: lexicalEmbedding(text) };
}
