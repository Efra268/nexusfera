import { XMLParser } from 'fast-xml-parser';
import { REGION_OF } from '@nexusfera/core/countries';

/** Reads the publishers' feeds. It knows nothing about the database, so a scheduled job can run it on its own. */
export const CATEGORIES = ['world', 'politics', 'science', 'technology', 'economy', 'culture', 'sports', 'national'] as const;
// country: ISO-3166 alpha-2 of the publisher's country, set on national ('national' category) sources.
// region: world region, set directly on pan-regional sources; otherwise derived from country.
// lang: ISO 639-1; the app UI filters only es/en/fr, national/regional articles bypass that filter.
type Source = { name: string; url: string; lang: string; category: (typeof CATEGORIES)[number]; country?: string; region?: string };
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
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada', lang: 'es', category: 'world' },
  { name: 'France 24', url: 'https://www.france24.com/es/am%C3%A9rica-latina/rss', lang: 'es', category: 'world' },
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/ciencia/portada', lang: 'es', category: 'science' },
  { name: 'DW', url: 'https://rss.dw.com/xml/rss-sp-cyt', lang: 'es', category: 'science' },
  { name: 'RFI', url: 'https://www.rfi.fr/es/ciencia/rss', lang: 'es', category: 'science' },
  { name: 'NASA Ciencia', url: 'https://ciencia.nasa.gov/feed/', lang: 'es', category: 'science' },
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/tecnologia/portada', lang: 'es', category: 'technology' },
  { name: 'Xataka', url: 'https://www.xataka.com/feedburner.xml', lang: 'es', category: 'technology' },
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada', lang: 'es', category: 'economy' },
  { name: 'DW', url: 'https://rss.dw.com/xml/rss-sp-eco', lang: 'es', category: 'economy' },
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/cultura/portada', lang: 'es', category: 'culture' },
  { name: 'DW', url: 'https://rss.dw.com/xml/rss-sp-cul', lang: 'es', category: 'culture' },
  { name: 'France 24', url: 'https://www.france24.com/es/cultura/rss', lang: 'es', category: 'culture' },
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/deportes/portada', lang: 'es', category: 'sports' },
  { name: 'Marca', url: 'https://e00-marca.uecdn.es/rss/portada.xml', lang: 'es', category: 'sports' },
  { name: 'France 24', url: 'https://www.france24.com/es/deportes/rss', lang: 'es', category: 'sports' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', lang: 'en', category: 'science' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/science/rss', lang: 'en', category: 'science' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/technology/rss', lang: 'en', category: 'technology' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/business/rss', lang: 'en', category: 'economy' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', lang: 'en', category: 'culture' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/sport/rss', lang: 'en', category: 'sports' },
  { name: 'Le Monde', url: 'https://www.lemonde.fr/sciences/rss_full.xml', lang: 'fr', category: 'science' },
  { name: 'Le Monde', url: 'https://www.lemonde.fr/pixels/rss_full.xml', lang: 'fr', category: 'technology' },
  { name: 'Le Monde', url: 'https://www.lemonde.fr/economie/rss_full.xml', lang: 'fr', category: 'economy' },
  { name: 'France 24', url: 'https://www.france24.com/fr/%C3%A9co-tech/rss', lang: 'fr', category: 'economy' },
  { name: 'Le Monde', url: 'https://www.lemonde.fr/culture/rss_full.xml', lang: 'fr', category: 'culture' },
  { name: 'France 24', url: 'https://www.france24.com/fr/culture/rss', lang: 'fr', category: 'culture' },
  { name: 'Le Monde', url: 'https://www.lemonde.fr/sport/rss_full.xml', lang: 'fr', category: 'sports' },
  // Política y relaciones internacionales
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada', lang: 'es', category: 'politics' },
  { name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/espana/portada', lang: 'es', category: 'politics' },
  { name: 'RFI', url: 'https://www.rfi.fr/es/rss', lang: 'es', category: 'politics' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/politics/rss.xml', lang: 'en', category: 'politics' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/politics/rss', lang: 'en', category: 'politics' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', lang: 'en', category: 'politics' },
  { name: 'France 24', url: 'https://www.france24.com/fr/france/rss', lang: 'fr', category: 'politics' },
  { name: 'RFI', url: 'https://www.rfi.fr/fr/rss', lang: 'fr', category: 'politics' },
  // National press, tagged by country (ISO-3166 alpha-2). Shown to a user only in the "National" tab, filtered by their own country.
  { name: 'El Salvador', url: 'https://www.elsalvador.com/feed/', lang: 'es', category: 'national', country: 'SV' },
  { name: 'ContraPunto', url: 'https://www.contrapunto.com.sv/feed', lang: 'es', category: 'national', country: 'SV' },
  { name: 'GatoEncerrado', url: 'https://gatoencerrado.news/feed/', lang: 'es', category: 'national', country: 'SV' },
  { name: 'Diario Co Latino', url: 'https://diariocolatino.com/feed/', lang: 'es', category: 'national', country: 'SV' },
  { name: 'Revista Factum', url: 'https://revistafactum.com/feed/', lang: 'es', category: 'national', country: 'SV' },
  { name: 'La Página', url: 'https://lapagina.com.sv/feed/', lang: 'es', category: 'national', country: 'SV' },
  { name: 'La Jornada', url: 'https://www.jornada.com.mx/rss/edicion.xml', lang: 'es', category: 'national', country: 'MX' },
  { name: 'elDiario.es', url: 'https://www.eldiario.es/rss/', lang: 'es', category: 'national', country: 'ES' },
  { name: 'El Mundo', url: 'https://e00-elmundo.uecdn.es/elmundo/rss/portada.xml', lang: 'es', category: 'national', country: 'ES' },
  { name: 'Clarín', url: 'https://www.clarin.com/rss/lo-ultimo/', lang: 'es', category: 'national', country: 'AR' },
  { name: 'El Tiempo', url: 'https://www.eltiempo.com/rss/colombia.xml', lang: 'es', category: 'national', country: 'CO' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/uk-news/rss', lang: 'en', category: 'national', country: 'GB' },
  { name: 'Le Monde', url: 'https://www.lemonde.fr/rss/une.xml', lang: 'fr', category: 'national', country: 'FR' },
  // More Hispanoamérica
  { name: 'RPP', url: 'https://rpp.pe/feed', lang: 'es', category: 'national', country: 'PE' },
  { name: 'La Tercera', url: 'https://www.latercera.com/arcio/rss/', lang: 'es', category: 'national', country: 'CL' },
  { name: 'Prensa Libre', url: 'https://www.prensalibre.com/feed/', lang: 'es', category: 'national', country: 'GT' },
  { name: 'Diario Libre', url: 'https://www.diariolibre.com/rss/portada.xml', lang: 'es', category: 'national', country: 'DO' },
  { name: 'Página Siete', url: 'https://www.paginasiete.bo/rss/', lang: 'es', category: 'national', country: 'BO' },
  { name: 'El País (UY)', url: 'https://www.elpais.com.uy/rss/', lang: 'es', category: 'national', country: 'UY' },
  // Europe
  { name: 'Tagesschau', url: 'https://www.tagesschau.de/index~rss2.xml', lang: 'de', category: 'national', country: 'DE' },
  { name: 'ANSA', url: 'https://www.ansa.it/sito/ansait_rss.xml', lang: 'it', category: 'national', country: 'IT' },
  { name: 'NOS', url: 'https://feeds.nos.nl/nosnieuwsalgemeen', lang: 'nl', category: 'national', country: 'NL' },
  { name: 'RTÉ', url: 'https://www.rte.ie/feeds/rss/?index=/news/', lang: 'en', category: 'national', country: 'IE' },
  // Africa
  { name: 'Premium Times', url: 'https://www.premiumtimesng.com/feed', lang: 'en', category: 'national', country: 'NG' },
  { name: 'The Standard', url: 'https://www.standardmedia.co.ke/rss/headlines.php', lang: 'en', category: 'national', country: 'KE' },
  { name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', lang: 'en', category: 'national', region: 'africa' },
  // Asia
  { name: 'The Times of India', url: 'https://timesofindia.indiatimes.com/rssfeedstopstories.cms', lang: 'en', category: 'national', country: 'IN' },
  { name: 'The Japan Times', url: 'https://www.japantimes.co.jp/feed/', lang: 'en', category: 'national', country: 'JP' },
  { name: 'BBC Asia', url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml', lang: 'en', category: 'national', region: 'asia' },
  // Oceanía
  { name: 'ABC', url: 'https://www.abc.net.au/news/feed/51120/rss.xml', lang: 'en', category: 'national', country: 'AU' },
  { name: 'RNZ', url: 'https://www.rnz.co.nz/rss/national.xml', lang: 'en', category: 'national', country: 'NZ' },
  // North America
  { name: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/main', lang: 'en', category: 'national', country: 'US' },
  { name: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/headlines', lang: 'en', category: 'national', country: 'US' },
  { name: 'CBC', url: 'https://www.cbc.ca/webfeed/rss/rss-topstories', lang: 'en', category: 'national', country: 'CA' },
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
export type Collected = Article & Pick<Source, 'lang' | 'category'> & { source: string; country?: string; region?: string };
const OLDEST = 14 * 86400_000;
export async function collect(sources = SOURCES): Promise<{ articles: Collected[]; failed: number }> {
  const results = await Promise.allSettled(sources.map(async (s) => {
    const r = await fetch(s.url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': 'NexusferaNews/1.0' } });
    if (!r.ok) throw new Error(String(r.status));
    return parseFeed((await r.text()).slice(0, 5_000_000)).slice(0, 30).map((a) => ({ ...a, source: s.name, lang: s.lang, category: s.category, country: s.country, region: s.region ?? (s.country ? REGION_OF[s.country] : undefined) }));
  }));
  results.forEach((r, i) => { if (r.status === 'rejected') console.warn('[news]', sources[i].url, r.reason?.message); });
  // Section feeds come after the general ones: the same story keeps its more precise category.
  const byUrl = new Map(results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((a) => Date.now() - Date.parse(a.published) < OLDEST).map((a) => [a.url, a]));
  return { articles: [...byUrl.values()].sort((a, b) => b.published.localeCompare(a.published)), failed: results.filter((r) => r.status === 'rejected').length };
}
