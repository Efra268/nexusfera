/**
 * Compiles a long report (Asistencia académica) into one Markdown document, in the browser.
 * Markers in the text ([S1], [?]) become APA 7 in-text citations; the reference list holds only what was
 * cited. Anything not confirmed in a registry carries the "to be confirmed" mark in both places.
 */
import { buildCitation, blankFields, segments, type CiteFields, type SourceType } from './citations';
import type { Locale } from './i18n';

export type ReportSource = {
  ref: string; verified: boolean; type: SourceType; title: string; authors: string[]; year: string; container: string; publisher: string;
  volume: string; issue: string; pages: string; doi: string; url: string;
};
export type ReportSection = { heading: string; content: string };
export type ReportLabels = { references: string; toConfirm: string };

const fields = (s: ReportSource): CiteFields => ({
  ...blankFields(s.type), authors: s.authors, year: s.year, title: s.title, container: s.container, publisher: s.publisher,
  volume: s.volume, issue: s.issue, pages: s.pages, doi: s.doi, url: s.url,
});
const NO_TEXT = { page: '', quote: '', citedInAuthor: '', citedInYear: '' };
const markdown = (s: string) => segments(s).map((x) => (x.italic ? `*${x.text}*` : x.text)).join('');
export const apa = (s: ReportSource, lang: Locale) => {
  const c = buildCitation('apa', fields(s), NO_TEXT, lang);
  return { reference: markdown(c.reference), inText: c.parenthetical.replace(/[\u0001\u0002]/g, '') };
};

export function compileReport(title: string, sections: ReportSection[], sources: ReportSource[], lang: Locale, l: ReportLabels): string {
  const byRef = new Map(sources.map((s) => [s.ref, s])), used = new Set<string>(), mark = `[${l.toConfirm}]`;
  const cite = (text: string) => text.replace(/(?:\[(?:S\d+|\?)\])+/g, (group) => group.match(/S\d+|\?/g)!.map((r) => {
    const s = byRef.get(r);
    if (!s) return mark;
    used.add(r);
    return apa(s, lang).inText + (s.verified ? '' : ` ${mark}`);
  }).join(' '));
  const body = sections.filter((s) => s.content.trim()).map((s) => `## ${s.heading}\n\n${cite(s.content.trim())}`);
  const refs = [...used].map((r) => byRef.get(r)!).map((s) => apa(s, lang).reference + (s.verified ? '' : ` ${mark}`))
    .sort((a, b) => a.replace(/[*]/g, '').localeCompare(b.replace(/[*]/g, ''), lang));
  return [`# ${title}`, ...body, ...(refs.length ? [`## ${l.references}`, ...refs] : [])].join('\n\n') + '\n';
}
