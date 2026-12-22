export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ChatRequest = { model: string; system: string; messages: ChatMessage[]; maxTokens: number; signal: AbortSignal };
export type Usage = { input: number; output: number };
export type ChatChunk = { text?: string; usage?: Partial<Usage>; truncated?: boolean };

/** Every AI vendor sits behind this interface; nothing else in the app knows vendor details. */
export interface ChatProvider {
  id: string;
  label: string;
  configured(): boolean;
  stream(req: ChatRequest): AsyncIterable<ChatChunk>;
}
export class ProviderError extends Error {
  constructor(public provider: string, public status: number, message: string) {
    super(`${provider} ${status}: ${message}`);
  }
  /** Worth another try on the same model. */
  get retryable() { return this.status === 408 || this.status === 429 || this.status >= 500; }
}
