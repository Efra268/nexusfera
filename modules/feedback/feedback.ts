import { z } from 'zod';
import { q } from '@nexusfera/database/client';
import { rateLimit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';

/**
 * Lightweight beta feedback. A signed-in user sends a bug report or an idea in one click; the
 * client attaches the context it knows (current route, language, PWA/web + app version). It is
 * not moderation (see safety.ts): it goes to a simple admin inbox, never shown to other users.
 */
export const FeedbackIn = z.object({
  kind: z.enum(['bug', 'idea']),
  message: z.string().trim().min(1).max(2000),
  path: z.string().max(200).optional(),
  locale: z.string().max(8).optional(),
  app: z.string().max(40).optional(),
});

export async function submit(me: Me, i: z.infer<typeof FeedbackIn>) {
  await rateLimit(`feedback:${me.id}`, 20, 3600);
  await q('INSERT INTO feedback(user_id,kind,message,path,locale,app) VALUES ($1,$2,$3,$4,$5,$6)',
    [me.id, i.kind, i.message, i.path ?? null, i.locale ?? null, i.app ?? null]);
  return { ok: true };
}

/** The admin inbox: newest first, with the sender's handle when the account still exists. */
export const listFeedback = () => q(
  `SELECT f.id, f.kind, f.message, f.path, f.locale, f.app, f.created_at, p.handle, p.name
   FROM feedback f LEFT JOIN profiles p ON p.user_id = f.user_id ORDER BY f.created_at DESC LIMIT 200`);
