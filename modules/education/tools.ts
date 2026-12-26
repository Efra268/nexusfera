import { askAi } from '@nexusfera/core/model-router/router';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { spendAi } from '../ai/quota';

/**
 * Quick AI study tools. Citations are formatted deterministically in code (no AI, no quota): a DOI is
 * resolved against api.crossref.org (a fixed, trusted host — never an arbitrary user URL, so no SSRF),
 * while a link or manual fields are formatted as given. The proofreader and translator use the AI
 * router and spend the Learn 6h pool. Everything stays in the eight supported languages.
 */
const NAMES: Record<string, string> = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', it: 'Italian', de: 'German', ru: 'Russian', ar: 'Arabic' };

// ── Citations (APA 7 / MLA) ────────────────────────────────────────────────────
type Meta = { authors: string[]; title: string; year: string; container: string; publisher: string; url: string; doi: string };
const empty: Meta = { authors: [], title: '', year: '', container: '', publisher: '', url: '', doi: '' };

/** Resolve a DOI's metadata from Crossref. Only this fixed host is ever fetched. */
export async function crossref(doi: string): Promise<Meta & { people: string[]; type: string; volume: string; issue: string; pages: string }> {
  const clean = doi.replace(/^\s*(https?:\/\/)?(dx\.)?doi\.org\//i, '').trim();
  if (!/^10\.\d{4,9}\/\S+$/.test(clean)) throw new AppError(422, 'bad_doi');
  let r: Response;
  try { r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(clean)}`, { headers: { 'User-Agent': 'Nexusfera/1.0 (study citation tool)' }, signal: AbortSignal.timeout(8000) }); }
  catch { throw new AppError(502, 'doi_unreachable'); }
  if (r.status === 404) throw new AppError(404, 'not_found');
  if (!r.ok) throw new AppError(502, 'doi_unreachable');
  const m = (await r.json())?.message ?? {};
  const authors: string[] = (m.author ?? []).map((a: any) => a.family ? `${a.family}, ${a.given ? a.given.split(/\s+/).map((g: string) => g[0] + '.').join(' ') : ''}`.trim() : a.name).filter(Boolean);
  const full: string[] = (m.author ?? []).map((a: any) => (a.family ? [a.family, a.given].filter(Boolean).join(', ') : a.name)).filter(Boolean);
  return {
    people: full, // "Family, Given" in full: MLA and Chicago do not abbreviate first names
    type: ({ 'journal-article': 'journal', 'book-chapter': 'chapter', book: 'book', monograph: 'book', 'edited-book': 'book', dissertation: 'thesis', report: 'report' } as Record<string, string>)[m.type] ?? '',
    volume: m.volume ?? '', issue: m.issue ?? '', pages: m.page ?? '',
    authors,
    title: Array.isArray(m.title) ? (m.title[0] ?? '') : (m.title ?? ''),
    year: String(m.issued?.['date-parts']?.[0]?.[0] ?? ''),
    container: Array.isArray(m['container-title']) ? (m['container-title'][0] ?? '') : (m['container-title'] ?? ''),
    publisher: m.publisher ?? '',
    url: m.URL ?? '',
    doi: clean,
  };
}

const joinApa = (a: string[]) => a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')}, & ${a[a.length - 1]}`;
const joinMla = (a: string[]) => a.length === 0 ? '' : a.length === 1 ? a[0] : a.length === 2 ? `${a[0]}, and ${a[1]}` : `${a[0]}, et al.`;

function formatApa(m: Meta): string {
  const link = m.doi ? `https://doi.org/${m.doi}` : m.url;
  const parts = [
    joinApa(m.authors),
    m.year ? `(${m.year}).` : '',
    m.title ? `${m.title}.` : '',
    m.container ? `${m.container}.` : (m.publisher ? `${m.publisher}.` : ''),
    link,
  ].filter(Boolean);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
function formatMla(m: Meta): string {
  const link = m.doi ? `https://doi.org/${m.doi}` : m.url;
  const parts = [
    joinMla(m.authors) ? `${joinMla(m.authors)}.` : '',
    m.title ? `"${m.title}."` : '',
    m.container ? `${m.container},` : (m.publisher ? `${m.publisher},` : ''),
    m.year ? `${m.year},` : '',
    link ? `${link}.` : '',
  ].filter(Boolean);
  return parts.join(' ').replace(/\s+/g, ' ').replace(/,\s*$/, '').trim();
}

export async function cite(me: Me, i: { style: 'apa' | 'mla'; doi?: string; url?: string; authors?: string[]; title?: string; year?: string; container?: string; publisher?: string }) {
  let meta: Meta;
  if (i.doi) meta = await crossref(i.doi);
  else {
    meta = {
      ...empty,
      authors: (i.authors ?? []).map((a) => a.trim()).filter(Boolean).slice(0, 25),
      title: (i.title ?? '').trim(),
      year: (i.year ?? '').trim(),
      container: (i.container ?? '').trim(),
      publisher: (i.publisher ?? '').trim(),
      url: (i.url ?? '').trim(),
    };
    if (!meta.title && !meta.url && !meta.authors.length) throw new AppError(422, 'need_data');
  }
  return { style: i.style, citation: i.style === 'apa' ? formatApa(meta) : formatMla(meta) };
}

/** Raw metadata for a DOI (via Crossref), so the client can build the citation itself. No AI, no quota. */
export async function citeLookup(_me: Me, i: { doi: string }) {
  const m = await crossref(i.doi);
  return { type: m.type, authors: m.people, year: m.year, title: m.title, container: m.container, publisher: m.publisher, volume: m.volume, issue: m.issue, pages: m.pages, doi: m.doi, url: m.url };
}

// ── Proofreader + translator (AI, Learn pool) ──────────────────────────────────
const minorNote = (me: Me) => me.age < 18 ? ' The user is a minor: keep content age-appropriate.' : '';

export async function proofread(me: Me, i: { text: string }) {
  const text = i.text.trim();
  if (!text) throw new AppError(422, 'empty_text');
  await spendAi(me, 'learn');
  const { text: out } = await askAi({
    tier: 'fast', purpose: 'proofread', userId: me.id,
    system: `You are an academic proofreader. Correct spelling, grammar and punctuation, improve clarity and give the text a formal academic tone, WITHOUT changing its meaning, facts or language. Keep the SAME language as the input. Preserve any $...$ maths and citations.${minorNote(me)} Reply with ONLY the corrected text, no preamble, no explanation.`,
    messages: [{ role: 'user', content: text.slice(0, 8000) }],
    maxTokens: 2000,
  });
  return { text: out.trim() };
}

const TONES: Record<string, string> = {
  formal: 'a formal, university-level academic register',
  essay: 'a natural, flowing essay voice',
  synthesis: 'a clear, concise and direct style',
};
export async function humanize(me: Me, i: { text: string; tone: string }) {
  const text = i.text.trim();
  if (!text) throw new AppError(422, 'empty_text');
  const tone = TONES[i.tone] ?? TONES.formal;
  await spendAi(me, 'learn');
  const { text: out } = await askAi({
    tier: 'fast', purpose: 'humanize', userId: me.id,
    system: `You rewrite academic drafts so they sound natural, fluid and human. Remove AI clichés, repetitive sentence structures and stiffness, and vary the rhythm — WITHOUT changing the meaning, the facts or the language. Keep ${tone}. Preserve exactly any APA citations (such as "(Author, 2020)" or "Author (2020)"), quotations and $...$ maths.${minorNote(me)} Reply with ONLY the rewritten text, no preamble.`,
    messages: [{ role: 'user', content: text.slice(0, 8000) }],
    maxTokens: 2400,
  });
  return { text: out.trim() };
}

export async function translate(me: Me, i: { text: string; to: string }) {
  const text = i.text.trim();
  if (!text) throw new AppError(422, 'empty_text');
  const target = NAMES[i.to];
  if (!target) throw new AppError(422, 'bad_lang');
  await spendAi(me, 'learn');
  const { text: out } = await askAi({
    tier: 'fast', purpose: 'translate', userId: me.id,
    system: `You are a translator. Translate the user's text into ${target}, faithfully and naturally, keeping the register and any $...$ maths, names and citations intact. Do not add notes.${minorNote(me)} Reply with ONLY the translation.`,
    messages: [{ role: 'user', content: text.slice(0, 8000) }],
    maxTokens: 2200,
  });
  return { text: out.trim() };
}
