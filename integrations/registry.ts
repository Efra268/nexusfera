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
  open: openAICompatible({ id: 'open', label: 'Open models (self-hosted)', baseUrl: () => env.OPEN_MODELS_BASE_URL, key: () => env.OPEN_MODELS_API_KEY, keyless: true }),
};
