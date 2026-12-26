// Shared constants for the @NexusIA in-thread assistant, kept here (with no heavy imports)
// so posts.ts, messaging.ts, the job handler and the assistant can all use them without a cycle.

/** The fixed id of the NexusIA system account (see migration 034). */
export const NEXUSIA_ID = '00000000-0000-0000-0000-00000000a1a1';
export const NEXUSIA_HANDLE = 'nexusia';

/** True when a (non-encrypted) comment or message invokes the assistant with @NexusIA. */
export function mentionsNexus(text: string): boolean {
  return /(?<![\w@])@nexusia\b/i.test(text ?? '');
}
