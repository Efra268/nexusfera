import { postJson, sseJson } from '../sse';
import { ProviderError, type ChatProvider } from '../types';

type Options = { id: string; label: string; baseUrl: () => string | undefined; key: () => string | undefined; keyless?: boolean; tokenParam?: 'max_tokens' | 'max_completion_tokens'; quick?: (model: string) => object };

/** Chat Completions protocol: OpenAI, xAI, OpenRouter and self-hosted servers (Ollama, vLLM, LM Studio). */
export function openAICompatible(o: Options): ChatProvider {
  return {
    id: o.id,
    label: o.label,
    configured: () => Boolean(o.baseUrl() && (o.keyless || o.key())),
    async *stream(req) {
      const key = o.key();
      const res = await postJson(o.id, `${o.baseUrl()!.replace(/\/$/, '')}/chat/completions`, key ? { authorization: `Bearer ${key}` } : {}, {
        model: req.model,
        messages: [{ role: 'system', content: req.system }, ...req.messages],
        stream: true,
        stream_options: { include_usage: true },
        [o.tokenParam ?? 'max_tokens']: req.maxTokens,
        ...(req.quick ? o.quick?.(req.model) : {}),
      }, req.signal);
      for await (const ev of sseJson(o.id, res)) {
        if (ev.error) throw new ProviderError(o.id, Number(ev.error.code) || 502, String(ev.error.message ?? 'stream error'));
        const c = ev.choices?.[0];
        // Reasoning models think before writing: an empty chunk tells the router the connection is alive.
        yield c?.delta?.content ? { text: c.delta.content } : {};
        if (c?.finish_reason === 'length') yield { truncated: true };
        if (ev.usage) yield { usage: { input: ev.usage.prompt_tokens ?? 0, output: ev.usage.completion_tokens ?? 0 } };
      }
    },
  };
}
