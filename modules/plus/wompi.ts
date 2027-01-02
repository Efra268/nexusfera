// Nexusfera Plus paid with Wompi El Salvador (Banco Agrícola): each payment buys 30 days and nothing
// renews by itself, so there is no subscription to cancel. The money goes to the merchant's own account.
//
// OFF until these env vars are set on the host (panel.wompi.sv > the business > App ID / API Secret):
//   WOMPI_APP_ID       App ID of the business
//   WOMPI_API_SECRET   API Secret; it also signs the webhooks
// Optional:
//   WOMPI_PLUS_PRICE   US dollars for 30 days (default 3.99, the price shown in the app)
//   WOMPI_TEST=1       also accept simulated payments (business "en desarrollo"). Never leave it on in production.
// Docs: https://docs.wompi.sv
import { createHmac, timingSafeEqual } from 'node:crypto';
import { one, q } from '@nexusfera/database/client';
import { AppError, audit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';

export const PLUS_DAYS = 30;
const price = () => { const n = Number(process.env.WOMPI_PLUS_PRICE || 3.99); return Number.isFinite(n) && n >= 0.01 ? Math.round(n * 100) / 100 : 0; };
export const wompiEnabled = () => !!(process.env.WOMPI_APP_ID && process.env.WOMPI_API_SECRET && price());
export const wompiPriceText = () => `US$${price().toFixed(2)}`;

let token: { value: string; until: number; app: string } | null = null;
async function accessToken(): Promise<string> {
  const app = process.env.WOMPI_APP_ID!;
  if (token && token.app === app && token.until > Date.now()) return token.value;
  const r = await fetch('https://id.wompi.sv/connect/token', {
    method: 'POST', signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ grant_type: 'client_credentials', audience: 'wompi_api', client_id: app, client_secret: process.env.WOMPI_API_SECRET! }),
  });
  if (!r.ok) throw new Error(`wompi token ${r.status}`);
  const j = await r.json() as { access_token: string; expires_in: number };
  token = { value: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000, app };
  return token.value;
}
async function wompi<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`https://api.wompi.sv${path}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`wompi ${path.split('/')[1]} ${r.status}`);
  return await r.json() as T;
}

/** Create a single-use payment link for 30 days of Plus; returns the Wompi page to send the user to. */
export async function wompiCheckout(me: Me, appUrl: string): Promise<{ url: string }> {
  const amount = price();
  const order = (await one<{ id: string }>('INSERT INTO wompi_payments (user_id,amount,days) VALUES ($1,$2,$3) RETURNING id', [me.id, amount, PLUS_DAYS]))!;
  try {
    const link = await wompi<{ urlEnlace?: string }>('/EnlacePago', {
      identificadorEnlaceComercio: order.id,
      monto: amount,
      nombreProducto: `Nexusfera Plus (${PLUS_DAYS} días)`,
      configuracion: {
        urlRedirect: `${appUrl}/premium`, urlRetorno: `${appUrl}/premium`, urlWebhook: `${appUrl}/api/billing/wompi`,
        esMontoEditable: false, esCantidadEditable: false, cantidadPorDefecto: 1, notificarTransaccionCliente: true,
      },
      limitesDeUso: { cantidadMaximaPagosExitosos: 1 },
    });
    if (!link.urlEnlace?.startsWith('https://')) throw new Error('wompi link without url');
    return { url: link.urlEnlace };
  } catch (e) {
    await q('DELETE FROM wompi_payments WHERE id=$1', [order.id]);
    await audit('billing.wompi_error', { userId: me.id, severity: 'warning', detail: { error: String(e).slice(0, 200) } });
    throw new AppError(502, 'billing_error');
  }
}

const signed = (raw: string, hash: string) => {
  const a = createHmac('sha256', process.env.WOMPI_API_SECRET!).update(raw, 'utf8').digest(), b = Buffer.from(hash.trim(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
};
type Notice = { IdTransaccion?: string; Monto?: number; ResultadoTransaccion?: string; EsProductiva?: boolean; EnlacePago?: { IdentificadorEnlaceComercio?: string } };
type Transaction = { idTransaccion?: string; monto?: number; esAprobada?: boolean; esReal?: boolean };

/**
 * Wompi notifies each successful payment here. `hash` is the HMAC of the RAW body. Some proxies drop headers
 * with an underscore (wompi_hash), so without it we ask Wompi about the transaction instead of trusting the body.
 */
export async function wompiWebhook(raw: string, hash: string | null): Promise<{ ok: true }> {
  if (!wompiEnabled()) throw new AppError(503, 'billing_off');
  if (hash && !signed(raw, hash)) throw new AppError(400, 'bad_signature');
  let n: Notice;
  try { n = JSON.parse(raw) ?? {}; } catch { throw new AppError(400, 'bad_signature'); }
  const order = n.EnlacePago?.IdentificadorEnlaceComercio ?? '', txId = n.IdTransaccion ?? '';
  // Sales of the same Wompi business that are not Nexusfera Plus also arrive here: acknowledge and ignore them.
  if (!/^[0-9a-f-]{36}$/i.test(order) || !/^[0-9a-f-]{36}$/i.test(txId)) return { ok: true };
  const pending = await one<{ amount: string }>('SELECT amount FROM wompi_payments WHERE id::text=lower($1) AND paid_at IS NULL', [order]);
  if (!pending) return { ok: true }; // not ours, or a repeated notification

  let amount = n.Monto, approved = n.ResultadoTransaccion === 'ExitosaAprobada', real = n.EsProductiva === true;
  if (!hash) {
    try {
      const t = await wompi<Transaction>(`/TransaccionCompra/${txId}`);
      amount = t.monto; approved = t.esAprobada === true && t.idTransaccion?.toLowerCase() === txId.toLowerCase(); real = t.esReal === true;
    } catch { throw new AppError(500, 'webhook_failed'); } // Wompi retries
  }
  if (!approved || (!real && process.env.WOMPI_TEST !== '1') || !(Number(amount) >= Number(pending.amount))) {
    await audit('billing.wompi_rejected', { severity: 'warning', detail: { order, transaction: txId, amount, approved, real } });
    return { ok: true };
  }
  // One statement: the payment is marked and the days are added together, and only the first time.
  const done = await one<{ user_id: string | null }>(`WITH paid AS (
      UPDATE wompi_payments SET transaction_id=lower($2), paid_at=now()
      WHERE id::text=lower($1) AND paid_at IS NULL AND NOT EXISTS (SELECT 1 FROM wompi_payments WHERE transaction_id=lower($2))
      RETURNING user_id, days),
    plus AS (UPDATE users u SET plus_until = GREATEST(COALESCE(u.plus_until, now()), now()) + make_interval(days => paid.days) FROM paid WHERE u.id=paid.user_id)
    SELECT user_id FROM paid`, [order, txId]);
  if (done) await audit('billing.wompi_paid', { userId: done.user_id, severity: done.user_id ? 'info' : 'warning', detail: { order, transaction: txId, amount, real } });
  return { ok: true };
}
