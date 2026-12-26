'use client';
import { Calculator, Copy, Languages, Quote, Ruler, SpellCheck, Table2, Plus, Trash2, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui';
import { api, useApp } from '@/lib/client';
import { ELEMENT_NAMES } from '@/lib/element-names';
import { LOCALES, RTL, type Key, type Locale } from '@/lib/i18n';
import { ELEMENTS, type Element, type ElementCat } from '@/lib/elements';
import { blankFields, buildApa, SOURCE_TYPES, type ApaFields, type ApaInText, type SourceType } from '@/lib/apa';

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

/** A read-only result box with a copy button, an optional label and optional hanging indent. */
function ResultBox({ text, label, hang }: { text: string; label?: string; hang?: boolean }) {
  const { t, toast } = useApp();
  return <div className="inner stack" style={{ gap: '.3rem' }}>
    {label && <span className="small mute">{label}</span>}
    <p style={{ whiteSpace: 'pre-wrap', margin: 0, ...(hang ? { paddingInlineStart: '2em', textIndent: '-2em' } : {}) }}>{text}</p>
    <button className="btn slim" style={{ alignSelf: 'flex-start' }} onClick={() => { navigator.clipboard?.writeText(text).then(() => toast(t('copied'))).catch(() => {}); }}><Copy size={14} /> {t('copy')}</button>
  </div>;
}

const SRC_LABEL: Record<SourceType, Key> = { book: 'src_book', journal: 'src_journal', web: 'src_web', thesis: 'src_thesis', video: 'src_video', law: 'src_law', report: 'src_report', news: 'src_news' };
/** Which fields each source type shows (authors, title and year are always shown). */
const SRC_FIELDS: Record<SourceType, [keyof ApaFields, Key][]> = {
  book: [['edition', 'apa_edition'], ['publisher', 'apa_publisher'], ['url', 'cite_url']],
  journal: [['container', 'apa_journal'], ['volume', 'apa_volume'], ['issue', 'apa_issue'], ['pages', 'apa_pages'], ['doi', 'apa_doi'], ['url', 'cite_url']],
  web: [['container', 'apa_site'], ['url', 'cite_url']],
  thesis: [['thesisKind', 'apa_thesis_kind'], ['institution', 'apa_institution'], ['url', 'cite_url']],
  video: [['channel', 'apa_channel'], ['container', 'apa_platform'], ['url', 'cite_url']],
  law: [['jurisdiction', 'apa_jurisdiction'], ['url', 'cite_url']],
  report: [['institution', 'apa_institution'], ['pages', 'apa_report_num'], ['publisher', 'apa_publisher'], ['url', 'cite_url']],
  news: [['container', 'apa_newspaper'], ['url', 'cite_url']],
};

/** APA 7 citation generator: deterministic in the client, with an optional DOI lookup to prefill. */
function Cite() {
  const { t, locale, fail } = useApp();
  const [type, setType] = useState<SourceType>('journal');
  const [base, setBase] = useState<ApaFields>(blankFields('journal'));
  const [authors, setAuthors] = useState('');
  const [it, setIt] = useState<ApaInText>({ page: '', quote: '', citedInAuthor: '', citedInYear: '' });
  const [doi, setDoi] = useState(''), [busy, setBusy] = useState(false);

  const f: ApaFields = { ...base, type, authors: authors.split(/[;\n]/).map((s) => s.trim()).filter(Boolean) };
  const out = useMemo(() => buildApa(f, it, locale), [base, authors, it, locale, type]);
  const set = (k: keyof ApaFields, v: string) => setBase((p) => ({ ...p, [k]: v }));
  const lookup = async () => {
    if (!doi.trim()) return; setBusy(true);
    try {
      const m = await api<any>('POST', '/study/cite/lookup', { doi });
      setAuthors((m.authors ?? []).join('; '));
      setBase((p) => ({ ...p, year: m.year || p.year, title: m.title || p.title, container: m.container || p.container, publisher: m.publisher || p.publisher, doi: m.doi || '', url: m.url || p.url }));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const ready = f.authors.length > 0 || f.title.trim() !== '';

  return <div className="pad stack" style={{ gap: '.7rem' }}>
    <label className="small mute">{t('apa_type')} <select value={type} onChange={(e) => setType(e.target.value as SourceType)}>{SOURCE_TYPES.map((s) => <option key={s} value={s}>{t(SRC_LABEL[s])}</option>)}</select></label>
    <div className="row" style={{ gap: '.4rem' }}>
      <input className="grow" value={doi} maxLength={200} placeholder="DOI: 10.1000/xyz" aria-label="DOI" onChange={(e) => setDoi(e.target.value)} />
      <button className="btn slim" disabled={busy || !doi.trim()} aria-busy={busy} onClick={lookup}>{t('apa_lookup')}</button>
    </div>
    <textarea rows={2} value={authors} maxLength={1000} placeholder={t('apa_authors_ph')} aria-label={t('cite_authors')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setAuthors(e.target.value)} />
    <input value={base.title} maxLength={400} placeholder={t('cite_title')} aria-label={t('cite_title')} onChange={(e) => set('title', e.target.value)} />
    <input value={base.year} maxLength={40} placeholder={t('apa_year')} aria-label={t('apa_year')} onChange={(e) => set('year', e.target.value)} />
    {SRC_FIELDS[type].map(([k, lab]) => <input key={k} value={base[k] as string} maxLength={400} placeholder={t(lab)} aria-label={t(lab)} onChange={(e) => set(k, e.target.value)} />)}

    <details><summary className="small mute">{t('apa_intext')}</summary><div className="stack" style={{ gap: '.4rem', marginTop: '.4rem' }}>
      <input value={it.page} maxLength={20} placeholder={t('apa_page')} aria-label={t('apa_page')} onChange={(e) => setIt({ ...it, page: e.target.value })} />
      <textarea rows={2} value={it.quote} maxLength={2000} placeholder={t('apa_quote_ph')} aria-label={t('apa_quote_ph')} style={{ width: '100%', fontSize: '1rem' }} onChange={(e) => setIt({ ...it, quote: e.target.value })} />
      <div className="row" style={{ gap: '.4rem' }}>
        <input className="grow" value={it.citedInAuthor} maxLength={200} placeholder={t('apa_citedin_author')} aria-label={t('apa_citedin_author')} onChange={(e) => setIt({ ...it, citedInAuthor: e.target.value })} />
        <input style={{ width: 110 }} value={it.citedInYear} maxLength={40} placeholder={t('apa_citedin_year')} aria-label={t('apa_citedin_year')} onChange={(e) => setIt({ ...it, citedInYear: e.target.value })} />
      </div>
    </div></details>

    {ready && <div className="stack" style={{ gap: '.5rem' }}>
      <ResultBox label={t('apa_ref')} text={out.reference} hang />
      <ResultBox label={t('apa_narrative')} text={out.narrative} />
      <ResultBox label={t('apa_parenthetical')} text={out.parenthetical} />
      <ResultBox label={t('apa_paraphrase')} text={out.paraphrase} />
      {out.shortQuote && <ResultBox label={t('apa_short')} text={out.shortQuote} />}
      {out.blockQuote && <ResultBox label={t('apa_block')} text={`${out.blockQuote.text}\n${out.blockQuote.citation}`} />}
      {out.citedIn && <ResultBox label={t('apa_citedin')} text={out.citedIn} />}
    </div>}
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
    <div className="row wrap" style={{ gap: '.4rem' }}>{CATS.map((c, i) => <button key={c.key} className="btn slim" aria-pressed={i === ci} onClick={() => pickCat(i)}>{t(c.key)}</button>)}</div>
    <div className="row wrap" style={{ gap: '.5rem', alignItems: 'flex-end' }}>
      <label className="small mute" style={{ flex: '1 1 100%' }}>{t('convert_value')}<br /><input className="grow" style={{ width: '100%' }} type="number" inputMode="decimal" step="any" value={val} onChange={(e) => setVal(e.target.value)} /></label>
      <select style={{ flex: '1 1 5rem', width: 'auto' }} value={from} aria-label={t('from_unit')} onChange={(e) => setFrom(e.target.value)}>{cat.units.map((u) => <option key={u.sym} value={u.sym}>{u.sym}</option>)}</select>
      <span aria-hidden style={{ alignSelf: 'center' }}>{RTL.includes(locale) ? '←' : '→'}</span>
      <select style={{ flex: '1 1 5rem', width: 'auto' }} value={to} aria-label={t('to_unit')} onChange={(e) => setTo(e.target.value)}>{cat.units.map((u) => <option key={u.sym} value={u.sym}>{u.sym}</option>)}</select>
    </div>
    <div className="inner row"><span className="grow">{t('result')}</span><strong style={{ fontSize: '1.3rem' }}>{out === null ? '—' : `${out.toLocaleString(locale, { maximumFractionDigits: 6 })} ${to}`}</strong></div>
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
