// Stripe webhook. This explicit route takes precedence over the catch-all /api/[...path],
// so it does NOT pass through handleApi's Origin/CSRF check — Stripe authenticates each
// delivery with its signature instead. We must read the RAW body for that verification.
import { handleWebhook } from '@nexusfera/modules/plus/billing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const sig = req.headers.get('stripe-signature');
  const raw = await req.text();
  try {
    await handleWebhook(raw, sig);
    return Response.json({ received: true });
  } catch (e) {
    const err = e as { status?: number; code?: string };
    const status = Number.isInteger(err?.status) ? (err.status as number) : 400;
    return Response.json({ error: err?.code || 'error' }, { status });
  }
}
