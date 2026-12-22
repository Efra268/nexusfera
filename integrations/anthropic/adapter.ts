import { postJson, sseJson } from '../sse';
import { ProviderError, type ChatProvider } from '../types';

export const anthropic: ChatProvider = {
  id: 'anthropic',
  label: 'Anthropic Claude',
  configured: () => Boolean(process.env.ANTHROPIC_API_KEY),
  async *stream(req) {
    const res = await postJson('anthropic', `${(process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '')}/v1/messages`,
      { 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
      { model: req.model, system: req.system, messages: req.messages, max_tokens: req.maxTokens, stream: true }, req.signal);
    for await (const ev of sseJson('anthropic', res)) {
      if (ev.type === 'error') throw new ProviderError('anthropic', ev.error?.type === 'overloaded_error' ? 529 : 502, ev.error?.message ?? 'stream error');
      if (ev.type === 'message_start') yield { usage: { input: ev.message?.usage?.input_tokens ?? 0 } };
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') yield { text: ev.delta.text };
      if (ev.type === 'message_delta') yield { usage: { output: ev.usage?.output_tokens ?? 0 }, truncated: ev.delta?.stop_reason === 'max_tokens' || undefined };
    }
  },
};
