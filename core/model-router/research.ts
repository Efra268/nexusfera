/**
 * Optional retrieval of citable sources, next to the AI router. SEARCH_PROVIDER picks it:
 *   crossref (default) — scholarly records with DOI, needs no key
 *   tavily             — open web search, needs TAVILY_API_KEY
 *   off                — no retrieval
 * Only fixed, trusted hosts are ever called (no user-supplied URLs, so no SSRF). A failure or a missing
 * key never breaks the caller: it gets fewer sources plus a `status` that says why.
 *
 * `verified` means the bibliographic record EXISTS (it has a DOI registered in Crossref). It does not mean
 * the source supports any particular sentence.
 */
export type Source = {
  type: 'journal' | 'book' | 'chapter' | 'thesis' | 'report' | 'web';
  title: string; authors: string[]; year: string; container: string; publisher: string;
  volume: string; issue: string; pages: string; doi: string; url: string; snippet: string; verified: boolean;
};
/** ok: searched with the configured provider. fallback: its key is missing or it failed, Crossref answered. */
export type SearchStatus = 'ok' | 'fallback' | 'unavailable' | 'off';

const TYPES: Record<string, Source['type']> = { 'journal-article': 'journal', 'book-chapter': 'chapter', book: 'book', monograph: 'book', 'edited-book': 'book', dissertation: 'thesis', report: 'report' };
const first = (v: unknown) => String((Array.isArray(v) ? v[0] : v) ?? '');
const plain = (s: unknown) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

async function getJson(url: string, init: RequestInit = {}) {
  // Crossref often takes 5-12 s, so the limit is generous.
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`search ${r.status}`);
  return r.json() as Promise<any>;
}

async function crossrefSearch(query: string, limit: number): Promise<Source[]> {
  const j = await getJson(`https://api.crossref.org/works?rows=${limit}&select=DOI,title,author,issued,container-title,publisher,type,abstract,volume,issue,page&query.bibliographic=${encodeURIComponent(query)}`,
    { headers: { 'User-Agent': 'Nexusfera/1.0 (study research tool)' } });
  return (j?.message?.items ?? []).map((m: any): Source => ({
    type: TYPES[m.type] ?? 'journal', title: plain(first(m.title)),
    authors: (m.author ?? []).map((a: any) => (a.family ? [a.family, a.given].filter(Boolean).join(', ') : a.name)).filter(Boolean),
    year: String(m.issued?.['date-parts']?.[0]?.[0] ?? ''), container: plain(first(m['container-title'])), publisher: plain(m.publisher),
    volume: String(m.volume ?? ''), issue: String(m.issue ?? ''), pages: String(m.page ?? ''),
    doi: String(m.DOI ?? ''), url: '', snippet: plain(m.abstract).slice(0, 700), verified: !!m.DOI && !!first(m.title),
  })).filter((s: Source) => s.title && s.doi);
}

async function tavilySearch(query: string, limit: number): Promise<Source[]> {
  const j = await getJson('https://api.tavily.com/search', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
    body: JSON.stringify({ query, max_results: limit }),
  });
  // A web page has no registry that confirms its author or date, so it is never marked verified.
  return (j?.results ?? []).filter((r: any) => /^https?:\/\//.test(r?.url ?? '') && r.title).map((r: any): Source => ({
    type: 'web', title: plain(r.title), authors: [], year: '', container: new URL(r.url).hostname.replace(/^www\./, ''), publisher: '',
    volume: '', issue: '', pages: '', doi: '', url: r.url, snippet: plain(r.content).slice(0, 700), verified: false,
  }));
}

/** Minors only get the scholarly index: open web search has no reliable safety filter. */
export async function retrieveSources(query: string, o: { limit?: number; minor?: boolean } = {}): Promise<{ sources: Source[]; status: SearchStatus }> {
  const chosen = (process.env.SEARCH_PROVIDER || 'crossref').toLowerCase(), limit = o.limit ?? 8;
  if (chosen === 'off') return { sources: [], status: 'off' };
  const wantsWeb = chosen === 'tavily' && !o.minor;
  if (wantsWeb && process.env.TAVILY_API_KEY) {
    try { return { sources: await tavilySearch(query, limit), status: 'ok' }; }
    catch (e: any) { console.error('[research] tavily', e.message); }
  }
  try { return { sources: await crossrefSearch(query, limit), status: wantsWeb ? 'fallback' : 'ok' }; }
  catch (e: any) { console.error('[research] crossref', e.message); return { sources: [], status: 'unavailable' }; }
}
