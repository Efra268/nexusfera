'use client';
import { Calculator, Ruler, Table2, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui';
import { useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { ELEMENTS, type Element, type ElementCat } from '@/lib/elements';

type Tab = 'grades' | 'convert' | 'periodic';
const TABS: [Tab, Key, any][] = [['grades', 'tab_grades', Calculator], ['convert', 'tab_convert', Ruler], ['periodic', 'tab_periodic', Table2]];

/** Utilidades Rápidas de Estudio: grade calculator, unit converter and periodic table — all 100% offline. */
export function Tools() {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>('grades');
  return <>
    <div className="pad" style={{ paddingBottom: '.4rem' }}><h1>{t('tools_title')}</h1></div>
    <div className="tabs" role="tablist">{TABS.map(([k, l, I]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}><I size={15} /> {t(l)}</button>)}</div>
    {tab === 'grades' ? <Grades /> : tab === 'convert' ? <Convert /> : <Periodic />}
  </>;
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
    <div className="row" style={{ gap: '.5rem', alignItems: 'flex-end' }}>
      <label className="grow small mute">{t('convert_value')}<br /><input className="grow" style={{ width: '100%' }} type="number" inputMode="decimal" step="any" value={val} onChange={(e) => setVal(e.target.value)} /></label>
      <select value={from} aria-label={t('from_unit')} onChange={(e) => setFrom(e.target.value)}>{cat.units.map((u) => <option key={u.sym} value={u.sym}>{u.sym}</option>)}</select>
      <span>→</span>
      <select value={to} aria-label={t('to_unit')} onChange={(e) => setTo(e.target.value)}>{cat.units.map((u) => <option key={u.sym} value={u.sym}>{u.sym}</option>)}</select>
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
  return <div className="pad stack" style={{ gap: '.8rem' }}>
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(18, minmax(26px, 1fr))', gridAutoRows: '30px', gap: 2, minWidth: 560 }}>
        {ELEMENTS.map((el) => <button key={el.n} title={`${el.n} · ${locale === 'es' ? el.es : el.en}`} onClick={() => setSel(el)}
          style={{ gridColumn: el.x, gridRow: el.y, background: CAT_COLOR[el.cat], color: '#fff', border: 'none', borderRadius: 3, fontSize: '.62rem', fontWeight: 700, cursor: 'pointer', lineHeight: 1, padding: 0 }}>
          <span style={{ display: 'block', fontSize: '.5rem', fontWeight: 400 }}>{el.n}</span>{el.sym}</button>)}
      </div>
    </div>
    <div className="row wrap small" style={{ gap: '.5rem' }}>{(Object.keys(CAT_KEY) as ElementCat[]).map((c) => <span key={c} className="row" style={{ gap: '.25rem', alignItems: 'center' }}><span style={{ width: 11, height: 11, borderRadius: 2, background: CAT_COLOR[c], display: 'inline-block' }} />{t(CAT_KEY[c])}</span>)}</div>
    {sel && <Dialog title={`${sel.n} · ${sel.sym}`} onClose={() => setSel(null)}><div className="stack" style={{ gap: '.4rem', textAlign: 'center' }}>
      <div style={{ fontSize: '3rem', fontWeight: 700, color: CAT_COLOR[sel.cat] }}>{sel.sym}</div>
      <strong>{locale === 'es' ? sel.es : sel.en}</strong>
      <div className="row" style={{ justifyContent: 'center', gap: '1.4rem' }}>
        <span className="stack" style={{ gap: 0 }}><strong>{sel.n}</strong><span className="small mute">{t('atomic_number')}</span></span>
        <span className="stack" style={{ gap: 0 }}><strong>{sel.mass}</strong><span className="small mute">{t('atomic_mass')}</span></span>
      </div>
      <span className="row" style={{ justifyContent: 'center', gap: '.3rem' }}><span style={{ width: 11, height: 11, borderRadius: 2, background: CAT_COLOR[sel.cat], display: 'inline-block' }} />{t(CAT_KEY[sel.cat])}</span>
    </div></Dialog>}
  </div>;
}
