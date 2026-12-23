import { getSetting } from '@nexusfera/core/model-router/config';
import { rateLimit, AppError } from '@nexusfera/security/guard';
export const DEFAULT_DAILY = 60;
/** Caps what one account can spend in a day. Administrators change the number in the control center. */
export async function spendAi(me: { id: string }) {
  const site = Number(process.env.AI_SITE_DAILY);
  // Owner's stop button: an administrator can pause Nexus instantly from the control center.
  if (await getSetting('ai.paused', false)) throw new AppError(503, 'ai_paused');
  await rateLimit(`ai-minute:${me.id}`, 12, 60);
  try { await rateLimit(`ai-day:${me.id}`, await getSetting('ai.daily_limit', DEFAULT_DAILY), 86400); }
  catch { throw new AppError(429, 'ai_daily_limit'); }
  if (site) try { await rateLimit('ai-site-day', site, 86400); } catch { throw new AppError(429, 'ai_site_limit'); }
}
