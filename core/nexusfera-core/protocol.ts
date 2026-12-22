import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AGENT_IDS, type AgentId } from '@nexusfera/agents/registry';
import { q } from '@nexusfera/database/client';

/** The only way agents talk to each other: typed, stored envelopes that can be replayed and audited. */
export const Envelope = z.object({
  id: z.uuid(), runId: z.uuid(), replyTo: z.uuid().nullable(),
  sender: z.string(), recipient: z.string(),
  kind: z.enum(['task', 'result', 'error']),
  payload: z.record(z.string(), z.unknown()),
});
export type Envelope = z.infer<typeof Envelope>;
export async function send(e: Omit<Envelope, 'id' | 'replyTo'> & { replyTo?: string }): Promise<Envelope> {
  const env = Envelope.parse({ id: randomUUID(), replyTo: null, ...e });
  await q('INSERT INTO agent_messages(id,run_id,reply_to,sender,recipient,kind,payload) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [env.id, env.runId, env.replyTo, env.sender, env.recipient, env.kind, JSON.stringify(env.payload)]);
  return env;
}
export const Plan = z.object({
  steps: z.array(z.object({ agent: z.enum(AGENT_IDS as [AgentId, ...AgentId[]]), task: z.string().min(1).max(2000) })).min(1).max(3),
});
export type Plan = z.infer<typeof Plan>;
export type CoreEvent =
  | { type: 'plan'; runId: string; agents: AgentId[] }
  | { type: 'agent'; agent: AgentId; status: 'working' | 'done' | 'failed' }
  | { type: 'delta'; text: string }
  | { type: 'done'; model: string; partial: boolean; truncated: boolean; messageId?: string }
  | { type: 'error'; code: string };
