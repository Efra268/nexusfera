import { anthropic } from './anthropic/adapter';
import { gemini } from './google-gemini/adapter';
import { openAICompatible } from './openai-compatible/adapter';
import type { ChatProvider } from './types';

const env = process.env;
/** A gateway may replace the vendor's address, with or without the version at the end. */
const v1 = (gateway: string | undefined, own: string) => (gateway ? `${gateway.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1` : own);
export const providers: Record<string, ChatProvider> = {
  openai: openAICompatible({ id: 'openai', label: 'OpenAI', baseUrl: () => v1(env.OPENAI_BASE_URL, 'https://api.openai.com/v1'), key: () => env.OPENAI_API_KEY, tokenParam: 'max_completion_tokens' }),
  xai: openAICompatible({ id: 'xai', label: 'xAI Grok', baseUrl: () => v1(env.XAI_BASE_URL, 'https://api.x.ai/v1'), key: () => env.XAI_API_KEY }),
  anthropic,
  gemini,
  openrouter: openAICompatible({ id: 'openrouter', label: 'OpenRouter', baseUrl: () => env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1', key: () => env.OPENROUTER_API_KEY,
    // Measured: Nemotron plans in 2 s without reasoning, and spends 1500 tokens and 22 s with low effort. Other models may require reasoning.
    quick: (m) => ({ reasoning: m.startsWith('nvidia/') ? { enabled: false } : { effort: 'low' } }) }),
  // Free LLM APIs (OpenAI-compatible). Each needs a free key from the provider, set as an environment variable.
  groq: openAICompatible({ id: 'groq', label: 'Groq (gratis)', baseUrl: () => env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1', key: () => env.GROQ_API_KEY, quick: () => ({ reasoning_effort: 'low' }) }),
  nvidia: openAICompatible({ id: 'nvidia', label: 'NVIDIA NIM (gratis)', baseUrl: () => env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1', key: () => env.NVIDIA_API_KEY }),
  // Cloudflare Workers AI: 10,000 free "neurons" a day, its own quota. Needs a token with Workers AI permission.
  cloudflare: openAICompatible({ id: 'cloudflare', label: 'Cloudflare Workers AI (gratis)', baseUrl: () => env.CLOUDFLARE_BASE_URL || (env.CLOUDFLARE_ACCOUNT_ID ? `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1` : undefined), key: () => env.CLOUDFLARE_AI_TOKEN }),
  // LLM7 answers its "turbo" models with no key; best-effort and shared, so it is off unless LLM7_ENABLED=1 (or a key is set).
  llm7: openAICompatible({ id: 'llm7', label: 'LLM7 (sin clave)', baseUrl: () => (env.LLM7_ENABLED === '1' || env.LLM7_API_KEY ? env.LLM7_BASE_URL || 'https://api.llm7.io/v1' : undefined), key: () => env.LLM7_API_KEY, keyless: true }),
  open: openAICompatible({ id: 'open', label: 'Open models (self-hosted)', baseUrl: () => env.OPEN_MODELS_BASE_URL, key: () => env.OPEN_MODELS_API_KEY, keyless: true }),
};
