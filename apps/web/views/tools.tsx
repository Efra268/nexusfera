'use client';
import { AlertTriangle, ArrowRightLeft, Calculator, Coins, Copy, FileDown, Languages, ScanText, Quote, Ruler, SpellCheck, Table2, Plus, TrendingUp, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from '@/components/ui';
import { api, useApp } from '@/lib/client';
import { ELEMENT_NAMES } from '@/lib/element-names';
import { dirOf, LOCALES, RTL, type Key, type Locale } from '@/lib/i18n';
import { ELEMENTS, type Element, type ElementCat } from '@/lib/elements';
import { BLOCK_WORDS, blankFields, buildCitation, countWords, missingFields, plain, segments, SOURCE_TYPES, STYLES, toHtml, type CiteFields, type CiteStyle, type InText, type QuoteMode, type SourceType } from '@/lib/citations';
import { bibliographyText, download } from '@/lib/export';
import { useOnline } from '@/lib/offline';

type Tab = 'grades' | 'convert' | 'periodic' | 'cite' | 'proofread' | 'humanize' | 'translate';
const TABS: [Tab, Key, any][] = [['grades', 'tab_grades', Calculator], ['convert', 'tab_convert', Ruler], ['periodic', 'tab_periodic', Table2], ['cite', 'tab_cite', Quote], ['proofread', 'tab_proofread', SpellCheck], ['humanize', 'tab_humanize', Wand2], ['translate', 'tab_translate', Languages]];
const TONES: ['formal' | 'essay' | 'synthesis', Key][] = [['formal', 'tone_formal'], ['essay', 'tone_essay'], ['synthesis', 'tone_synthesis']];

/** Utilidades Rápidas de Estudio: offline calculators + online AI helpers (citations, proofreader, translator). */
export function Tools() {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>('grades');
  return <>
    <div className="pad" style={{ paddingBottom: '.4rem' }}><h1>{t('tools_title')}</h1></div>
    <div className="tabs" role="tablist" style={{ overflowX: 'auto' }}>{TABS.map(([k, l, I]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}><I size={15} /> {t(l)}</button>)}</div>
    {tab === 'grades' ? <Grades /> : tab === 'convert' ? <Convert /> : tab === 'periodic' ? <Periodic /> : tab === 'cite' ? <Cite /> : tab === 'proofread' ? <Proofread /> : tab === 'humanize' ? <Humanize /> : <Translate />}
  </>;
}

type Indent = 'none' | 'hanging' | 'block';
/** A read-only result with a copy button. Paragraphs may carry italics and an indent, which are kept when pasted into a word processor. */
function ResultBox({ text, label, indent = 'none', lang }: { text: string | string[]; label?: string; indent?: Indent; lang?: Locale }) {
  const { t, toast } = useApp();
  const ps = typeof text === 'string' ? [text] : text, flat = ps.map(plain).join('\n');
  const copy = async () => {
    try {
      if (lang && typeof ClipboardItem !== 'undefined') await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([flat], { type: 'text/plain' }), 'text/html': new Blob([toHtml(ps, indent)], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(flat);
      toast(t('copied_text'));
    } catch { /* the browser did not allow it: the text can still be selected */ }
  };
  return <div className="inner stack" style={{ gap: '.3rem' }}>
    {label && <span className="small mute">{label}</span>}
    <div className={`cite-${indent}`} lang={lang} dir={lang && dirOf(lang)}>{ps.map((p, i) => <p key={i} style={{ whiteSpace: 'pre-wrap', margin: 0, overflowWrap: 'anywhere' }}>{segments(p).map((x, n) => (x.italic ? <em key={n}>{x.text}</em> : x.text))}</p>)}</div>
    <button className="btn slim" style={{ justifySelf: 'start' }} onClick={copy}><Copy size={14} /> {t('copy')}</button>
  </div>;
}

const SRC_LABEL: Record<SourceType, Key> = { book: 'src_book', chapter: 'src_chapter', journal: 'src_journal', web: 'src_web', thesis: 'src_thesis', video: 'src_video', law: 'src_law', report: 'src_report', news: 'src_news' };
/** Which fields each source type shows (authors, title and year are always shown). */
const SRC_FIELDS: Record<SourceType, [keyof CiteFields, Key][]> = {
  chapter: [['container', 'cite_book'], ['editors', 'cite_editors'], ['edition', 'apa_edition'], ['pages', 'apa_pages'], ['publisher', 'apa_publisher'], ['doi', 'apa_doi'], ['url', 'cite_url']],
  book: [['edition', 'apa_edition'], ['publisher', 'apa_publisher'], ['doi', 'apa_doi'], ['url', 'cite_url']],
  journal: [['container', 'apa_journal'], ['volume', 'apa_volume'], ['issue', 'apa_issue'], ['pages', 'apa_pages'], ['doi', 'apa_doi'], ['url', 'cite_url']],
  web: [['container', 'apa_site'], ['url', 'cite_url']],
  thesis: [['thesisKind', 'apa_thesis_kind'], ['institution', 'apa_institution'], ['url', 'cite_url']],
  video: [['channel', 'apa_channel'], ['container', 'apa_platform'], ['url', 'cite_url']],
  law: [['jurisdiction', 'apa_jurisdiction'], ['url', 'cite_url']],
  report: [['institution', 'apa_institution'], ['pages', 'apa_report_num'], ['publisher', 'apa_publisher'], ['url', 'cite_url']],
  news: [['container', 'apa_newspaper'], ['url', 'cite_url']],
};

const STYLE_NOTE: Record<CiteStyle, Key> = { apa: 'cite_note_apa', mla: 'cite_note_mla', chicago: 'cite_note_chicago', harvard: 'cite_note_harvard' };
const NO_TEXT: InText = { page: '', quote: '', citedInAuthor: '', citedInYear: '' };
const names = (s: string) => s.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);

/**
 * Citation generator. The AI, or a DOI lookup, only fills in the form; the person reviews it and the
 * citation is written on the device by the rules of each style, so it also works without a connection.
 */
function Cite() {
  const { t, ai, locale, fail } = useApp();
  const [base, setBase] = useState<CiteFields>(blankFields('journal'));
  const [authors, setAuthors] = useState(''), [editors, setEditors] = useState('');
  const [it, setIt] = useState<InText>(NO_TEXT);
  const [style, setStyle] = useState<CiteStyle>('apa'), [lang, setLang] = useState<Locale>(locale), [mode, setMode] = useState<QuoteMode>('auto');
  const [raw, setRaw] = useState(''), [doi, setDoi] = useState(''), [busy, setBusy] = useState<'text' | 'doi' | null>(null), [found, setFound] = useState<boolean | null>(null);

  const results = useRef<HTMLDivElement>(null);

  const type = base.type;
  const out = useMemo(() => buildCitation(style, { ...base, authors: names(authors), editors: names(editors) }, it, lang, { mode }), [base, authors, editors, it, style, lang, mode]);
  const set = (k: keyof CiteFields, v: string) => setBase((p) => ({ ...p, [k]: v }));
  const fill = (m: any) => {
    const { authors: a = [], editors: e = [], ...rest } = m;
    setAuthors(a.join('; ')); setEditors(e.join('; '));
    setBase({ ...blankFields(m.type || type), ...Object.fromEntries(Object.entries(rest).filter(([k, v]) => k in base && k !== 'type' && typeof v === 'string')) });
  };
  const detect = async () => {
    if (!raw.trim() || busy) return; setBusy('text');
    try {
      const m = await api<any>('POST', '/study/cite/detect', { text: raw });
      // A passage pasted on its own keeps the source already in the form.
      if (m.found) fill(m);
      setIt({ quote: m.quote, page: m.page, citedInAuthor: m.citedInAuthor, citedInYear: m.citedInYear }); setMode('auto'); setFound(m.found);
      if (m.found) requestAnimationFrame(() => results.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const lookup = async () => {
    if (!doi.trim() || busy) return; setBusy('doi');
    try { fill(await api<any>('POST', '/study/cite/lookup', { doi })); setFound(null); } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const ready = authors.trim() !== '' || base.title.trim() !== '';
  const words = countWords(it.quote);
  const [bib, setBib] = useState<string[]>([]);
  const missing = useMemo(() => missingFields({ ...base, authors: names(authors), editors: names(editors) }), [base, authors, editors]);
  const labelOf = (k: keyof CiteFields): Key => k === 'authors' ? 'cite_authors' : k === 'title' ? 'cite_title' : k === 'year' ? 'apa_year' : (SRC_FIELDS[type].find(([kk]) => kk === k)?.[1] ?? 'apa_type');

  return <div className="pad stack" style={{ gap: '.7rem' }}>
    <section className="note stack" style={{ gap: '.5rem' }}>
      <h2 style={{ fontSize: '1.05rem', margin: 0 }}>{t('cite_from_text')}</h2>
      <textarea rows={5} value={raw} maxLength={6000} placeholder={t('cite_text_ph')} aria-label={t('cite_from_text')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setRaw(e.target.value)} />
      {!ai && <p className="small mute" style={{ margin: 0 }}>{t('ai_tool_offline')}</p>}
      <button className="btn main" style={{ justifySelf: 'start' }} disabled={!ai || !!busy || !raw.trim()} aria-busy={busy === 'text'} onClick={detect}><ScanText size={15} /> {t('cite_detect')}</button>
      {found === false && <p className="small" role="status" style={{ margin: 0 }}>{t('cite_not_found')}</p>}
    </section>

    <label className="small mute">{t('apa_type')}<select value={type} onChange={(e) => set('type', e.target.value)}>{SOURCE_TYPES.map((s) => <option key={s} value={s}>{t(SRC_LABEL[s])}</option>)}</select></label>
    <div className="row" style={{ gap: '.4rem' }}>
      <input className="grow" value={doi} maxLength={200} placeholder="DOI: 10.1000/xyz" aria-label="DOI" onChange={(e) => setDoi(e.target.value)} />
      <button className="btn slim" disabled={!!busy || !doi.trim()} aria-busy={busy === 'doi'} onClick={lookup}>{t('apa_lookup')}</button>
    </div>
    <div className="stack" style={{ gap: '.2rem' }}>
      <textarea rows={2} value={authors} maxLength={3000} placeholder={t('apa_authors_ph')} aria-label={t('cite_authors')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setAuthors(e.target.value)} />
      <small className="mute">{t('cite_author_hint')}</small>
    </div>
    <input value={base.title} maxLength={400} placeholder={t('cite_title')} aria-label={t('cite_title')} onChange={(e) => set('title', e.target.value)} />
    <input value={base.year} maxLength={40} placeholder={t('apa_year')} aria-label={t('apa_year')} onChange={(e) => set('year', e.target.value)} />
    {SRC_FIELDS[type].map(([k, lab]) => <input key={k} value={k === 'editors' ? editors : (base[k] as string)} maxLength={500} placeholder={t(lab)} aria-label={t(lab)} onChange={(e) => (k === 'editors' ? setEditors(e.target.value) : set(k, e.target.value))} />)}

    <h2 style={{ fontSize: '1.05rem', margin: '.4rem 0 0' }}>{t('apa_intext')}</h2>
    <textarea rows={3} value={it.quote} maxLength={6000} placeholder={t('apa_quote_ph')} aria-label={t('apa_quote_ph')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setIt({ ...it, quote: e.target.value })} />
    <div className="row wrap" style={{ gap: '.5rem', alignItems: 'flex-end' }}>
      <label className="small mute" style={{ flex: '1 1 9rem' }}>{t('apa_page')}<input value={it.page} maxLength={40} onChange={(e) => setIt({ ...it, page: e.target.value })} /></label>
      <label className="small mute" style={{ flex: '1 1 9rem' }}>{t('cite_mode')}<select value={mode} onChange={(e) => setMode(e.target.value as QuoteMode)}><option value="auto">{t('cite_mode_auto', { n: BLOCK_WORDS[style] })}</option><option value="short">{t('apa_short')}</option><option value="block">{t('apa_block')}</option></select></label>
    </div>
    {it.quote.trim() !== '' && <p className="small mute" style={{ margin: 0 }}>{t('cite_words', { n: words })}{!it.page.trim() && ` · ${t('cite_need_page')}`}</p>}
    <details open={!!it.citedInAuthor || undefined}><summary className="small mute">{t('apa_citedin')}</summary><div className="row" style={{ gap: '.4rem', marginTop: '.4rem' }}>
      <input className="grow" value={it.citedInAuthor} maxLength={200} placeholder={t('apa_citedin_author')} aria-label={t('apa_citedin_author')} onChange={(e) => setIt({ ...it, citedInAuthor: e.target.value })} />
      <input style={{ width: 110 }} value={it.citedInYear} maxLength={40} placeholder={t('apa_citedin_year')} aria-label={t('apa_citedin_year')} onChange={(e) => setIt({ ...it, citedInYear: e.target.value })} />
    </div></details>

    <div ref={results} className="row wrap" style={{ gap: '.5rem', alignItems: 'flex-end', scrollMarginTop: '5rem', marginTop: '.4rem' }}>
      <div className="row wrap" role="group" aria-label={t('cite_style')} style={{ gap: '.4rem', flex: '1 1 18rem' }}>{STYLES.map(([k, l]) => <button key={k} className="btn slim" aria-pressed={style === k} onClick={() => setStyle(k)}>{l}</button>)}</div>
      <label className="small mute" style={{ flex: '1 1 9rem' }}>{t('cite_doc_lang')}<select value={lang} onChange={(e) => setLang(e.target.value as Locale)}>{(Object.keys(LOCALES) as Locale[]).map((l) => <option key={l} value={l}>{LOCALES[l]}</option>)}</select></label>
    </div>
    {ready ? <div className="stack" style={{ gap: '.5rem' }}>
      {found && <p className="small" role="status" style={{ margin: 0 }}>{t('cite_found')}</p>}
      {missing.length > 0 && <p className="note small" role="status" style={{ margin: 0, color: 'var(--warn, #c9821f)' }}><AlertTriangle size={13} /> {t('apa_missing')}: {missing.map((k) => t(labelOf(k))).join(', ')}</p>}
      <p className="note small" style={{ margin: 0 }}>{t(STYLE_NOTE[style])}</p>
      <ResultBox lang={lang} label={t('apa_ref')} text={out.reference} indent={out.hanging ? 'hanging' : 'none'} />
      <div className="row wrap" style={{ gap: '.4rem' }}>
        <button className="btn slim" onClick={() => setBib((b) => [...b, plain(out.reference)])}><Plus size={14} /> {t('bib_add')}</button>
        {bib.length > 0 && <>
          <button className="btn slim" onClick={() => download('bibliografia.txt', bibliographyText(bib), 'text/plain;charset=utf-8')}><FileDown size={14} /> {t('bib_export', { n: bib.length })}</button>
          <button className="btn slim" onClick={() => setBib([])}><Trash2 size={14} /> {t('bib_clear')}</button>
        </>}
      </div>
      {out.shortQuote && <>
        <ResultBox lang={lang} label={`${t('apa_short')} · ${t('apa_parenthetical')}`} text={out.shortQuote.parenthetical} />
        <ResultBox lang={lang} label={`${t('apa_short')} · ${t('apa_narrative')}`} text={out.shortQuote.narrative} />
      </>}
      {out.blockQuote && <>
        <ResultBox lang={lang} label={`${t('apa_block')} · ${t('apa_parenthetical')}`} text={out.blockQuote.parenthetical} indent="block" />
        <ResultBox lang={lang} label={`${t('apa_block')} · ${t('apa_narrative')}: ${plain(out.blockQuote.lead)}`} text={out.blockQuote.narrative} indent="block" />
      </>}
      <ResultBox lang={lang} label={`${t('apa_paraphrase')} · ${t('apa_parenthetical')}`} text={out.parenthetical} />
      <ResultBox lang={lang} label={`${t('apa_paraphrase')} · ${t('apa_narrative')}`} text={out.narrative} />
      {out.citedIn && <ResultBox lang={lang} label={t('apa_citedin')} text={out.citedIn} />}
    </div> : <p className="note small">{t('cite_need_source')}</p>}
  </div>;
}

function Proofread() {
  const { t, ai, fail } = useApp();
  const [text, setText] = useState(''), [out, setOut] = useState(''), [busy, setBusy] = useState(false);
  const [human, setHuman] = useState('');
  const run = async () => { setBusy(true); setHuman(''); try { setOut((await api<{ text: string }>('POST', '/study/proofread', { text })).text); } catch (e) { fail(e); } finally { setBusy(false); } };
  const humanize = async () => { setBusy(true); try { setHuman((await api<{ text: string }>('POST', '/study/humanize', { text: out, tone: 'formal' })).text); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <div className="pad stack" style={{ gap: '.7rem' }}>
    {!ai && <p className="note small">{t('ai_tool_offline')}</p>}
    <textarea rows={6} maxLength={8000} value={text} placeholder={t('proofread_ph')} aria-label={t('proofread_ph')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setText(e.target.value)} />
    <button className="btn main" disabled={busy || !ai || !text.trim()} aria-busy={busy} onClick={run}><SpellCheck size={15} /> {t('proofread_run')}</button>
    {out && <>
      <ResultBox text={out} />
      <button className="btn slim" style={{ alignSelf: 'flex-start' }} disabled={busy || !ai} aria-busy={busy} onClick={humanize}><Wand2 size={14} /> {t('humanize_run')}</button>
    </>}
    {human && <ResultBox label={t('tab_humanize')} text={human} />}
  </div>;
}

function Humanize() {
  const { t, ai, fail } = useApp();
  const [text, setText] = useState(''), [tone, setTone] = useState<'formal' | 'essay' | 'synthesis'>('formal'), [out, setOut] = useState(''), [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { setOut((await api<{ text: string }>('POST', '/study/humanize', { text, tone })).text); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <div className="pad stack" style={{ gap: '.7rem' }}>
    {!ai && <p className="note small">{t('ai_tool_offline')}</p>}
    <p className="note small">{t('humanize_help')}</p>
    <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>{TONES.map(([k, l]) => <button key={k} className="btn slim" aria-pressed={tone === k} onClick={() => setTone(k)}>{t(l)}</button>)}</div>
    <textarea rows={6} maxLength={8000} value={text} placeholder={t('humanize_ph')} aria-label={t('humanize_ph')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setText(e.target.value)} />
    <button className="btn main" disabled={busy || !ai || !text.trim()} aria-busy={busy} onClick={run}><Wand2 size={15} /> {t('humanize_run')}</button>
    {out && <ResultBox text={out} />}
  </div>;
}

function Translate() {
  const { t, ai, locale, fail } = useApp();
  const [text, setText] = useState(''), [to, setTo] = useState<Locale>(locale === 'en' ? 'es' : 'en'), [out, setOut] = useState(''), [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { setOut((await api<{ text: string }>('POST', '/study/translate', { text, to })).text); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <div className="pad stack" style={{ gap: '.7rem' }}>
    {!ai && <p className="note small">{t('ai_tool_offline')}</p>}
    <textarea rows={6} maxLength={8000} value={text} placeholder={t('translate_ph')} aria-label={t('translate_ph')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setText(e.target.value)} />
    <label className="small mute">{t('translate_to')} <select value={to} onChange={(e) => setTo(e.target.value as Locale)}>{(Object.keys(LOCALES) as Locale[]).map((l) => <option key={l} value={l}>{LOCALES[l]}</option>)}</select></label>
    <button className="btn main" disabled={busy || !ai || !text.trim()} aria-busy={busy} onClick={run}><Languages size={15} /> {t('translate_run')}</button>
    {out && <ResultBox text={out} />}
  </div>;
}

// ── Weighted grade calculator ──────────────────────────────────────────────────
function Grades() {
  const { t, locale } = useApp();
  const [rows, setRows] = useState<{ g: string; w: string }[]>([{ g: '', w: '1' }, { g: '', w: '1' }]);
  const set = (i: number, k: 'g' | 'w', v: string) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const nums = rows.map((r) => ({ g: parseFloat(r.g), w: parseFloat(r.w) })).filter((r) => isFinite(r.g) && isFinite(r.w) && r.w >= 0);
  const wsum = nums.reduce((a, r) => a + r.w, 0);
  const weighted = wsum > 0 ? nums.reduce((a, r) => a + r.g * r.w, 0) / wsum : null;
  const simple = nums.length ? nums.reduce((a, r) => a + r.g, 0) / nums.length : null;
  const fmt = (x: number) => x.toLocaleString(locale, { maximumFractionDigits: 2 });
  return <div className="pad stack" style={{ gap: '.8rem' }}>
    <p className="note small">{t('grades_help')}</p>
    <div className="stack" style={{ gap: '.4rem' }}>
      <div className="row small mute" style={{ gap: '.5rem' }}><span className="grow">{t('grade')}</span><span style={{ width: 90 }}>{t('weight')}</span><span style={{ width: 32 }} /></div>
      {rows.map((r, i) => <div key={i} className="row" style={{ gap: '.5rem' }}>
        <input className="grow" type="number" inputMode="decimal" step="any" value={r.g} placeholder={t('grade')} aria-label={`${t('grade')} ${i + 1}`} onChange={(e) => set(i, 'g', e.target.value)} />
        <input style={{ width: 90 }} type="number" inputMode="decimal" step="any" min="0" value={r.w} aria-label={`${t('weight')} ${i + 1}`} onChange={(e) => set(i, 'w', e.target.value)} />
        <button className="icon bad" aria-label={t('delete')} disabled={rows.length <= 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
      </div>)}
      <button className="btn slim" onClick={() => setRows([...rows, { g: '', w: '1' }])}><Plus size={14} /> {t('add_row')}</button>
    </div>
    <div className="inner stack" style={{ gap: '.3rem' }}>
      <div className="row"><span className="grow">{t('weighted_avg')}</span><strong style={{ fontSize: '1.3rem' }}>{weighted === null ? '—' : fmt(weighted)}</strong></div>
      <div className="row small mute"><span className="grow">{t('simple_avg')}</span><span>{simple === null ? '—' : fmt(simple)}</span></div>
    </div>
  </div>;
}

// ── Unit converter ─────────────────────────────────────────────────────────────
type Cat = { key: Key; units: { sym: string; k: number }[]; temp?: boolean };
const CATS: Cat[] = [
  { key: 'cat_length', units: [{ sym: 'mm', k: 0.001 }, { sym: 'cm', k: 0.01 }, { sym: 'm', k: 1 }, { sym: 'km', k: 1000 }, { sym: 'in', k: 0.0254 }, { sym: 'ft', k: 0.3048 }, { sym: 'mi', k: 1609.344 }] },
  { key: 'cat_mass', units: [{ sym: 'mg', k: 1e-6 }, { sym: 'g', k: 0.001 }, { sym: 'kg', k: 1 }, { sym: 't', k: 1000 }, { sym: 'lb', k: 0.453592 }, { sym: 'oz', k: 0.0283495 }] },
  { key: 'cat_volume', units: [{ sym: 'mL', k: 0.001 }, { sym: 'L', k: 1 }, { sym: 'm³', k: 1000 }, { sym: 'gal', k: 3.78541 }] },
  { key: 'cat_energy', units: [{ sym: 'J', k: 1 }, { sym: 'kJ', k: 1000 }, { sym: 'cal', k: 4.184 }, { sym: 'kcal', k: 4184 }, { sym: 'Wh', k: 3600 }, { sym: 'eV', k: 1.602176634e-19 }] },
  { key: 'cat_pressure', units: [{ sym: 'Pa', k: 1 }, { sym: 'kPa', k: 1000 }, { sym: 'atm', k: 101325 }, { sym: 'bar', k: 100000 }, { sym: 'mmHg', k: 133.322 }, { sym: 'psi', k: 6894.76 }] },
  { key: 'cat_speed', units: [{ sym: 'm/s', k: 1 }, { sym: 'km/h', k: 0.277778 }, { sym: 'mph', k: 0.44704 }] },
  { key: 'cat_temp', units: [{ sym: '°C', k: 1 }, { sym: '°F', k: 1 }, { sym: 'K', k: 1 }], temp: true },
];
const toC = (v: number, u: string) => u === '°C' ? v : u === '°F' ? (v - 32) * 5 / 9 : v - 273.15;
const fromC = (c: number, u: string) => u === '°C' ? c : u === '°F' ? c * 9 / 5 + 32 : c + 273.15;

function Convert() {
  const { t, locale } = useApp();
  const [ci, setCi] = useState(0);
  const [fx, setFx] = useState(false);
  const cat = CATS[ci];
  const [from, setFrom] = useState(cat.units[0].sym);
  const [to, setTo] = useState(cat.units[1]?.sym ?? cat.units[0].sym);
  const [val, setVal] = useState('1');
  const pickCat = (i: number) => { setCi(i); setFrom(CATS[i].units[0].sym); setTo(CATS[i].units[1]?.sym ?? CATS[i].units[0].sym); };
  const out = useMemo(() => {
    const v = parseFloat(val); if (!isFinite(v)) return null;
    if (cat.temp) return fromC(toC(v, from), to);
    const kf = cat.units.find((u) => u.sym === from)!.k, kt = cat.units.find((u) => u.sym === to)!.k;
    return v * kf / kt;
  }, [val, from, to, cat]);
  return <div className="pad stack" style={{ gap: '.8rem' }}>
    <div className="row wrap" style={{ gap: '.4rem' }}>
      {CATS.map((c, i) => <button key={c.key} className="btn slim" aria-pressed={!fx && i === ci} onClick={() => { setFx(false); pickCat(i); }}>{t(c.key)}</button>)}
      <button className="btn slim" aria-pressed={fx} onClick={() => setFx(true)}><Coins size={14} /> {t('cat_divisas')}</button>
    </div>
    {fx ? <Fx /> : <>
      <div className="row wrap" style={{ gap: '.5rem', alignItems: 'flex-end' }}>
        <label className="small mute" style={{ flex: '1 1 100%' }}>{t('convert_value')}<br /><input className="grow" style={{ width: '100%' }} type="number" inputMode="decimal" step="any" value={val} onChange={(e) => setVal(e.target.value)} /></label>
        <select style={{ flex: '1 1 5rem', width: 'auto' }} value={from} aria-label={t('from_unit')} onChange={(e) => setFrom(e.target.value)}>{cat.units.map((u) => <option key={u.sym} value={u.sym}>{u.sym}</option>)}</select>
        <span aria-hidden style={{ alignSelf: 'center' }}>{RTL.includes(locale) ? '←' : '→'}</span>
        <select style={{ flex: '1 1 5rem', width: 'auto' }} value={to} aria-label={t('to_unit')} onChange={(e) => setTo(e.target.value)}>{cat.units.map((u) => <option key={u.sym} value={u.sym}>{u.sym}</option>)}</select>
      </div>
      <div className="inner row"><span className="grow">{t('result')}</span><strong style={{ fontSize: '1.3rem' }}>{out === null ? '—' : `${out.toLocaleString(locale, { maximumFractionDigits: 6 })} ${to}`}</strong></div>
    </>}
  </div>;
}

type FxConv = { from: string; to: string; rate: number; amount: number; value: number; inverse: number; date: string; fetchedAt?: string; stale?: boolean };
type FxHist = { from: string; to: string; supported: boolean; points: { d: string; v: number }[] };
/** A tiny SVG line chart of the recent rate, with the overall change marked — like Google's currency widget. */
function Spark({ points, locale }: { points: { d: string; v: number }[]; locale: Locale }) {
  if (points.length < 2) return null;
  const vs = points.map((p) => p.v), min = Math.min(...vs), max = Math.max(...vs), span = max - min || 1;
  const W = 300, H = 72, x = (i: number) => (i / (points.length - 1)) * W, y = (v: number) => H - 4 - ((v - min) / span) * (H - 8);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const first = vs[0], last = vs[vs.length - 1], pct = ((last - first) / first) * 100, up = last >= first;
  const col = up ? '#2fbf71' : '#e5484d';
  return <div className="stack" style={{ gap: '.25rem' }}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label={`${pct.toFixed(2)}%`}>
      <path d={`${d} L${W} ${H} L0 ${H} Z`} fill={col} fillOpacity="0.08" />
      <path d={d} fill="none" stroke={col} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
    <div className="row small mute" style={{ justifyContent: 'space-between' }}>
      <span>{new Date(points[0].d).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</span>
      <span style={{ color: col }}>{up ? '▲' : '▼'} {Math.abs(pct).toFixed(2)}%</span>
      <span>{new Date(points[points.length - 1].d).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</span>
    </div>
  </div>;
}

/** Currency converter (Divisas): live daily rates for every currency, a Google-style quote and a 30-day chart. */
function Fx() {
  const { t, locale } = useApp();
  const online = useOnline();
  const [codes, setCodes] = useState<string[]>([]);
  const [from, setFrom] = useState('USD'), [to, setTo] = useState('EUR'), [amount, setAmount] = useState('1');
  const [conv, setConv] = useState<FxConv | null>(null), [hist, setHist] = useState<FxHist | null>(null);
  const [err, setErr] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; (async () => { try { const d = await api<{ codes: string[] }>('GET', '/study/fx'); if (live) setCodes(d.codes); } catch { /* keep defaults */ } })(); return () => { live = false; }; }, []);
  useEffect(() => {
    let live = true; setBusy(true); setErr(false);
    (async () => { try { const c = await api<FxConv>('GET', `/study/fx/convert?from=${from}&to=${to}&amount=${encodeURIComponent(amount || '1')}`); if (live) setConv(c); } catch { if (live) { setConv(null); setErr(true); } } finally { if (live) setBusy(false); } })();
    return () => { live = false; };
  }, [from, to, amount]);
  useEffect(() => { let live = true; setHist(null); (async () => { try { const h = await api<FxHist>('GET', `/study/fx/history?from=${from}&to=${to}`); if (live) setHist(h); } catch { if (live) setHist(null); } })(); return () => { live = false; }; }, [from, to]);
  const swap = () => { setFrom(to); setTo(from); };
  const opts = (codes.length ? codes : [from, to]);
  const nf = (n: number, d = 4) => n.toLocaleString(locale, { maximumFractionDigits: d });
  // Localized currency and country names straight from the platform — no bundled table to keep up to date.
  const ccy = useMemo(() => { try { return new Intl.DisplayNames([locale], { type: 'currency' }); } catch { return null; } }, [locale]);
  const region = useMemo(() => { try { return new Intl.DisplayNames([locale], { type: 'region' }); } catch { return null; } }, [locale]);
  const cname = (c: string) => ccy?.of(c) ?? c;
  const flag = (c: string) => {
    if (c === 'EUR') return '🇪🇺';
    const p = c.slice(0, 2).toUpperCase();
    const rn = region?.of(p);
    if (!/^[A-Z]{2}$/.test(p) || !rn || rn.toUpperCase() === p) return '';
    return String.fromCodePoint(...[...p].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
  };
  const country = (c: string) => {
    if (c === 'EUR') return region?.of('EU') ?? '';
    const p = c.slice(0, 2).toUpperCase();
    const rn = region?.of(p);
    return rn && rn.toUpperCase() !== p ? rn : '';
  };
  const label = (c: string) => `${flag(c)} ${c} — ${cname(c)}`.trim();
  const nameLine = (c: string) => { const co = country(c); return `${flag(c)} ${cname(c)}${co ? ` · ${co}` : ''}`.trim(); };
  return <div className="stack" style={{ gap: '.8rem' }}>
    <div className="row wrap" style={{ gap: '.5rem', alignItems: 'flex-end' }}>
      <label className="small mute" style={{ flex: '1 1 100%' }}>{t('fx_amount')}<br /><input className="grow" style={{ width: '100%' }} type="number" inputMode="decimal" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <select style={{ flex: '1 1 6rem', width: 'auto' }} value={from} aria-label={t('fx_from')} onChange={(e) => setFrom(e.target.value)}>{opts.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
      <button className="icon" aria-label={t('fx_swap')} onClick={swap}><ArrowRightLeft size={16} /></button>
      <select style={{ flex: '1 1 6rem', width: 'auto' }} value={to} aria-label={t('fx_to')} onChange={(e) => setTo(e.target.value)}>{opts.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
    </div>
    {err ? <p className="note small bad">{t('e_fx_unreachable' as Key)}</p> : conv && <>
      <div className="inner stack" style={{ gap: '.3rem' }}>
        <strong style={{ fontSize: '1.5rem' }}>{nf(conv.value, 2)} {conv.to}</strong>
        <span className="small mute">{nameLine(conv.from)} {RTL.includes(locale) ? '←' : '→'} {nameLine(conv.to)}</span>
        <span className="small mute">{nf(conv.amount, 2)} {conv.from} · 1 {conv.from} = {nf(conv.rate)} {conv.to} · 1 {conv.to} = {nf(conv.inverse)} {conv.from}</span>
        <span className="small mute">{t('fx_updated')}: {new Date(conv.date).toLocaleDateString(locale, { dateStyle: 'medium' })}{conv.stale && ` · ${t('fx_stale')}`}</span>
        {(!online || conv.stale) && <span className="small" style={{ color: 'var(--warn, #c9821f)' }}><AlertTriangle size={12} /> {t(online ? 'fx_stale_note' : 'fx_offline')}</span>}
      </div>
      <div className="stack" style={{ gap: '.3rem' }}>
        <span className="small mute" style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}><TrendingUp size={14} /> {t('fx_30d')}</span>
        {hist?.supported && hist.points.length > 1 ? <Spark points={hist.points} locale={locale} /> : <p className="note small">{t('fx_no_chart')}</p>}
      </div>
    </>}
    {busy && !conv && <p className="note small">…</p>}
    <p className="note small">{t('fx_help')}</p>
  </div>;
}

// ── Periodic table ─────────────────────────────────────────────────────────────
const CAT_KEY: Record<ElementCat, Key> = { alkali: 'cat_alkali', alkaline: 'cat_alkaline', transition: 'cat_transition', post: 'cat_post', metalloid: 'cat_metalloid', nonmetal: 'cat_nonmetal', noble: 'cat_noble', lanthanide: 'cat_lanthanide', actinide: 'cat_actinide', unknown: 'cat_unknown' };
const CAT_COLOR: Record<ElementCat, string> = { alkali: '#e67e22', alkaline: '#f1c40f', transition: '#3498db', post: '#1abc9c', metalloid: '#16a085', nonmetal: '#2ecc71', noble: '#9b59b6', lanthanide: '#e74c3c', actinide: '#c0392b', unknown: '#7f8c8d' };

function Periodic() {
  const { t, locale } = useApp();
  const [sel, setSel] = useState<Element | null>(null);
  const nameOf = (el: Element) => locale === 'es' ? el.es : locale === 'en' ? el.en : ELEMENT_NAMES[locale][el.n - 1];
  return <div className="pad stack" style={{ gap: '.8rem' }}>
    <div style={{ overflowX: 'auto' }}>
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(18, minmax(26px, 1fr))', gridAutoRows: '30px', gap: 2, minWidth: 560 }}>
        {ELEMENTS.map((el) => <button key={el.n} title={`${el.n} · ${nameOf(el)}`} aria-label={`${el.n} · ${el.sym} · ${nameOf(el)}`} onClick={() => setSel(el)}
          style={{ gridColumn: el.x, gridRow: el.y, background: CAT_COLOR[el.cat], color: '#fff', border: 'none', borderRadius: 3, fontSize: '.62rem', fontWeight: 700, cursor: 'pointer', lineHeight: 1, padding: 0 }}>
          <span style={{ display: 'block', fontSize: '.5rem', fontWeight: 400 }}>{el.n}</span>{el.sym}</button>)}
      </div>
    </div>
    <div className="row wrap small" style={{ gap: '.5rem' }}>{(Object.keys(CAT_KEY) as ElementCat[]).map((c) => <span key={c} className="row" style={{ gap: '.25rem', alignItems: 'center' }}><span style={{ width: 11, height: 11, borderRadius: 2, background: CAT_COLOR[c], display: 'inline-block' }} />{t(CAT_KEY[c])}</span>)}</div>
    {sel && <Dialog title={`${sel.n} · ${sel.sym}`} onClose={() => setSel(null)}><div className="stack" style={{ gap: '.4rem', textAlign: 'center' }}>
      <div style={{ fontSize: '3rem', fontWeight: 700, color: CAT_COLOR[sel.cat] }}>{sel.sym}</div>
      <strong>{nameOf(sel)}</strong>
      <div className="row" style={{ justifyContent: 'center', gap: '1.4rem' }}>
        <span className="stack" style={{ gap: 0 }}><strong>{sel.n}</strong><span className="small mute">{t('atomic_number')}</span></span>
        <span className="stack" style={{ gap: 0 }}><strong>{sel.mass}</strong><span className="small mute">{t('atomic_mass')}</span></span>
      </div>
      <span className="row" style={{ justifyContent: 'center', gap: '.3rem' }}><span style={{ width: 11, height: 11, borderRadius: 2, background: CAT_COLOR[sel.cat], display: 'inline-block' }} />{t(CAT_KEY[sel.cat])}</span>
    </div></Dialog>}
  </div>;
}
