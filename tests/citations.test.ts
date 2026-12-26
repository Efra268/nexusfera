import { describe, expect, it } from 'vitest';
import { blankFields, buildCitation, missingFields, plain, segments, toHtml, type CiteFields, type CiteStyle, type InText, type QuoteMode, type SourceType } from '../apps/web/lib/citations';
import type { Locale } from '../apps/web/lib/i18n';

const none: InText = { page: '', quote: '', citedInAuthor: '', citedInYear: '' };
const src = (type: SourceType, x: Partial<CiteFields>): CiteFields => ({ ...blankFields(type), ...x });
const build = (style: CiteStyle, f: CiteFields, x: Partial<InText> = {}, lang: Locale = 'es', mode?: QuoteMode) => buildCitation(style, f, { ...none, ...x }, lang, { mode, today: new Date('2026-12-26T12:00:00Z') });
const ref = (style: CiteStyle, f: CiteFields, lang: Locale = 'es') => plain(build(style, f, {}, lang).reference);
const italics = (s: string) => segments(s).filter((x) => x.italic).map((x) => x.text);

const article = src('journal', { authors: ['García, María José', 'López, Juan'], year: '2021', title: 'Un estudio sobre la memoria', container: 'Revista de Psicología', volume: '10', issue: '2', pages: '5-20', doi: 'https://doi.org/10.1000/xyz' });
const book = src('book', { authors: ['Ruiz, Carmen'], year: '2020', title: 'El saber', publisher: 'Planeta', edition: '2.ª ed.' });
const long = Array.from({ length: 40 }, (_, i) => `palabra${i}`).join(' ');

describe('APA 7', () => {
  it('writes each kind of reference with its italics', () => {
    const a = build('apa', article);
    expect(plain(a.reference)).toBe('García, M. J., & López, J. (2021). Un estudio sobre la memoria. Revista de Psicología, 10(2), 5–20. https://doi.org/10.1000/xyz');
    expect(italics(a.reference)).toEqual(['Revista de Psicología', '10']);
    expect(ref('apa', book)).toBe('Ruiz, C. (2020). El saber (2.ª ed.). Planeta.');
    expect(italics(build('apa', book).reference)).toEqual(['El saber']);
    expect(ref('apa', src('chapter', { authors: ['Soto, Ana'], year: '2019', title: 'La duda', container: 'Pensar hoy', editors: ['Gil, Luis', 'Mora, Eva'], pages: '10-25', publisher: 'Alianza' }))).toBe('Soto, A. (2019). La duda. En L. Gil & E. Mora (Eds.), Pensar hoy (pp. 10–25). Alianza.');
    expect(ref('apa', src('web', { authors: ['Organización Mundial de la Salud'], year: '2022, 5 de marzo', title: '¿Qué es la salud?', container: 'Organización Mundial de la Salud', url: 'https://who.int/x' }))).toBe('Organización Mundial de la Salud. (2022, 5 de marzo). ¿Qué es la salud? https://who.int/x');
    expect(ref('apa', src('thesis', { authors: ['Díaz, Leo'], year: '2018', title: 'Mareas', thesisKind: 'Tesis de maestría', institution: 'Universidad de El Salvador' }))).toBe('Díaz, L. (2018). Mareas [Tesis de maestría, Universidad de El Salvador].');
    expect(ref('apa', src('video', { channel: 'CrashCourse', year: '2015', title: 'Physics', url: 'https://youtu.be/x' }))).toBe('CrashCourse. (2015). Physics [Video]. YouTube. https://youtu.be/x');
    expect(ref('apa', src('news', { authors: ['Paz, Iris'], year: '2023, 2 de mayo', title: 'Sube el agua', container: 'El Diario' }))).toBe('Paz, I. (2023, 2 de mayo). Sube el agua. El Diario.');
  });
  it('puts the title first without an author, and names it in the text', () => {
    const f = src('book', { year: '2019', title: 'Manual de estilo', publisher: 'Editorial X' }), out = build('apa', f);
    expect(plain(out.reference)).toBe('Manual de estilo. (2019). Editorial X.');
    expect(plain(out.parenthetical)).toBe('(Manual de estilo, 2019)');
    expect(italics(out.parenthetical)).toEqual(['Manual de estilo']);
    expect(plain(build('apa', src('news', { title: 'Sube el agua', container: 'El Diario' })).parenthetical)).toBe('(“Sube el agua”, s. f.)');
  });
  it('names one, two or more authors, and whole organisations', () => {
    expect([build('apa', article).parenthetical, build('apa', article).narrative]).toEqual(['(García y López, 2021)', 'García y López (2021)']);
    expect(build('apa', article, {}, 'en').parenthetical).toBe('(García & López, 2021)');
    expect(build('apa', { ...article, authors: ['García, M.', 'López, J.', 'Pérez, A.'] }).parenthetical).toBe('(García et al., 2021)');
    expect(build('apa', { ...article, authors: ['World Health Organization'], year: '' }, {}, 'en').parenthetical).toBe('(World Health Organization, n.d.)');
    const many = Array.from({ length: 22 }, (_, i) => `A${i + 1}, B.`);
    expect(ref('apa', { ...article, authors: many })).toContain('A19, B., . . . A22, B. (2021)');
  });
  it('chooses a short quotation or a block by the 40-word rule', () => {
    const short = build('apa', book, { quote: '"El “saber” ocupa lugar."', page: '42' });
    expect(short.shortQuote).toEqual({ parenthetical: '“El ‘saber’ ocupa lugar” (Ruiz, 2020, p. 42).', narrative: 'Según Ruiz (2020), “El ‘saber’ ocupa lugar” (p. 42).' });
    expect(short.blockQuote).toBeNull();
    const block = build('apa', book, { quote: `${long}.`, page: '42-43' });
    expect(block.shortQuote).toBeNull();
    expect(block.blockQuote).toEqual({ parenthetical: [`${long}. (Ruiz, 2020, pp. 42–43)`], narrative: [`${long}. (pp. 42–43)`], lead: 'Según Ruiz (2020):' });
    expect(build('apa', book, { quote: long.replace('palabra0 ', '') }).shortQuote).not.toBeNull();
    expect(build('apa', book, { quote: 'Corta' }, 'es', 'block').blockQuote).not.toBeNull();
  });
  it('keeps the paragraphs of a block but not the line breaks of a PDF', () => {
    const q = build('apa', book, { quote: 'Primera línea cor-\ntada sin fin.\nSegundo párrafo', page: 'párr. 4' }, 'es', 'block').blockQuote!;
    expect(q.parenthetical).toEqual(['Primera línea cortada sin fin.', 'Segundo párrafo. (Ruiz, 2020, párr. 4)']);
  });
  it('cites a source through another one', () => {
    expect(build('apa', book, { citedInAuthor: 'Freud, S.', citedInYear: '1923' }).citedIn).toBe('(Freud, 1923, como se citó en Ruiz, 2020)');
    expect(build('apa', book).citedIn).toBeNull();
  });
});

describe('other styles', () => {
  const en = { ...article, title: 'On memory', container: 'Mind' };
  it('MLA 9', () => {
    expect(ref('mla', en, 'en')).toBe('García, María José, and Juan López. “On memory.” Mind, vol. 10, no. 2, 2021, pp. 5–20, https://doi.org/10.1000/xyz.');
    expect(ref('mla', src('web', { title: 'Clima', container: 'NASA', year: '2020, March 5', url: 'https://nasa.gov' }), 'en')).toBe('“Clima.” NASA, 5 Mar. 2020, https://nasa.gov.');
    const q = build('mla', en, { quote: 'We forget.', page: 'p. 7' }, 'en').shortQuote!;
    expect(q).toEqual({ parenthetical: '“We forget” (García and López 7).', narrative: 'According to García and López, “We forget” (7).' });
  });
  it('Chicago author-date', () => {
    expect(ref('chicago', en, 'en')).toBe('García, María José, and Juan López. 2021. “On memory.” Mind 10 (2): 5–20. https://doi.org/10.1000/xyz.');
    expect(ref('chicago', book)).toBe('Ruiz, Carmen. 2020. El saber. 2.ª ed. Planeta.');
    expect(build('chicago', { ...en, authors: ['A, B.', 'C, D.', 'E, F.'] }, { quote: 'Yes', page: '5' }, 'en').shortQuote!.parenthetical).toBe('“Yes” (A, C, and E 2021, 5).');
  });
  it('Harvard', () => {
    expect(ref('harvard', en, 'en')).toBe('García, M. J. and López, J. (2021) ‘On memory’, Mind, 10(2), pp. 5–20. Available at: https://doi.org/10.1000/xyz.');
    expect(ref('harvard', src('web', { title: 'Clima', container: 'NASA', year: '2020', url: 'https://nasa.gov' }))).toBe('Clima (2020) NASA. Disponible en: https://nasa.gov (Consultado: 26 de diciembre de 2026).');
    expect(build('harvard', book, { quote: 'Un “sí” rotundo', page: '3' }).shortQuote!.parenthetical).toBe('‘Un “sí” rotundo’ (Ruiz, 2020, p. 3).');
    expect(build('harvard', book).hanging).toBe(false);
  });
  it('writes something sensible for every style, source and language, with fields missing', () => {
    for (const s of ['apa', 'mla', 'chicago', 'harvard'] as CiteStyle[]) for (const type of ['book', 'chapter', 'journal', 'web', 'thesis', 'video', 'law', 'report', 'news'] as SourceType[]) for (const l of ['es', 'en', 'fr', 'pt', 'it', 'de', 'ru', 'ar'] as Locale[])
      for (const f of [src(type, { title: 'T' }), src(type, { authors: ['A, B.'], title: 'T' }), src(type, { ...article, type, editors: ['E, F.'], publisher: 'P', institution: 'I', jurisdiction: 'J' })]) {
        const r = ref(s, f, l); expect(r, `${s} ${type} ${l}`).not.toMatch(/undefined|\.\.(?! \.)(?!$)| {2}|\( ?\)| [.,;]|,,|\(,|‘’|“”/);
      }
  });
});

describe('APA 7 — incomplete-field warning', () => {
  it('flags recommended fields that are empty, per source type', () => {
    expect(missingFields(blankFields('journal'))).toEqual(expect.arrayContaining(['authors', 'year', 'title', 'container']));
    expect(missingFields(blankFields('book'))).toEqual(expect.arrayContaining(['publisher']));
    expect(missingFields(blankFields('web'))).toEqual(expect.arrayContaining(['url']));
  });
  it('reports nothing once the recommended fields are present', () => {
    expect(missingFields(article)).toEqual([]);
    expect(missingFields(book)).toEqual([]);
    expect(missingFields(src('web', { authors: ['A, B.'], year: '2020', title: 'T', container: 'NASA', url: 'https://nasa.gov' }))).toEqual([]);
  });
});

it('copies to a word processor with italics and indents', () => {
  const html = toHtml([build('apa', { ...book, title: 'A < B' }).reference], 'hanging');
  expect(html).toContain('margin-left:36pt;text-indent:-36pt'); expect(html).toContain('<i>A &lt; B</i>');
  expect(toHtml(['uno', 'dos'], 'block')).toContain('margin-left:36pt;text-indent:36pt');
});
