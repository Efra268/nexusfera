import { one, q } from '@nexusfera/database/client';
import { providers } from '@nexusfera/integrations/registry';

/** fast = short utility work (routing, translation). deep = reasoning and teaching. */
export type Tier = 'fast' | 'deep';
export type Route = { provider: string; model: string };
export type RoutingTable = Record<Tier, Route[]>;

// Order = preference; providers without a key are skipped. The lightest Gemini model leads each tier
// (largest free quota, its own quota bucket), with every other provider kept as a fallback so a 429 or
// 503 on one model hands off to the next. Administrators can replace this table in the control center.
const GEMINI_LITE = { provider: 'gemini', model: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite' };
const GEMINI_FLASH = { provider: 'gemini', model: process.env.GEMINI_DEEP_MODEL ?? 'gemini-3.8-flash' };
// Free OpenRouter models checked on 2026-12-28; free models come and go, and all of them share one
// daily allowance (50 requests, 1000 once the account has bought credits).
const OPENROUTER_FREE = ['nvidia/nemotron-3.5-lightning:free', 'prime-intellect/intellect-4:free', 'recursive/flint-v1.1:free'].map((model) => ({ provider: 'openrouter', model }));
export const DEFAULT_ROUTES: RoutingTable = {
  fast: [
    GEMINI_LITE,
    GEMINI_FLASH,
    ...OPENROUTER_FREE,
    { provider: 'groq', model: 'openai/gpt-oss-20b' },
    { provider: 'cloudflare', model: '@cf/zai-org/glm-4.7-flash' },
    { provider: 'llm7', model: 'gpt-oss:20b' },
    { provider: 'openai', model: 'gpt-6-luna' },
    { provider: 'xai', model: 'grok-4.7' },
    { provider: 'anthropic', model: 'claude-haiku-5-5' },
  ],
  deep: [
    GEMINI_LITE, // first on purpose: on the free tier the flash model is often overloaded or out of quota
    GEMINI_FLASH,
    ...OPENROUTER_FREE,
    { provider: 'groq', model: 'openai/gpt-oss-120b' },
    { provider: 'cloudflare', model: '@cf/nvidia/nemotron-3-120b-a12b' },
    { provider: 'nvidia', model: 'nvidia/nemotron-3-ultra-550b-a55b' },
    { provider: 'llm7', model: 'gpt-oss:20b' },
    { provider: 'openai', model: 'gpt-6.1-sol' },
    { provider: 'xai', model: 'grok-4.7' },
    { provider: 'anthropic', model: 'claude-sonnet-5-6' },
  ],
};
/** USD per million tokens [input, output]. Models not listed are recorded with unknown cost, never as zero. */
export const PRICES: Record<string, [number, number]> = {
  'gpt-6-luna': [0.1, 0.5], 'gpt-6.1-sol': [2, 10], 'grok-4.7': [2, 6],
  'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-6': [2, 10],
  'gemini-3.5-flash-lite': [0.3, 2.5], 'gemini-3.8-flash': [0.75, 3.75],
};
/** Free-tier models from Groq, NVIDIA NIM, Cloudflare and LLM7: no per-token cost. */
const FREE = new Set(['@cf/zai-org/glm-4.7-flash', '@cf/nvidia/nemotron-3-120b-a12b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'nvidia/nemotron-3-ultra-550b-a55b', 'gpt-oss:20b']);
export function costOf(model: string, input: number, output: number): number | null {
  if (model.endsWith(':free') || FREE.has(model)) return 0;
  const p = PRICES[model];
  return p ? (input * p[0] + output * p[1]) / 1e6 : null;
}
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  return ((await one('SELECT value FROM settings WHERE key=$1', [key]))?.value as T) ?? fallback;
}
export async function setSetting(key: string, value: unknown) {
  await q(`INSERT INTO settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()`, [key, JSON.stringify(value)]);
}
/** AI_ECONOMY=1: only low-cost models, for hosts with a small monthly allowance. */
const ECONOMY: Route[] = [GEMINI_LITE, GEMINI_FLASH];
export const defaultRoutes = (): RoutingTable => (process.env.AI_ECONOMY === '1' ? { fast: ECONOMY, deep: ECONOMY } : DEFAULT_ROUTES);
export const routesFor = async (tier: Tier) => {
  // Try the admin's saved routes first, then always fall back to the built-in Gemini models,
  // so a route whose quota is spent (429) or that is overloaded (503) still hands off to a
  // working one. Duplicates are dropped; routes whose provider has no key are skipped.
  const saved = (await getSetting<RoutingTable>('ai.routes', defaultRoutes()))[tier];
  const seen = new Set<string>();
  return [...saved, ...DEFAULT_ROUTES[tier]].filter((r) => {
    const key = `${r.provider}/${r.model}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return providers[r.provider]?.configured();
  });
};
export const aiAvailable = async () => !(await getSetting('ai.paused', false)) && (await routesFor('fast')).length > 0;
