import { AppError, audit } from '@nexusfera/security/guard';
import { one, q } from '@nexusfera/database/client';
import type { Me } from '../auth/auth';

/**
 * Nexusfera Plus — base entitlement. There is no payment provider yet; an administrator grants
 * access, and `plus_until` on the user marks how long it lasts. Perks read this entitlement.
 */
export const PLUS_AI_FACTOR = 3; // Plus multiplies the AI allowance (per-window counts and tokens)

/** True while the user currently has Plus. Used by perks (e.g. the AI quota). */
export const isPlus = (userId: string) =>
  one('SELECT 1 FROM users WHERE id=$1 AND plus_until > now()', [userId]).then((r) => !!r);

/** Grant or extend Plus by a number of days; days=0 removes it. Admin action. */
export async function grantPlus(me: Me, id: string, days: number) {
  if (days <= 0) {
    if (!(await q('UPDATE users SET plus_until=NULL WHERE id=$1 RETURNING id', [id])).length) throw new AppError(404, 'not_found');
  } else if (!(await q('UPDATE users SET plus_until = GREATEST(COALESCE(plus_until, now()), now()) + make_interval(days => $2) WHERE id=$1 RETURNING id', [id, days])).length) {
    throw new AppError(404, 'not_found');
  }
  await audit('admin.plus', { userId: me.id, severity: 'info', detail: { target: id, days } });
  const u = await one<{ plus_until: string | null }>('SELECT plus_until FROM users WHERE id=$1', [id]);
  return { plus_until: u?.plus_until ?? null };
}
