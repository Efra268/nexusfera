import type { Locale } from './i18n';

/**
 * Deterministic citation builder: pure functions, no AI, no network, no quota. From the fields of a
 * source it writes the reference-list entry and every in-text form (parenthetical, narrative, short and
 * block quotes, "as cited in") in APA 7, MLA 9, Chicago author-date and Harvard (Cite Them Right).
 * Connecting words follow the language of the paper. Texts carry italics as marks: show them with
 * `segments`, or turn them into text or HTML with `plain` and `toHtml`.
 */
export type CiteStyle = 'apa' | 'mla' | 'chicago' | 'harvard';
export type SourceType = 'book' | 'chapter' | 'journal' | 'web' | 'thesis' | 'video' | 'law' | 'report' | 'news';

export type CiteFields = {
  type: SourceType;
  authors: string[];   // "Family, Given" for a person; a name without a comma is an organisation
  year: string;        // "2020" or "2020, 15 de marzo"
  title: string;
  container: string;   // journal / book of a chapter / site / newspaper / platform
  editors: string[];   // of the book a chapter is in
  publisher: string;
  edition: string;
  volume: string;
  issue: string;
  pages: string;       // page range; for a report, its number
  doi: string;
  url: string;
  institution: string; // thesis university / organisation
  thesisKind: string;  // "Tesis de maestría"
  channel: string;     // video channel
  jurisdiction: string;
};
export type InText = { page: string; quote: string; citedInAuthor: string; citedInYear: string };
export type QuoteMode = 'auto' | 'short' | 'block';
export type Citation = {
  reference: string;
  /** Whether the reference list uses a hanging indent. */
  hanging: boolean;
  parenthetical: string;
  narrative: string;
  /** Only the kind that applies to the length of the quotation (or the one asked for) is filled in. */
  shortQuote: { parenthetical: string; narrative: string } | null;
  blockQuote: { parenthetical: string[]; narrative: string[]; lead: string } | null;
  citedIn: string | null;
};

export const STYLES: [CiteStyle, string][] = [['apa', 'APA 7'], ['mla', 'MLA 9'], ['chicago', 'Chicago'], ['harvard', 'Harvard']];
export const SOURCE_TYPES: SourceType[] = ['book', 'chapter', 'journal', 'web', 'thesis', 'video', 'law', 'report', 'news'];
/** Quotations with at least this many words go in a block. APA and Chicago fix the number; MLA asks for more than four lines and Harvard for more than two or three. */
export const BLOCK_WORDS: Record<CiteStyle, number> = { apa: 40, mla: 50, chicago: 100, harvard: 40 };
export const blankFields = (type: SourceType = 'book'): CiteFields => ({ type, authors: [], year: '', title: '', container: '', editors: [], publisher: '', edition: '', volume: '', issue: '', pages: '', doi: '', url: '', institution: '', thesisKind: '', channel: '', jurisdiction: '' });

/** Recommended fields that are still empty for this source type, so the UI can warn (it never blocks:
 *  a citation can be built from partial data, but a reference missing the author, year or title is weak). */
export function missingFields(f: CiteFields): (keyof CiteFields)[] {
  const has = (k: keyof CiteFields) => { const v = f[k]; return Array.isArray(v) ? v.length > 0 : !!String(v ?? '').trim(); };
  const req: Record<SourceType, (keyof CiteFields)[]> = {
    book: ['authors', 'year', 'title', 'publisher'],
    chapter: ['authors', 'year', 'title', 'container', 'publisher'],
    journal: ['authors', 'year', 'title', 'container'],
    web: ['authors', 'year', 'title', 'url'],
    thesis: ['authors', 'year', 'title', 'institution'],
    video: ['authors', 'year', 'title', 'url'],
    law: ['title', 'year', 'jurisdiction'],
    report: ['authors', 'year', 'title', 'institution'],
    news: ['authors', 'year', 'title', 'container'],
  };
  return (req[f.type] ?? ['authors', 'year', 'title']).filter((k) => !has(k));
}

type Words = { and: string; amp: string; asCited: string; nd: string; in: string; p: string; pp: string; ed: string; eds: string; vol: string; no: string; editedBy: string; uploadedBy: string; at: string; accessed: string; video: string; thesis: string; per: string };
const WORDS: Record<Locale, Words> = {
  es: { and: 'y', amp: 'y', asCited: 'como se citó en', nd: 's. f.', in: 'En', p: 'p.', pp: 'pp.', ed: 'Ed.', eds: 'Eds.', vol: 'vol.', no: 'n.º', editedBy: 'editado por', uploadedBy: 'subido por', at: 'Disponible en', accessed: 'Consultado', video: 'Video', thesis: 'Tesis', per: 'Según' },
  en: { and: 'and', amp: '&', asCited: 'as cited in', nd: 'n.d.', in: 'In', p: 'p.', pp: 'pp.', ed: 'Ed.', eds: 'Eds.', vol: 'vol.', no: 'no.', editedBy: 'edited by', uploadedBy: 'uploaded by', at: 'Available at', accessed: 'Accessed', video: 'Video', thesis: 'Thesis', per: 'According to' },
  fr: { and: 'et', amp: 'et', asCited: 'cité dans', nd: 's. d.', in: 'Dans', p: 'p.', pp: 'p.', ed: 'dir.', eds: 'dir.', vol: 'vol.', no: 'nᵒ', editedBy: 'sous la direction de', uploadedBy: 'mise en ligne par', at: 'Disponible sur', accessed: 'Consulté le', video: 'Vidéo', thesis: 'Thèse', per: 'Selon' },
  pt: { and: 'e', amp: 'e', asCited: 'como citado em', nd: 's.d.', in: 'Em', p: 'p.', pp: 'pp.', ed: 'Ed.', eds: 'Eds.', vol: 'vol.', no: 'n.º', editedBy: 'editado por', uploadedBy: 'publicado por', at: 'Disponível em', accessed: 'Acedido em', video: 'Vídeo', thesis: 'Tese', per: 'Segundo' },
  it: { and: 'e', amp: 'e', asCited: 'citato in', nd: 's.d.', in: 'In', p: 'p.', pp: 'pp.', ed: 'a cura di', eds: 'a cura di', vol: 'vol.', no: 'n.', editedBy: 'a cura di', uploadedBy: 'caricato da', at: 'Disponibile su', accessed: 'Consultato il', video: 'Video', thesis: 'Tesi', per: 'Secondo' },
  de: { and: 'und', amp: '&', asCited: 'zitiert nach', nd: 'o. J.', in: 'In', p: 'S.', pp: 'S.', ed: 'Hrsg.', eds: 'Hrsg.', vol: 'Bd.', no: 'Nr.', editedBy: 'herausgegeben von', uploadedBy: 'hochgeladen von', at: 'Verfügbar unter', accessed: 'Zugriff am', video: 'Video', thesis: 'Abschlussarbeit', per: 'Laut' },
  ru: { and: 'и', amp: 'и', asCited: 'цит. по', nd: 'б. г.', in: 'В', p: 'с.', pp: 'с.', ed: 'ред.', eds: 'ред.', vol: 'т.', no: '№', editedBy: 'под ред.', uploadedBy: 'опубликовано', at: 'Доступно по адресу', accessed: 'Дата обращения', video: 'Видео', thesis: 'Диссертация', per: 'Согласно' },
  ar: { and: 'و', amp: 'و', asCited: 'كما ورد في', nd: 'د.ت.', in: 'في', p: 'ص', pp: 'ص ص', ed: 'محرر', eds: 'محررون', vol: 'مج.', no: 'ع.', editedBy: 'تحرير', uploadedBy: 'نشر', at: 'متاح على', accessed: 'تاريخ الاطلاع', video: 'فيديو', thesis: 'أطروحة', per: 'وفقًا لـ' },
};

// ── Italics ──────────────────────────────────────────────────────────────────
const ON = '\u0001', OFF = '\u0002';
const it = (s: string) => (s ? ON + s + OFF : '');
export const segments = (s: string) => s.split(ON).flatMap((part, i) => { const [a, b] = i ? part.split(OFF) : ['', part]; return [{ text: a, italic: true }, { text: b ?? '', italic: false }]; }).filter((x) => x.text);
export const plain = (s: string) => s.replace(/[\u0001\u0002]/g, '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** A paragraph a word processor pastes with its italics, half-inch indents and double spacing. */
export const toHtml = (paragraphs: string[], indent: 'none' | 'hanging' | 'block' = 'none') => paragraphs.map((p, i) => {
  // From the second paragraph on, a block quotation indents each first line a further half inch.
  const css = indent === 'hanging' ? 'margin-left:36pt;text-indent:-36pt' : indent === 'block' ? `margin-left:36pt;text-indent:${i ? 36 : 0}pt` : 'margin-left:0';
  return `<p style="${css};margin-top:0;margin-bottom:0;line-height:200%">${segments(p).map((s) => (s.italic ? `<i>${esc(s.text)}</i>` : esc(s.text))).join('')}</p>`;
}).join('');

// ── Small pieces ─────────────────────────────────────────────────────────────
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Ends a sentence with a period, unless it already ends in one or in ? or !, even inside italics or quotes. */
const stop = (s: string) => (!s || /[.?!…][\u0002”’»)]*$/.test(s) && !/\)$/.test(s) ? s : `${s}.`);
const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
const dash = (s: string) => s.trim().replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1–');
const same = (a: string, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();
const doiOf = (s: string) => s.trim().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '');
const linkOf = (f: CiteFields) => (f.doi.trim() ? `https://doi.org/${doiOf(f.doi)}` : f.url.trim());
const yearOf = (f: CiteFields) => f.year.split(',')[0].trim();
const dayOf = (f: CiteFields) => f.year.split(',').slice(1).join(',').trim();
const list = (a: string[], and: string, oxford: boolean) => (a.length < 2 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')}${oxford && a.length > 2 ? ',' : ''} ${and} ${a[a.length - 1]}`);

type Person = { family: string; given: string };
const person = (a: string): Person => { const i = a.search(/[,،]/); return i < 0 ? { family: a.trim(), given: '' } : { family: a.slice(0, i).trim(), given: a.slice(i + 1).trim() }; };
/** "María José" → "M. J.", "Jean-Paul" → "J.-P."; initials stay as they are. */
const initials = (given: string) => given.replace(/\.(?=\S)/g, '. ').split(/\s+/).filter(Boolean).map((w) => w.split('-').filter(Boolean).map((x) => `${[...x][0].toUpperCase()}.`).join('-')).join(' ');
const inverted = (p: Person, short: boolean) => (p.given ? `${p.family}, ${short ? initials(p.given) : p.given}` : p.family);
const direct = (p: Person, short: boolean) => (p.given ? `${short ? initials(p.given) : p.given} ${p.family}` : p.family);

/** "15 de marzo de 2020", "March 15, 2020" or "15 mars 2020", from the year and day fields. */
function fullDate(f: CiteFields, lang: Locale, style: CiteStyle): string {
  const y = yearOf(f), d = dayOf(f);
  if (!d || !y) return y;
  if (lang === 'es' || lang === 'pt') return `${d} de ${y}`;
  const en = lang === 'en' && d.match(/^([A-Z][a-z]+) (\d{1,2})$/);
  if (en && style === 'mla') return `${en[2]} ${/^(May|June|July)$/.test(en[1]) ? en[1] : en[1] === 'September' ? 'Sept.' : `${en[1].slice(0, 3)}.`} ${y}`;
  return lang === 'en' ? `${d}, ${y}` : `${d} ${y}`;
}
/** Works that are part of a bigger one take quotation marks where a whole work takes italics. */
const isPart = (t: SourceType) => t === 'journal' || t === 'chapter' || t === 'news';

// ── Reference list ───────────────────────────────────────────────────────────
type Ctx = { f: CiteFields; w: Words; lang: Locale; people: Person[]; editors: Person[]; link: string; today: Date };

function apaRef({ f, w, people, editors, link }: Ctx): string {
  const names = people.map((p) => inverted(p, true));
  const authors = names.length < 2 ? stop(names[0] ?? '') : names.length <= 20 ? `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}` : `${names.slice(0, 19).join(', ')}, . . . ${names[names.length - 1]}`;
  const date = `(${f.year || w.nd}).`;
  const own = (s: string) => (same(s, f.authors[0] ?? '') ? '' : s); // a publisher or site that is also the author is not repeated
  const paren = (...x: string[]) => { const s = x.filter(Boolean).join(', '); return s ? ` (${s})` : ''; };
  const extra = { book: paren(f.edition), report: paren(f.pages), thesis: ` [${[f.thesisKind || w.thesis, f.institution].filter(Boolean).join(', ')}]`, video: ` [${w.video}]` } as Partial<Record<SourceType, string>>;
  const title = f.title ? stop((isPart(f.type) || f.type === 'law' ? f.title : it(f.title)) + (extra[f.type] ?? '')) : '';
  const rest: Record<SourceType, string> = {
    book: stop(own(f.publisher)),
    chapter: join(f.container ? stop(`${w.in} ${editors.length ? `${list(editors.map((e) => direct(e, true)), '&', editors.length > 2)} (${editors.length > 1 ? w.eds : w.ed}), ` : ''}${it(f.container)}${paren(f.edition, f.pages && `${/[–-]/.test(f.pages) ? w.pp : w.p} ${dash(f.pages)}`)}`) : '', stop(own(f.publisher))),
    journal: f.container ? stop(`${it(f.container)}${f.volume ? `, ${it(f.volume)}` : ''}${f.issue ? `${f.volume ? '' : ', '}(${f.issue})` : ''}${f.pages ? `, ${dash(f.pages)}` : ''}`) : '',
    web: stop(own(f.container)),
    thesis: '',
    video: stop(f.container || 'YouTube'),
    law: stop(f.jurisdiction),
    report: stop(own(f.publisher || f.institution)),
    news: stop(it(f.container)),
  };
  // Without an author the title takes the first place.
  return authors && f.type !== 'law' ? join(authors, date, title, rest[f.type], link) : join(title, date, rest[f.type], link);
}

/** Closing quotation marks: English puts the period inside, the other languages outside. */
const quoted = (s: string, lang: Locale) => (/[?!]$/.test(s) ? `“${s}”` : lang === 'en' ? `“${s}.”` : `“${s}”.`);

function mlaRef({ f, w, lang, people, editors, link }: Ctx): string {
  const names = people.length > 2 ? `${inverted(people[0], false)}, et al.` : people.length === 2 ? `${inverted(people[0], false)}, ${w.and} ${direct(people[1], false)}` : people[0] ? inverted(people[0], false) : '';
  const date = fullDate(f, lang, 'mla');
  const pages = f.pages && `${/[–-]/.test(f.pages) ? w.pp : w.p} ${dash(f.pages)}`;
  const whole = f.type === 'book' || f.type === 'report' || f.type === 'thesis' || f.type === 'law';
  const parts: Record<SourceType, string[]> = {
    book: [f.edition, f.publisher, date, link],
    chapter: [it(f.container), editors.length ? `${w.editedBy} ${list(editors.map((e) => direct(e, false)), w.and, lang === 'en')}` : '', f.edition, f.publisher, date, pages, link],
    journal: [it(f.container), f.volume && `${w.vol} ${f.volume}`, f.issue && `${w.no} ${f.issue}`, date, pages, link],
    web: [it(f.container), date, link],
    thesis: [f.institution, f.thesisKind || w.thesis, link],
    video: [it(f.container || 'YouTube'), f.channel && !same(f.channel, f.authors[0] ?? '') ? `${w.uploadedBy} ${f.channel}` : '', date, link],
    law: [f.jurisdiction, date, link],
    report: [f.pages, f.publisher || f.institution, date, link],
    news: [it(f.container), date, link],
  };
  const title = f.title ? (whole ? stop(f.type === 'law' ? f.title : it(f.title)) : quoted(f.title, lang)) : '';
  return join(stop(names), title, f.type === 'thesis' ? stop(date) : '', stop(parts[f.type].filter(Boolean).join(', ')));
}

function chicagoRef({ f, w, lang, people, editors, link }: Ctx): string {
  const shown = people.slice(0, people.length > 10 ? 7 : 10).map((p, i) => (i ? direct(p, false) : inverted(p, false)));
  // After an inverted name English keeps the comma even between two authors.
  const names = people.length > 10 ? `${shown.join(', ')}, et al.` : lang === 'en' && shown.length === 2 ? shown.join(', and ') : list(shown, w.and, lang === 'en');
  const year = stop(yearOf(f) || w.nd), day = dayOf(f), pages = dash(f.pages);
  const title = f.title ? (['book', 'report'].includes(f.type) ? stop(it(f.title)) : f.type === 'law' ? stop(f.title) : quoted(f.title, lang)) : '';
  const rest: Record<SourceType, string[]> = {
    book: [f.edition, f.publisher],
    chapter: [f.container && `${w.in} ${[it(f.container), editors.length ? `${w.editedBy} ${list(editors.map((e) => direct(e, false)), w.and, lang === 'en')}` : '', pages].filter(Boolean).join(', ')}`, f.publisher],
    journal: [`${it(f.container)}${f.volume ? ` ${f.volume}` : ''}${f.issue ? ` (${f.issue})` : ''}${pages ? `: ${pages}` : ''}`],
    web: [same(f.container, f.authors[0] ?? '') ? '' : f.container, day],
    thesis: [[f.thesisKind || w.thesis, f.institution].filter(Boolean).join(', ')],
    video: [`${w.video}, ${f.container || 'YouTube'}`, day],
    law: [f.jurisdiction],
    report: [f.pages, f.publisher || f.institution],
    news: [[it(f.container), day].filter(Boolean).join(', ')],
  };
  return join(...(names && f.type !== 'law' ? [stop(names), year, title] : [title, year]), ...rest[f.type].map(stop), stop(link));
}

function harvardRef({ f, w, lang, people, editors, link, today }: Ctx): string {
  const short = people.map((p) => inverted(p, true));
  const names = short.length > 3 ? `${short[0]} ${it('et al.')}` : list(short, w.and, false);
  const year = `(${yearOf(f) || w.nd})`, day = dayOf(f), pages = f.pages && `${/[–-]/.test(f.pages) ? w.pp : w.p} ${dash(f.pages)}`;
  const part = f.title && `‘${f.title}’`;
  const online = link && (f.doi.trim() ? stop(`${w.at}: ${link}`) : stop(`${w.at}: ${link} (${w.accessed}: ${new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(today)})`));
  const body: Record<SourceType, string[]> = {
    book: [it(f.title), f.edition, f.publisher],
    chapter: [f.container ? `${part}, ${w.in.toLowerCase()} ${editors.length ? `${list(editors.map((e) => inverted(e, true)), w.and, false)} (${(editors.length > 1 ? w.eds : w.ed).toLowerCase()}) ` : ''}${it(f.container)}` : part, [f.publisher, pages].filter(Boolean).join(', ')],
    journal: [[part, it(f.container), `${f.volume}${f.issue ? `(${f.issue})` : ''}`, pages].filter(Boolean).join(', ')],
    web: [[it(f.title), same(f.container, f.authors[0] ?? '') ? '' : f.container].filter(Boolean).join(', ')],
    thesis: [it(f.title), f.thesisKind || w.thesis, f.institution],
    video: [`${it(f.title)} [${w.video}]`, f.container || 'YouTube'],
    law: [it(f.title), f.jurisdiction],
    report: [it(f.title), f.pages, f.publisher || f.institution],
    news: [[part, it(f.container), day].filter(Boolean).join(', ')],
  };
  if (names && f.type !== 'law') return join(names, year, ...body[f.type].map(stop), online);
  // Without an author the title goes before the year.
  const [first, ...others] = body[f.type];
  const title = isPart(f.type) ? part : it(f.title), after = first.startsWith(title) ? first.slice(title.length).replace(/^,\s*/, '').trim() : '';
  return join(title, after || others.some(Boolean) ? year : stop(year), stop(after), ...others.map(stop), online);
}

// ── In the text ──────────────────────────────────────────────────────────────
/** Who is named in the text. Without an author, the title: in italics if it is a whole work, in quotation marks if it is part of one. */
function named(f: CiteFields, people: Person[], style: CiteStyle, w: Words, lang: Locale, paren: boolean): string {
  const s = people.map((p) => p.family).filter(Boolean);
  if (!s.length || f.type === 'law') {
    const title = f.title.split(':')[0].trim();
    return f.type === 'law' && style === 'apa' ? title : isPart(f.type) ? (style === 'harvard' ? `‘${title}’` : `“${title}”`) : it(title);
  }
  const all = style === 'chicago' || style === 'harvard' ? 3 : 2;
  if (s.length > all) return `${s[0]} et al.`;
  return list(s, paren && style === 'apa' ? w.amp : w.and, style === 'chicago' && lang === 'en');
}
/** "p. 5", "pp. 5–7", or as written when it is a paragraph, a section or a time ("párr. 4", "2:15"). */
function locator(page: string, style: CiteStyle, w: Words): string {
  const s = dash(page.replace(/^\s*(pp?|p[aá]gs?|pages?|S|с|ص)\.?\s*(?=[\divxlc])/i, ''));
  if (!s || !/^[\divxlc]+(\s*[–,]\s*[\divxlc]+)*$/i.test(s) || style === 'mla' || style === 'chicago') return s;
  return `${/[–,]/.test(s) ? w.pp : w.p} ${s}`;
}
/** Removes the marks around a whole quotation: the style puts its own, or none in a block. */
const unwrap = (s: string) => { const m = s.trim().match(/^(?:"([^"]*)"|“([^“”]*)”|«([^«»]*)»)$/); return (m ? m[1] ?? m[2] ?? m[3] : s).trim(); };
/** The quotation with its inner marks switched so they do not clash with the outer ones. */
function inner(quote: string, single: boolean): string {
  const s = unwrap(quote);
  return single ? s.replace(/‘([^’]*)’(?!\p{L})/gu, '“$1”').replace(/"([^"]*)"/g, '“$1”') : s.replace(/["“«]([^"“”«»]*)["”»]/g, '‘$1’');
}
export const countWords = (s: string) => s.trim().split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;

export function buildCitation(style: CiteStyle, input: CiteFields, text: InText, lang: Locale, o: { mode?: QuoteMode; today?: Date } = {}): Citation {
  const w = WORDS[lang];
  const f = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, Array.isArray(v) ? v.map(tidy).filter(Boolean) : tidy(v)])) as CiteFields;
  // A title is stored without its closing period; the style adds the one it needs.
  f.title = f.title.replace(/(?<!\.)\.$/, '');
  if (!f.authors.length && f.type === 'video' && f.channel) f.authors = [f.channel];
  if (!f.authors.length && f.type === 'report' && f.institution) f.authors = [f.institution];
  const people = f.authors.map(person), ctx: Ctx = { f, w, lang, people, editors: f.editors.map(person), link: linkOf(f), today: o.today ?? new Date() };
  const reference = { apa: apaRef, mla: mlaRef, chicago: chicagoRef, harvard: harvardRef }[style](ctx);

  const inside = named(f, people, style, w, lang, true), running = named(f, people, style, w, lang, false);
  const y = yearOf(f) || w.nd, loc = locator(text.page, style, w);
  const paren = (l: string) => style === 'mla' ? `(${join(inside, l)})` : style === 'chicago' ? `(${inside} ${y}${l ? `, ${l}` : ''})` : `(${inside}, ${y}${l ? `, ${l}` : ''})`;
  const narr = style === 'mla' ? running : `${running} (${y})`;
  const per = `${w.per}${lang === 'ar' ? '' : ' '}${narr}`;

  let shortQuote: Citation['shortQuote'] = null, blockQuote: Citation['blockQuote'] = null;
  if (text.quote.trim()) {
    const block = o.mode === 'block' || (o.mode !== 'short' && countWords(text.quote) >= BLOCK_WORDS[style]);
    if (block) {
      // Text copied from a PDF breaks every line: only a blank line or a finished sentence starts a new paragraph.
      const ps = text.quote.trim().replace(/(\p{L})-\n(?=\p{Ll})/gu, '$1').split(/\n\s*\n|(?<=[.?!…:”"])\s*\n/).map(tidy).filter(Boolean);
      if (ps.length === 1) ps[0] = unwrap(ps[0]);
      // In a block the citation goes after the closing punctuation, and nothing follows it.
      const end = (tail: string) => ps.map((p, i) => (i === ps.length - 1 ? join(stop(p), tail) : p));
      blockQuote = { parenthetical: end(paren(loc)), narrative: end(loc && `(${loc})`), lead: `${per}:` };
    } else {
      const single = style === 'harvard', q = inner(tidy(text.quote), single).replace(/(?<!\.)[.,;:]$/, '');
      const open = single ? '‘' : '“', close = single ? '’' : '”';
      const bare = lang === 'en' && !/[?!…]$/.test(q) ? `${open}${q}.${close}` : /[?!]$/.test(q) && lang === 'en' ? `${open}${q}${close}` : `${open}${q}${close}.`;
      shortQuote = { parenthetical: `${open}${q}${close} ${paren(loc)}.`, narrative: `${per}, ${loc ? `${open}${q}${close} (${loc}).` : bare}` };
    }
  }
  const original = person(text.citedInAuthor).family;
  const cited = style === 'mla' ? join(inside, loc) : style === 'chicago' ? `${inside} ${y}${loc ? `, ${loc}` : ''}` : `${inside}, ${y}${loc ? `, ${loc}` : ''}`;
  return {
    reference, hanging: style !== 'harvard', parenthetical: paren(''), narrative: narr, shortQuote, blockQuote,
    citedIn: original ? `(${original}${style === 'mla' ? '' : `${style === 'chicago' ? '' : ','} ${text.citedInYear.trim() || w.nd}`}, ${w.asCited} ${cited})` : null,
  };
}
