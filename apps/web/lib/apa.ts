import type { Locale } from './i18n';

/**
 * Deterministic APA 7th-edition citation builder — pure functions, no AI, no network, no quota.
 * It produces the reference-list entry (shown with a hanging indent) and every in-text mode
 * (narrative, parenthetical, short quote, block quote, paraphrase, "as cited in") from the fields
 * the user fills in or that a DOI/URL lookup prefills. Connector words follow the user's language.
 */
export type SourceType = 'book' | 'journal' | 'web' | 'thesis' | 'video' | 'law' | 'report' | 'news';

export type ApaFields = {
  type: SourceType;
  authors: string[];   // "Apellido, N. N." as entered, or an organisation name
  year: string;        // "2020" or "2020, 15 de marzo"
  title: string;
  container: string;   // journal / site name / newspaper / report series
  publisher: string;   // book publisher
  edition: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  institution: string; // thesis university / organisation
  thesisKind: string;  // "Tesis de maestría"
  channel: string;     // video channel
  jurisdiction: string;
};

export type ApaInText = {
  page: string;        // page number or video timestamp, bare value
  quote: string;       // text for short / block quote
  citedInAuthor: string; // original author, for "as cited in"
  citedInYear: string;
};

export type ApaOutput = {
  reference: string;
  narrative: string;
  parenthetical: string;
  paraphrase: string;
  shortQuote: string | null;
  blockQuote: { text: string; citation: string } | null;
  citedIn: string | null;
};

export const SOURCE_TYPES: SourceType[] = ['book', 'journal', 'web', 'thesis', 'video', 'law', 'report', 'news'];
export const blankFields = (type: SourceType = 'book'): ApaFields => ({ type, authors: [], year: '', title: '', container: '', publisher: '', edition: '', volume: '', issue: '', pages: '', doi: '', url: '', institution: '', thesisKind: '', channel: '', jurisdiction: '' });

type Words = { and: string; amp: string; asCited: string; p: string };
const WORDS: Record<Locale, Words> = {
  es: { and: 'y', amp: 'y', asCited: 'como se citó en', p: 'p.' },
  en: { and: 'and', amp: '&', asCited: 'as cited in', p: 'p.' },
  fr: { and: 'et', amp: 'et', asCited: 'tel que cité dans', p: 'p.' },
  pt: { and: 'e', amp: 'e', asCited: 'como citado em', p: 'p.' },
  it: { and: 'e', amp: 'e', asCited: 'come citato in', p: 'p.' },
  de: { and: 'und', amp: '&', asCited: 'zitiert nach', p: 'S.' },
  ru: { and: 'и', amp: 'и', asCited: 'цит. по', p: 'с.' },
  ar: { and: 'و', amp: 'و', asCited: 'كما ورد في', p: 'ص' },
};

/** The family name used in in-text citations: the part before the comma, or the last word. */
function surname(author: string): string {
  const a = author.trim();
  if (!a) return '';
  return (a.includes(',') ? a.slice(0, a.indexOf(',')) : a.split(/\s+/).pop() || a).trim();
}

/** Authors as they appear in the reference list: joined with commas and an ampersand before the last; 21+ are truncated with an ellipsis. */
function refAuthors(authors: string[]): string {
  const a = authors.map((x) => x.trim()).filter(Boolean);
  if (!a.length) return '';
  if (a.length === 1) return a[0];
  if (a.length <= 20) return `${a.slice(0, -1).join(', ')}, & ${a[a.length - 1]}`;
  return `${a.slice(0, 19).join(', ')}, … ${a[a.length - 1]}`;
}

/** The author portion of an in-text citation, applying the 1 / 2 / 3+ (et al.) rule. */
function inTextAuthor(authors: string[], w: Words, parenthetical: boolean): string {
  const s = authors.map(surname).filter(Boolean);
  if (!s.length) return '';
  if (s.length === 1) return s[0];
  if (s.length === 2) return `${s[0]} ${parenthetical ? w.amp : w.and} ${s[1]}`;
  return `${s[0]} et al.`;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/\s+\./g, '.').replace(/\.\./g, '.').trim();
const link = (f: ApaFields) => f.doi ? `https://doi.org/${f.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')}` : f.url.trim();

/** The reference-list entry for the chosen source type. */
function reference(f: ApaFields): string {
  const a = refAuthors(f.authors);
  const yr = f.year ? `(${f.year}).` : '(s. f.).';
  const lead = a ? `${a} ${yr}` : `${f.title}. ${yr}`; // no author: title moves to the front
  const title = a ? `${f.title}` : '';
  const L = link(f);
  switch (f.type) {
    case 'book':
      return clean(`${lead} ${title}${f.edition ? ` (${f.edition})` : ''}. ${f.publisher}.${L ? ` ${L}` : ''}`);
    case 'journal':
      return clean(`${lead} ${title}. ${f.container}${f.volume ? `, ${f.volume}` : ''}${f.issue ? `(${f.issue})` : ''}${f.pages ? `, ${f.pages}` : ''}.${L ? ` ${L}` : ''}`);
    case 'web':
      return clean(`${lead} ${title}. ${f.container}.${L ? ` ${L}` : ''}`);
    case 'thesis':
      return clean(`${lead} ${title} [${f.thesisKind || 'Tesis'}, ${f.institution}].${L ? ` ${L}` : ''}`);
    case 'video':
      return clean(`${a || f.channel} ${yr} ${title} [Video]. ${f.container || 'YouTube'}.${L ? ` ${L}` : ''}`);
    case 'law':
      return clean(`${f.title}. ${yr}${f.jurisdiction ? ` ${f.jurisdiction}.` : ''}${L ? ` ${L}` : ''}`);
    case 'report':
      return clean(`${a || f.institution} ${yr} ${title}${f.pages ? ` (${f.pages})` : ''}. ${f.publisher || f.institution}.${L ? ` ${L}` : ''}`);
    case 'news':
      return clean(`${lead} ${title}. ${f.container}.${L ? ` ${L}` : ''}`);
  }
}

export function buildApa(f: ApaFields, it: ApaInText, lang: Locale): ApaOutput {
  const w = WORDS[lang] ?? WORDS.en;
  const yr = f.year ? f.year.split(',')[0].trim() : 's. f.';
  const authorNarr = inTextAuthor(f.authors, w, false) || f.container || f.title;
  const authorParen = inTextAuthor(f.authors, w, true) || f.container || f.title;
  const loc = it.page.trim() ? `, ${w.p} ${it.page.trim()}` : '';
  const quote = it.quote.trim();
  return {
    reference: reference(f),
    narrative: clean(`${authorNarr} (${yr})`),
    parenthetical: clean(`(${authorParen}, ${yr})`),
    paraphrase: clean(`(${authorParen}, ${yr})`),
    shortQuote: quote ? clean(`"${quote}" (${authorParen}, ${yr}${loc})`) : null,
    blockQuote: quote ? { text: quote, citation: clean(`(${authorParen}, ${yr}${loc})`) } : null,
    citedIn: it.citedInAuthor.trim() ? clean(`(${surname(it.citedInAuthor)}, ${it.citedInYear.trim() || 's. f.'}, ${w.asCited} ${authorParen}, ${yr})`) : null,
  };
}
