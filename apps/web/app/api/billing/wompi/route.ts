// Wompi webhook. Like the Stripe one next to it, it skips handleApi's Origin/CSRF check because Wompi
// authenticates each delivery with its signature, which covers the RAW body.
import { wompiWebhook } from '@nexusfera/modules/plus/wompi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    return Response.json(await wompiWebhook(await req.text(), req.headers.get('wompi_hash')));
  } catch (e) {
    const err = e as { status?: number; code?: string };
    return Response.json({ error: err?.code || 'error' }, { status: Number.isInteger(err?.status) ? err.status : 500 });
  }
}
