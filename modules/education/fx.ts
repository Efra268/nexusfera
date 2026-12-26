import { cached } from '@nexusfera/core/cache/cache';
import { AppError } from '@nexusfera/security/guard';

/**
 * Utilidades de estudio — currency exchange (Divisas).
 * Deterministic conversion from free, keyless public rate sources, cached so we never hammer them:
 *  - open.er-api.com: daily reference rates for ~160 world currencies (base USD). All currencies.
 *  - api.frankfurter.app: ECB daily time series, for the ~30-currency fluctuation chart.
 * Both are FIXED, trusted hosts and currency codes are validated to ^[A-Z]{3}$, so no user input ever
 * reaches the URL (no SSRF). Read by modules/api/routes.ts (/study/fx*) and apps/web/views/tools.tsx.
 */

const CODE = /^[A-Z]{3}$/;
const ok = (c: string) => CODE.test(c);

export type Rates = { base: string; date: string; rates: Record<string, number> };

/** Latest daily rates for every supported currency, keyed by code, relative to USD. Cached 6h. */
export function fxRates(): Promise<Rates> {
  return cached<Rates>('fx.rates.v1', 6 * 3600, async () => {
    let r: Response;
    try { r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) }); }
    catch { throw new AppError(502, 'fx_unreachable'); }
    if (!r.ok) throw new AppError(502, 'fx_unreachable');
    const j = await r.json().catch(() => null) as any;
    if (!j || j.result !== 'success' || !j.rates || typeof j.rates !== 'object') throw new AppError(502, 'fx_unreachable');
    const rates: Record<string, number> = {};
    for (const [k, v] of Object.entries(j.rates)) if (ok(k) && typeof v === 'number' && isFinite(v) && v > 0) rates[k] = v;
    const date = (typeof j.time_last_update_utc === 'string' ? new Date(j.time_last_update_utc) : new Date()).toISOString();
    return { base: 'USD', date, rates };
  });
}

/** The list of currency codes we can convert, sorted — for the UI dropdowns. */
export async function fxList() {
  const { rates, date } = await fxRates();
  return { date, codes: Object.keys(rates).sort() };
}

/** Convert an amount from one currency to another using the cached daily rates (cross-rate via USD). */
export async function fxConvert(i: { from: string; to: string; amount?: number }) {
  const from = String(i.from).toUpperCase(), to = String(i.to).toUpperCase();
  if (!ok(from) || !ok(to)) throw new AppError(422, 'bad_currency');
  const { rates, date, base } = await fxRates();
  const rf = rates[from], rt = rates[to];
  if (!rf || !rt) throw new AppError(404, 'not_found');
  const rate = rt / rf; // 1 `from` = `rate` `to`
  const amount = Number.isFinite(i.amount) ? (i.amount as number) : 1;
  return { from, to, base, date, rate, amount, value: amount * rate, inverse: rf / rt };
}

/** ~30-day daily series of `to` per 1 `from` for the fluctuation chart. Frankfurter (ECB) only covers
 *  ~30 currencies, so unsupported pairs come back supported:false with no points. Cached 6h per pair. */
export async function fxHistory(i: { from: string; to: string }) {
  const from = String(i.from).toUpperCase(), to = String(i.to).toUpperCase();
  if (!ok(from) || !ok(to)) throw new AppError(422, 'bad_currency');
  if (from === to) return { from, to, supported: true, points: [] as { d: string; v: number }[] };
  return cached(`fx.hist.v1.${from}.${to}`, 6 * 3600, async () => {
    const end = new Date(), start = new Date(Date.now() - 32 * 24 * 3600_000);
    const day = (d: Date) => d.toISOString().slice(0, 10);
    let r: Response;
    try { r = await fetch(`https://api.frankfurter.app/${day(start)}..${day(end)}?from=${from}&to=${to}`, { signal: AbortSignal.timeout(8000) }); }
    catch { throw new AppError(502, 'fx_unreachable'); }
    if (r.status === 404 || r.status === 422) return { from, to, supported: false, points: [] as { d: string; v: number }[] };
    if (!r.ok) throw new AppError(502, 'fx_unreachable');
    const j = await r.json().catch(() => null) as any;
    const rows: Record<string, any> = j?.rates ?? {};
    const points = Object.keys(rows).sort().map((d) => ({ d, v: Number(rows[d]?.[to]) })).filter((p) => isFinite(p.v) && p.v > 0);
    return { from, to, supported: points.length > 0, points };
  });
}
