import { one, q, toVector } from '@nexusfera/database/client';
import { cached } from '@nexusfera/core/cache/cache';
import { background } from '@nexusfera/core/event-system/bus';
import { embed } from '@nexusfera/integrations/embeddings';
import { AppError } from '@nexusfera/security/guard';
import { collect, type Collected } from './collect';
export { CATEGORIES, parseFeed } from './collect';

export async function storeArticles(all: Collected[]): Promise<number> {
  const known = new Set((await q('SELECT url FROM news_articles WHERE url=ANY($1::text[])', [all.map((a) => a.url)])).map((r) => r.url));
  const fresh = all.filter((a) => !known.has(a.url));
  let added = 0;
  for (let i = 0; i < fresh.length; i += 50) {
    const rows = await Promise.all(fresh.slice(i, i + 50).map(async (a) => { const e = await embed(`${a.title}. ${a.summary}`); return { ...a, vector: toVector(e.vector), model: e.model }; }));
    added += (await q(`INSERT INTO news_articles(url,source,title,summary,lang,category,is_opinion,published_at,country,region,embedding,embedding_model)
      SELECT url,source,title,summary,lang,category,opinion,published,country,region,vector::vector,model FROM jsonb_to_recordset($1::jsonb) AS x(url text,source text,title text,summary text,lang text,category text,opinion boolean,published timestamptz,country text,region text,vector text,model text)
      ON CONFLICT (url) DO NOTHING RETURNING id`, [JSON.stringify(rows)])).length;
  }
  return added;
}
const hosted = () => process.env.MEDIA_STORAGE === 'netlify';
/** At most one refresh in each period, across all servers. */
export async function refreshIfStale(minutes = 15) {
  const won = await q(`INSERT INTO settings(key,value) VALUES ('news.refreshed','true') ON CONFLICT (key) DO UPDATE SET updated_at=now() WHERE settings.updated_at < now()-make_interval(mins=>$1) RETURNING key`, [minutes]);
  return won.length ? storeArticles((await collect()).articles) : 0;
}
/** On Netlify a scheduled job leaves the headlines in a blob every half hour, without waking the database. Whoever needs them brings them in. */
let etag: string | undefined, looked = 0;
async function takeCollected() {
  if (Date.now() - looked < 60_000) return;
  looked = Date.now();
  const { getStore } = await import('@netlify/blobs');
  // Strong reads skip the edge cache, whose failures the library retries for 25 seconds. Headlines are never worth that wait.
  const b = await Promise.race([
    getStore({ name: 'news', consistency: 'strong' }).getWithMetadata('latest', { type: 'json', etag }),
    new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), 4_000)),
  ]);
  if (!b?.data) return;
  await storeArticles(b.data.articles);
  await q(`INSERT INTO settings(key,value,updated_at) VALUES ('news.refreshed','true',$1) ON CONFLICT (key) DO UPDATE SET updated_at=GREATEST(settings.updated_at,$1::timestamptz)`, [b.data.at]);
  etag = b.etag;
}
export async function freshen() {
  if (hosted()) await takeCollected().catch((e) => console.error('[news] blob', e.message));
  const empty = !(await one('SELECT 1 FROM news_articles LIMIT 1'));
  const job = refreshIfStale(hosted() ? 50 : 15).catch((e) => console.error('[news]', e.message)); // on Netlify, only if the schedule failed
  if (empty) await job; else background.run(job); // the first visit waits; later ones read what is stored
}
const COLS = 'id,url,source,title,summary,lang,category,is_opinion,published_at,country,region';
// region -> that world region's national news; else country !== null -> national news for that country
// ('' matches nothing, i.e. user has no country set); else the usual topical/world list.
export async function listNews(lang: string | null, category: string | null, country: string | null = null, region: string | null = null) {
  await freshen();
  // Identical for every viewer with the same filters and only changes when news refreshes,
  // so a short shared cache avoids repeating the same query on every request.
  const key = `news:${lang ?? ''}:${category ?? ''}:${country ?? ''}:${region ?? ''}`;
  return cached(key, 120, async () => {
    const articles = region
      ? await q(`SELECT ${COLS} FROM news_articles WHERE category='national' AND region=$1 ORDER BY published_at DESC LIMIT 60`, [region])
      : country !== null
      ? await q(`SELECT ${COLS} FROM news_articles WHERE category='national' AND country=$1 ORDER BY published_at DESC LIMIT 60`, [country])
      : await q(`SELECT ${COLS} FROM news_articles WHERE category<>'national' AND ($1::text IS NULL OR lang=$1) AND ($2::text IS NULL OR category=$2) ORDER BY published_at DESC LIMIT 60`, [lang, category]);
    return { articles, updated_at: (await one(`SELECT updated_at FROM settings WHERE key='news.refreshed'`))?.updated_at ?? null };
  });
}
export async function getArticle(id: string) {
  const a = await one(`SELECT ${COLS} FROM news_articles WHERE id=$1`, [id]);
  if (!a) throw new AppError(404, 'not_found');
  return a;
}
/** The same story elsewhere: closest articles from OTHER publishers within three days. */
export const compare = (id: string) => q(
  `SELECT b.id,b.url,b.source,b.title,b.summary,b.lang,b.category,b.is_opinion,b.published_at,(1-(a.embedding<=>b.embedding))::float AS similarity
   FROM news_articles a JOIN news_articles b ON b.source<>a.source AND b.embedding_model=a.embedding_model AND abs(extract(epoch FROM b.published_at-a.published_at))<259200
   WHERE a.id=$1 AND (1-(a.embedding<=>b.embedding))>0.22 ORDER BY similarity DESC LIMIT 5`, [id]);
