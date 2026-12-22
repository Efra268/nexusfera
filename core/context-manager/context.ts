import { one, q } from '@nexusfera/database/client';
import type { ChatMessage } from '@nexusfera/integrations/types';
import { askAi } from '../model-router/router';

const KEEP = 12;            // recent messages sent word for word
const MAX_CHARS = 24_000;   // roughly 6k tokens of history

export type Context = { summary: string; history: ChatMessage[] };
export async function loadContext(conversationId: string): Promise<Context> {
  const c = await one('SELECT summary FROM ai_conversations WHERE id=$1', [conversationId]);
  const rows = (await q('SELECT role, content FROM ai_messages WHERE conversation_id=$1 ORDER BY created_at DESC LIMIT $2', [conversationId, KEEP])).reverse();
  let total = 0;
  const history: ChatMessage[] = [];
  for (const m of rows.reverse()) {
    total += m.content.length;
    if (total > MAX_CHARS && history.length) break;
    history.unshift({ role: m.role, content: m.content });
  }
  while (history[0]?.role === 'assistant') history.shift(); // providers require the first turn to be the user's
  return { summary: c?.summary ?? '', history };
}
/** Folds messages that no longer fit into a running summary. Best effort: on failure the next turn tries again. */
export async function compact(conversationId: string, userId: string) {
  const c = await one('SELECT summary, summarized_until FROM ai_conversations WHERE id=$1', [conversationId]);
  if (!c) return;
  const old = await q(
    `SELECT role, content, created_at FROM ai_messages WHERE conversation_id=$1 AND created_at > $2
     AND created_at < (SELECT min(created_at) FROM (SELECT created_at FROM ai_messages WHERE conversation_id=$1 ORDER BY created_at DESC LIMIT $3) r)
     ORDER BY created_at LIMIT 40`, [conversationId, c.summarized_until ?? new Date(0).toISOString(), KEEP]);
  if (old.length < 8) return;
  const { text } = await askAi({
    tier: 'fast', purpose: 'summary', userId, maxTokens: 700,
    system: 'Update the running summary of a conversation. Keep facts about the person, goals, decisions, results and open questions. At most 200 words, in the language of the conversation. Output only the summary.',
    messages: [{ role: 'user', content: `Current summary:\n${c.summary || '(none)'}\n\nNew messages:\n${old.map((m) => `${m.role}: ${m.content.slice(0, 1500)}`).join('\n')}` }],
  });
  await q('UPDATE ai_conversations SET summary=$2, summarized_until=$3 WHERE id=$1', [conversationId, text, old.at(-1)!.created_at]);
}
