import { describe, expect, it } from 'vitest';
import { blankFields, buildApa, type ApaInText } from '../apps/web/lib/apa';

const noInText: ApaInText = { page: '', quote: '', citedInAuthor: '', citedInYear: '' };

describe('APA 7 citation engine', () => {
  it('formats a journal article with a DOI and two authors', () => {
    const f = { ...blankFields('journal'), authors: ['García, M.', 'López, J.'], year: '2021', title: 'Un estudio sobre la memoria', container: 'Revista de Psicología', volume: '10', issue: '2', pages: '5-20', doi: '10.1000/xyz' };
    const out = buildApa(f, noInText, 'es');
    expect(out.reference).toBe('García, M., & López, J. (2021). Un estudio sobre la memoria. Revista de Psicología, 10(2), 5-20. https://doi.org/10.1000/xyz');
    expect(out.narrative).toBe('García y López (2021)');
    expect(out.parenthetical).toBe('(García y López, 2021)');
  });

  it('applies the et al. rule from three authors and uses & in English', () => {
    const f = { ...blankFields('journal'), authors: ['García, M.', 'López, J.', 'Pérez, A.'], year: '2021', title: 'T', container: 'R' };
    expect(buildApa(f, noInText, 'es').parenthetical).toBe('(García et al., 2021)');
    const two = { ...blankFields('journal'), authors: ['García, M.', 'López, J.'], year: '2021', title: 'T', container: 'R' };
    expect(buildApa(two, noInText, 'en').parenthetical).toBe('(García & López, 2021)');
  });

  it('moves the title to the front when there is no author (book)', () => {
    const f = { ...blankFields('book'), year: '2019', title: 'Manual de estilo', publisher: 'Editorial X' };
    expect(buildApa(f, noInText, 'es').reference).toBe('Manual de estilo. (2019). Editorial X.');
  });

  it('builds short and block quotes with a page locator', () => {
    const f = { ...blankFields('book'), authors: ['Ruiz, C.'], year: '2020', title: 'Libro', publisher: 'Ed' };
    const out = buildApa(f, { ...noInText, quote: 'el saber ocupa lugar', page: '42' }, 'es');
    expect(out.shortQuote).toBe('"el saber ocupa lugar" (Ruiz, 2020, p. 42)');
    expect(out.blockQuote).toEqual({ text: 'el saber ocupa lugar', citation: '(Ruiz, 2020, p. 42)' });
  });

  it('builds an "as cited in" citation', () => {
    const f = { ...blankFields('book'), authors: ['Ruiz, C.'], year: '2020', title: 'Libro', publisher: 'Ed' };
    expect(buildApa(f, { ...noInText, citedInAuthor: 'Freud, S.', citedInYear: '1923' }, 'es').citedIn)
      .toBe('(Freud, 1923, como se citó en Ruiz, 2020)');
  });

  it('uses (s. f.) when no year is given and leaves quotes null without a quote', () => {
    const f = { ...blankFields('web'), authors: ['OMS'], title: 'Guía', container: 'Sitio OMS', url: 'https://oms.int/guia' };
    const out = buildApa(f, noInText, 'es');
    expect(out.parenthetical).toBe('(OMS, s. f.)');
    expect(out.reference).toBe('OMS (s. f.). Guía. Sitio OMS. https://oms.int/guia');
    expect(out.shortQuote).toBeNull();
    expect(out.blockQuote).toBeNull();
    expect(out.citedIn).toBeNull();
  });
});
