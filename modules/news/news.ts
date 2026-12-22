import { XMLParser } from 'fast-xml-parser';
import { one, q, toVector } from '@nexusfera/database/client';
import { background } from '@nexusfera/core/event-system/bus';
import { embed } from '@nexusfera/integrations/embeddings';
import { AppError } from '@nexusfera/security/guard';

export const CATEGORIES = ['world', 'science', 'technology', 'economy', 'culture', 'sports'] as const;
type Source = { name: string; url: string; lang: 'es' | 'en' | 'fr'; category: (typeof CATEGORIES)[number] };
// Public RSS feeds. We store headline, short summary and link, and always send the reader to the publisher.
export const SOURCES: Source[] = [
  { name: 'Noticias ONU', url: 'https://news.un.org/feed/subscribe/es/news/all/rss.xml', lang: 'es', category: 'world' },
  { name: 'France 24', url: 'https://www.france24.com/es/rss', lang: 'es', category: 'world' },
  { name: 'DW', url: 'https://rss.dw.com/xml/rss-es-all', lang: 'es', category: 'world' },
  { name: 'BBC Mundo', url: 'https://feeds.bbci.co.uk/mundo/rss.xml', lang: 'es', category: 'world' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', lang: 'en', category: 'world' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/world/rss', lang: 'en', category: 'world' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', lang: 'en', category: 'economy' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', lang: 'en', category: 'technology' },
  { name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', lang: 'en', category: 'sports' },
  { name: 'NASA', url: 'https://www.nasa.gov/feed/', lang: 'en', category: 'science' },
  { name: 'Nature', url: 'https://www.nature.com/nature.rss', lang: 'en', category: 'science' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/culture/rss', lang: 'en', category: 'culture' },
  { name: 'France 24', url: 'https://www.france24.com/fr/rss', lang: 'fr', category: 'world' },
  { name: 'ONU Info', url: 'https://news.un.org/feed/subscribe/fr/news/all/rss.xml', lang: 'fr', category: 'world' },
];
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e: string) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
  const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
const textOf = (v: any): string => decode(decode(String(v && typeof v === 'object' ? v['#text'] ?? '' : v ?? ''))).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const parser = new XMLParser({ ignoreAttributes: false, processEntities: false });
export type Article = { url: string; title: string; summary: string; published: string; opinion: boolean };

export function parseFeed(xml: string): Article[] {
  const d = parser.parse(xml);
  const raw = d.rss?.channel?.item ?? d['rdf:RDF']?.item ?? d.feed?.entry ?? [];
  return (Array.isArray(raw) ? raw : [raw]).flatMap((i: any) => {
    const url = textOf(i.link?.['@_href'] ?? i.link ?? i.guid);
    const date = new Date(textOf(i.pubDate ?? i['dc:date'] ?? i.published ?? i.updated));
    const title = textOf(i.title);
    if (!/^https?:\/\//.test(url) || !title || isNaN(+date)) return []; // no link or no date = cannot be attributed
    return [{ url, title: title.slice(0, 300), summary: textOf(i.description ?? i.summary).slice(0, 500), published: new Date(Math.min(+date, Date.now())).toISOString(), opinion: /\/(opinion|commentisfree|opinions|tribune|editorial)/i.test(url) }];
  });
}
export async function refreshNews(sources = SOURCES) {
  const results = await Promise.allSettled(sources.map(async (s) => {
    const r = await fetch(s.url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': 'NexusferaNews/1.0' } });
    if (!r.ok) throw new Error(`${s.name}: ${r.status}`);
    const items = parseFeed((await r.text()).slice(0, 5_000_000)).slice(0, 30);
    let added = 0;
    for (const a of items) {
      if (await one('SELECT 1 FROM news_articles WHERE url=$1', [a.url])) continue;
      const e = await embed(`${a.title}. ${a.summary}`);
      added += (await q(`INSERT INTO news_articles(url,source,title,summary,lang,category,is_opinion,published_at,embedding,embedding_model) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::vector,$10) ON CONFLICT (url) DO NOTHING RETURNING id`,
        [a.url, s.name, a.title, a.summary, s.lang, s.category, a.opinion, a.published, toVector(e.vector), e.model])).length;
    }
    return added;
  }));
  results.forEach((r, i) => { if (r.status === 'rejected') console.error('[news]', sources[i].url, r.reason?.message); });
  return { added: results.reduce((n, r) => n + (r.status === 'fulfilled' ? r.value : 0), 0), failed: results.filter((r) => r.status === 'rejected').length };
}
/** At most one refresh every 15 minutes across all servers. */
export async function refreshIfStale() {
  const won = await q(`INSERT INTO settings(key,value) VALUES ('news.refreshed','true') ON CONFLICT (key) DO UPDATE SET updated_at=now() WHERE settings.updated_at < now()-interval '15 minutes' RETURNING key`);
  return won.length ? refreshNews() : null;
}
const COLS = 'id,url,source,title,summary,lang,category,is_opinion,published_at';
export async function listNews(lang: string | null, category: string | null) {
  const empty = !(await one('SELECT 1 FROM news_articles LIMIT 1'));
  const job = refreshIfStale().catch((e) => console.error('[news]', e.message));
  if (empty) await job; else background.run(job); // first visit waits; later visits get what is stored while it refreshes
  return q(`SELECT ${COLS} FROM news_articles WHERE ($1::text IS NULL OR lang=$1) AND ($2::text IS NULL OR category=$2) ORDER BY published_at DESC LIMIT 60`, [lang, category]);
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
