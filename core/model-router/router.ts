import { q } from '@nexusfera/database/client';
import { providers } from '@nexusfera/integrations/registry';
import { ProviderError, type ChatMessage } from '@nexusfera/integrations/types';
import { costOf, routesFor, type Tier } from './config';

export type AiCall = {
  tier: Tier; system: string; messages: ChatMessage[]; maxTokens?: number;
  purpose: string; userId?: string | null; runId?: string | null; signal?: AbortSignal;
};
export class AiUnavailable extends Error { constructor(public reason: 'not_configured' | 'all_failed') { super(reason); } }
// handoffMs: how long a model may stay silent while another one is still waiting its turn.
// slowCooldownMs: a timeout, spent quota (429) or overload (503) rarely clears in a minute.
export const tuning = { firstTokenMs: 30_000, handoffMs: 12_000, idleMs: 30_000, backoffMs: 600, cooldownMs: 60_000, slowCooldownMs: 15 * 60_000 };
const cooling = new Map<string, number>();
export const resetCooldowns = () => cooling.clear();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Streams text from the first route that answers. A failure before any text has been
 * shown moves on to the next route; after that it surfaces, because a second model
 * cannot continue another model's sentence.
 */
export async function* streamAi(call: AiCall): AsyncGenerator<string, { model: string; truncated: boolean }> {
  const all = await routesFor(call.tier);
  if (!all.length) throw new AiUnavailable('not_configured');
  const now = Date.now();
  const id = (r: { provider: string; model: string }) => `${r.provider}/${r.model}`;
  const ready = all.filter((r) => (cooling.get(id(r)) ?? 0) < now);
  // Models that recently failed go to the back of the line: still a last resort, never the first wait.
  const order = [...ready, ...all.filter((r) => !ready.includes(r))];
  for (const [n, route] of order.entries()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const abort = new AbortController();
      const stop = () => abort.abort(new Error('cancelled'));
      if (call.signal?.aborted) throw new Error('cancelled');
      call.signal?.addEventListener('abort', stop, { once: true });
      let timer = setTimeout(() => abort.abort(new Error('timeout')), n < order.length - 1 ? Math.min(tuning.handoffMs, tuning.firstTokenMs) : tuning.firstTokenMs);
      const t0 = Date.now();
      const usage = { input: 0, output: 0 };
      let started = false, truncated = false, finished = false, error: any = null;
      try {
        for await (const c of providers[route.provider].stream({ model: route.model, system: call.system, messages: call.messages, maxTokens: call.maxTokens ?? 8000, quick: call.tier === 'fast', signal: abort.signal })) {
          clearTimeout(timer);
          timer = setTimeout(() => abort.abort(new Error('timeout')), tuning.idleMs);
          if (c.usage) Object.assign(usage, c.usage);
          if (c.truncated) truncated = true;
          if (c.text) { started = true; yield c.text; }
        }
        if (!started) throw truncated ? new ProviderError(route.provider, 422, 'used every token before writing') : new ProviderError(route.provider, 502, 'empty answer');
        finished = true;
        return { model: id(route), truncated };
      } catch (e) {
        error = abort.signal.aborted ? abort.signal.reason : e;
      } finally {
        clearTimeout(timer);
        call.signal?.removeEventListener('abort', stop);
        if (!finished) abort.abort(new Error('cancelled')); // also closes the upstream request if the reader left early
        await q(`INSERT INTO ai_usage(user_id,run_id,purpose,provider,model,input_tokens,output_tokens,cost_usd,latency_ms,ok,error) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [call.userId ?? null, call.runId ?? null, call.purpose, route.provider, route.model, usage.input, usage.output,
            costOf(route.model, usage.input, usage.output), Date.now() - t0, finished, finished ? null : String(error?.message ?? 'cancelled').slice(0, 300)])
          .catch((e) => console.error('[ai_usage]', e.message));
      }
      if (call.signal?.aborted) throw new Error('cancelled');
      if (started) throw error;
      const retry = error instanceof ProviderError && error.retryable && error.status !== 429;
      if (retry && attempt === 0) { await sleep(tuning.backoffMs); continue; }
      const slow = error?.message === 'timeout' || (error instanceof ProviderError && (error.status === 429 || error.status === 503));
      cooling.set(id(route), Date.now() + (slow ? tuning.slowCooldownMs : tuning.cooldownMs));
      break;
    }
  }
  throw new AiUnavailable('all_failed');
}
export async function askAi(call: AiCall): Promise<{ text: string; model: string; truncated: boolean }> {
  const it = streamAi(call);
  let text = '';
  for (;;) {
    // An answer cut half-way is of no use here: for the caller the AI was simply not available.
    const s = await it.next().catch((e) => { throw e instanceof AiUnavailable || call.signal?.aborted ? e : new AiUnavailable('all_failed'); });
    if (s.done) return { text: text.trim(), ...s.value };
    text += s.value;
  }
}
/** Models wrap JSON in prose or fences; take the outermost object. */
export function extractJson(text: string): unknown {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no json');
  return JSON.parse(text.slice(a, b + 1));
}
