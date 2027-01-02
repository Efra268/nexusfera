// Paid Nexusfera Plus with Stripe (web subscriptions). The entitlement itself lives in
// plus.ts / users.plus_until; here we let a user buy it and keep plus_until in sync with
// their Stripe subscription through the webhook.
//
// Wompi (wompi.ts) takes over new purchases when it is configured.
// Secrets never live in the repo. Billing is OFF until these env vars are set on the host:
//   STRIPE_SECRET_KEY       sk_live_... (or sk_test_...)
//   STRIPE_PRICE_PREMIUM    price_...   the recurring Price for the Plus plan
//   STRIPE_WEBHOOK_SECRET   whsec_...   signing secret of the /api/billing/webhook endpoint
// Optional:
//   STRIPE_PLUS_PRICE_TEXT  e.g. "$2.99/mes" shown on the upgrade page
//   APP_URL                 public origin for redirects (defaults to the Render URL)
import Stripe from 'stripe';
import { one, q } from '@nexusfera/database/client';
import { AppError, audit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { wompiCheckout, wompiEnabled, wompiPriceText } from './wompi';

export const billingEnabled = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_PREMIUM);
const appUrl = () => (process.env.APP_URL || 'https://nexusfera.onrender.com').replace(/\/$/, '');

let _stripe: Stripe | null = null;
function stripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new AppError(503, 'billing_off');
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return _stripe;
}

/** What the upgrade page needs: current entitlement and whether buying is available. */
export function status(me: Me) {
  const wompi = wompiEnabled();
  // `manual`: each payment buys a fixed number of days, with no automatic renewal.
  return { plus: me.plus, plus_until: me.plus_until, canBuy: wompi || billingEnabled(), manual: wompi, priceText: wompi ? wompiPriceText() : process.env.STRIPE_PLUS_PRICE_TEXT || '' };
}

/** Find (or lazily create) the Stripe customer for this user and remember its id. */
async function customerId(me: Me): Promise<string> {
  const row = await one<{ stripe_customer_id: string | null }>('SELECT stripe_customer_id FROM users WHERE id=$1', [me.id]);
  if (row?.stripe_customer_id) return row.stripe_customer_id;
  const c = await stripe().customers.create({ email: me.email, name: me.name, metadata: { userId: me.id } });
  await q('UPDATE users SET stripe_customer_id=$2 WHERE id=$1', [me.id, c.id]);
  return c.id;
}

/** Start a Checkout Session for the Plus subscription; returns the URL to send the user to. */
export async function checkout(me: Me): Promise<{ url: string }> {
  const wompi = wompiEnabled();
  if (!wompi && !billingEnabled()) throw new AppError(503, 'billing_off');
  if (me.age < 18) throw new AppError(403, 'adults_only'); // minors cannot enter a paid contract on their own
  if (wompi) return wompiCheckout(me, appUrl());
  // Already subscribed: manage it instead of starting a second charge.
  if ((await one('SELECT 1 FROM users WHERE id=$1 AND stripe_subscription_id IS NOT NULL', [me.id]))) return portal(me);
  const customer = await customerId(me);
  const s = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer,
    client_reference_id: me.id,
    line_items: [{ price: process.env.STRIPE_PRICE_PREMIUM!, quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${appUrl()}/premium?ok=1`,
    cancel_url: `${appUrl()}/premium`,
  });
  if (!s.url) throw new AppError(502, 'billing_error');
  return { url: s.url };
}

/** Open the Stripe billing portal so the user can update or cancel their subscription. */
export async function portal(me: Me): Promise<{ url: string }> {
  if (wompiEnabled()) return { url: `${appUrl()}/premium` }; // nothing to cancel: the page offers another 30 days
  if (!billingEnabled()) throw new AppError(503, 'billing_off');
  const row = await one<{ stripe_customer_id: string | null }>('SELECT stripe_customer_id FROM users WHERE id=$1', [me.id]);
  if (!row?.stripe_customer_id) throw new AppError(400, 'no_subscription');
  const s = await stripe().billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: `${appUrl()}/premium` });
  return { url: s.url };
}

/** Before an account is deleted: removing the Stripe customer cancels its subscriptions, so nobody keeps paying. */
export async function forget(userId: string) {
  const row = await one<{ stripe_customer_id: string | null }>('SELECT stripe_customer_id FROM users WHERE id=$1', [userId]);
  if (!row?.stripe_customer_id || !process.env.STRIPE_SECRET_KEY) return;
  try { await stripe().customers.del(row.stripe_customer_id); }
  catch (e: any) {
    if (e?.code === 'resource_missing') return;
    await audit('billing.cancel_failed', { userId, severity: 'warning', detail: { error: String(e?.message).slice(0, 200) } });
    throw new AppError(502, 'billing_error'); // keep the account rather than leave a subscription charging
  }
}

/** Map a Stripe subscription onto the user's plus_until. */
async function applySubscription(sub: Stripe.Subscription) {
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const status = sub.status;
  const periodEnd = (sub as unknown as { current_period_end?: number }).current_period_end
    ?? sub.items?.data?.[0]?.current_period_end;
  const active = status === 'active' || status === 'trialing';
  if (active && periodEnd) {
    await q('UPDATE users SET plus_until = GREATEST(plus_until, to_timestamp($2)), stripe_subscription_id=$3 WHERE stripe_customer_id=$1', [customer, periodEnd, sub.id]);
  } else if (status === 'canceled' || status === 'unpaid' || status === 'incomplete_expired') {
    // Access ends now; plus_until in the past simply means "not Plus".
    await q('UPDATE users SET plus_until = now(), stripe_subscription_id=NULL WHERE stripe_customer_id=$1 AND stripe_subscription_id=$2', [customer, sub.id]);
  }
  // past_due / incomplete: leave the current plus_until as-is (grace until Stripe resolves it).
}

/**
 * Handle a Stripe webhook. Verifies the signature against STRIPE_WEBHOOK_SECRET, so it needs the
 * RAW request body (not parsed JSON). Served by apps/web/app/api/billing/webhook/route.ts, which
 * bypasses the API's Origin/CSRF check because Stripe authenticates with the signature instead.
 */
export async function handleWebhook(rawBody: string, signature: string | null): Promise<{ ok: true }> {
  // While a signing secret is being rotated, events signed with the previous one are still accepted.
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_WEBHOOK_SECRET_PREVIOUS].filter(Boolean) as string[];
  if (!secrets.length || !signature) throw new AppError(503, 'billing_off');
  let event: Stripe.Event | undefined;
  for (const secret of secrets) {
    try { event = await stripe().webhooks.constructEventAsync(rawBody, signature, secret); break; } catch { /* try the next one */ }
  }
  if (!event) throw new AppError(400, 'bad_signature');
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.subscription) {
          const sub = await stripe().subscriptions.retrieve(typeof s.subscription === 'string' ? s.subscription : s.subscription.id);
          await applySubscription(sub);
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        // Events can arrive out of order: apply what Stripe says now, not what the event said then.
        await applySubscription(await stripe().subscriptions.retrieve((event.data.object as Stripe.Subscription).id));
        break;
      case 'invoice.paid': {
        const inv = event.data.object as unknown as { subscription?: string | { id: string } };
        if (inv.subscription) {
          const sub = await stripe().subscriptions.retrieve(typeof inv.subscription === 'string' ? inv.subscription : inv.subscription.id);
          await applySubscription(sub);
        }
        break;
      }
    }
  } catch (e) {
    await audit('billing.webhook_error', { severity: 'warning', detail: { type: event.type, error: String(e) } }).catch(() => {});
    throw new AppError(500, 'webhook_failed');
  }
  return { ok: true };
}
