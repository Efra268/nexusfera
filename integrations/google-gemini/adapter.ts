import { postJson, sseJson } from '../sse';
import type { ChatProvider } from '../types';

export const gemini: ChatProvider = {
  id: 'gemini',
  label: 'Google Gemini',
  configured: () => Boolean(process.env.GEMINI_API_KEY),
  async *stream(req) {
    const url = `${(process.env.GOOGLE_GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '')}/v1beta/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`;
    const res = await postJson('gemini', url, { 'x-goog-api-key': process.env.GEMINI_API_KEY! }, {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      // thinkingConfig is sent ONLY when GEMINI_THINKING_BUDGET is set: several models
      // (e.g. the flash-lite variants) reject the field with 400 INVALID_ARGUMENT.
      // Unset (the default) means omit it and let the model use its own behaviour.
      generationConfig: {
        maxOutputTokens: req.maxTokens,
        ...(process.env.GEMINI_THINKING_BUDGET ? { thinkingConfig: { thinkingBudget: Number(process.env.GEMINI_THINKING_BUDGET) } } : {}),
      },
    }, req.signal);
    for await (const ev of sseJson('gemini', res)) {
      const c = ev.candidates?.[0];
      const text = (c?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
      if (text) yield { text };
      if (c?.finishReason === 'MAX_TOKENS') yield { truncated: true };
      const u = ev.usageMetadata;
      if (u) yield { usage: { input: u.promptTokenCount ?? 0, output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) } };
    }
  },
};
