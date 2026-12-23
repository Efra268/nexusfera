import { one, q } from '@nexusfera/database/client';
import { providers } from '@nexusfera/integrations/registry';

/** fast = short utility work (routing, translation). deep = reasoning and teaching. */
export type Tier = 'fast' | 'deep';
export type Route = { provider: string; model: string };
export type RoutingTable = Record<Tier, Route[]>;

// Order = preference; providers without a key are skipped. Administrators can replace this table in the control center.
export const DEFAULT_ROUTES: RoutingTable = {
  fast: [
    { provider: 'openai', model: 'gpt-6-luna' },
    { provider: 'xai', model: 'grok-4.7' },
    { provider: 'anthropic', model: 'claude-haiku-5-5' },
    { provider: 'gemini', model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash' },
    { provider: 'open', model: process.env.OPEN_MODELS_MODEL ?? 'llama3.1' },
    { provider: 'openrouter', model: 'nvidia/nemotron-3.5-lightning:free' },
    { provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
    { provider: 'openrouter', model: 'z-ai/glm-5.3:free' },
    { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
    { provider: 'groq', model: 'openai/gpt-oss-20b' },
    { provider: 'llm7', model: 'gpt-oss:20b' },
  ],
  deep: [
    { provider: 'openai', model: 'gpt-6.1-sol' },
    { provider: 'xai', model: 'grok-4.7' },
    { provider: 'anthropic', model: 'claude-sonnet-5-6' },
    { provider: 'gemini', model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash' },
    { provider: 'open', model: process.env.OPEN_MODELS_MODEL ?? 'llama3.1' },
    { provider: 'openrouter', model: 'z-ai/glm-5.3:free' },
    { provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
    { provider: 'openrouter', model: 'nvidia/nemotron-3.5-lightning:free' },
    { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
    { provider: 'groq', model: 'openai/gpt-oss-120b' },
    { provider: 'nvidia', model: 'nvidia/nemotron-3-ultra-550b-a55b' },
    { provider: 'llm7', model: 'gpt-oss:20b' },
  ],
};
/** USD per million tokens [input, output]. Models not listed are recorded with unknown cost, never as zero. */
export const PRICES: Record<string, [number, number]> = {
  'gpt-6-luna': [0.1, 0.5], 'gpt-6.1-sol': [2, 10], 'grok-4.7': [2, 6],
  'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-6': [2, 10],
  'gemini-3.5-flash-lite': [0.3, 2.5], 'gemini-3.8-flash': [0.75, 3.75],
};
/** Free-tier models from Groq, NVIDIA NIM and LLM7: no per-token cost. */
const FREE = new Set(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'nvidia/nemotron-3-ultra-550b-a55b', 'gpt-oss:20b']);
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
const ECONOMY: Route[] = [{ provider: 'openai', model: 'gpt-6-luna' }, { provider: 'anthropic', model: 'claude-haiku-5-5' }, { provider: 'gemini', model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash' }, { provider: 'groq', model: 'openai/gpt-oss-20b' }, { provider: 'llm7', model: 'gpt-oss:20b' }];
export const defaultRoutes = (): RoutingTable => (process.env.AI_ECONOMY === '1' ? { fast: ECONOMY, deep: ECONOMY } : DEFAULT_ROUTES);
export const routesFor = async (tier: Tier) =>
  (await getSetting<RoutingTable>('ai.routes', defaultRoutes()))[tier].filter((r) => providers[r.provider]?.configured());
export const aiAvailable = async () => !(await getSetting('ai.paused', false)) && (await routesFor('fast')).length > 0;
