import { getSetting } from '@nexusfera/core/model-router/config';
import { rateLimit, AppError } from '@nexusfera/security/guard';

/**
 * AI usage is budgeted per account in a fixed window that resets every 6 hours.
 * There are two separate pools so studying never eats into the general assistant:
 *  - 'nexus': the general NexusIA (chat, translate, rewrite).
 *  - 'learn': the study help in Aprender (study guide, summary, quiz) — deliberately
 *    generous so students can keep studying.
 * Administrators change the numbers and the pause switch in the control center.
 */
export const WINDOW = 6 * 3600; // every 6 hours the allowance resets
export const DEFAULT_NEXUS = 40; // general NexusIA uses per window
export const DEFAULT_LEARN = 200; // study (Aprender) uses per window — plenty for studying

export type AiKind = 'nexus' | 'learn';

export async function spendAi(me: { id: string }, kind: AiKind = 'nexus') {
  const site = Number(process.env.AI_SITE_DAILY);
  // Owner's stop button: an administrator can pause Nexus instantly from the control center.
  if (await getSetting('ai.paused', false)) throw new AppError(503, 'ai_paused');
  await rateLimit(`ai-minute:${kind}:${me.id}`, 12, 60);
  const limit = kind === 'learn'
    ? await getSetting('ai.learn_limit', DEFAULT_LEARN)
    : await getSetting('ai.nexus_limit', DEFAULT_NEXUS);
  try { await rateLimit(`ai-${kind}:${me.id}`, limit, WINDOW); }
  catch { throw new AppError(429, 'ai_daily_limit'); }
  if (site) try { await rateLimit('ai-site-day', site, 86400); } catch { throw new AppError(429, 'ai_site_limit'); }
}
