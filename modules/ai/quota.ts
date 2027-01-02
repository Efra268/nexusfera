import { getSetting } from '@nexusfera/core/model-router/config';
import { rateLimit, AppError } from '@nexusfera/security/guard';
import { q } from '@nexusfera/database/client';
import { track } from '@nexusfera/core/observe/log';
import { PLUS_AI_FACTOR, isPlus } from '../plus/plus';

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

// Token backstops per window, enforced alongside the per-request counts so one heavy user
// (huge prompts/files) cannot run up the bill. Generous: normal use never reaches them.
export const DEFAULT_NEXUS_TOKENS = 200_000;
export const DEFAULT_LEARN_TOKENS = 1_000_000;
// AI purposes that belong to the Learn pool; everything else counts against NexusIA.
const LEARN_PURPOSES = ['quiz', 'summary', 'guide', 'academic-outline', 'academic-section', 'academic-exam', 'academic-grade', 'academic-lab', 'academic-hint', 'academic-check', 'academic-solve', 'academic-talk', 'academic-jury', 'academic-verdict', 'academic-unify', 'ocr'];

export type AiKind = 'nexus' | 'learn';

export async function spendAi(me: { id: string }, kind: AiKind = 'nexus') {
  const site = Number(process.env.AI_SITE_DAILY);
  // Owner's stop button: an administrator can pause Nexus instantly from the control center.
  if (await getSetting('ai.paused', false)) throw new AppError(503, 'ai_paused');
  await rateLimit(`ai-minute:${kind}:${me.id}`, 12, 60);
  const factor = (await isPlus(me.id)) ? PLUS_AI_FACTOR : 1; // Nexusfera Plus perk: a larger AI allowance
  const limit = (kind === 'learn'
    ? await getSetting('ai.learn_limit', DEFAULT_LEARN)
    : await getSetting('ai.nexus_limit', DEFAULT_NEXUS)) * factor;
  try { await rateLimit(`ai-${kind}:${me.id}`, limit, WINDOW); }
  catch { throw new AppError(429, 'ai_daily_limit'); }
  // Token backstop: cap total tokens consumed in this pool over the window.
  const tokenCap = (kind === 'learn'
    ? await getSetting('ai.learn_tokens', DEFAULT_LEARN_TOKENS)
    : await getSetting('ai.nexus_tokens', DEFAULT_NEXUS_TOKENS)) * factor;
  const op = kind === 'learn' ? '= ANY($2)' : '<> ALL($2)';
  const [used] = await q<{ t: string }>(
    `SELECT COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS t FROM ai_usage
     WHERE user_id = $1 AND created_at > now() - interval '6 hours' AND purpose ${op}`,
    [me.id, LEARN_PURPOSES],
  );
  if (Number(used?.t ?? 0) >= tokenCap) throw new AppError(429, 'ai_token_limit');
  if (site) try { await rateLimit('ai-site-day', site, 86400); } catch { throw new AppError(429, 'ai_site_limit'); }
  track('ai.used', { kind });
}
