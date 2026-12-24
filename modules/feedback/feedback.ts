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

/** An in-app store rating (1–5 stars) with an optional comment. One per user; they can change it. */
export const RatingIn = z.object({ stars: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() });

export async function rate(me: Me, i: z.infer<typeof RatingIn>) {
  await rateLimit(`rate:${me.id}`, 10, 3600);
  await q(
    `INSERT INTO app_ratings(user_id,stars,comment) VALUES ($1,$2,$3)
     ON CONFLICT (user_id) DO UPDATE SET stars=excluded.stars, comment=excluded.comment, updated_at=now()`,
    [me.id, i.stars, i.comment ?? null]);
  return { ok: true };
}

export const myRating = (me: Me) => q('SELECT stars, comment FROM app_ratings WHERE user_id=$1', [me.id]).then((r) => r[0] ?? null);

/** Admin view: average, count, star distribution and the most recent rated comments. */
export async function ratingSummary() {
  const [stats] = await q(`SELECT round(avg(stars)::numeric, 2)::float AS avg, count(*)::int AS count,
    count(*) FILTER (WHERE stars=5)::int AS s5, count(*) FILTER (WHERE stars=4)::int AS s4,
    count(*) FILTER (WHERE stars=3)::int AS s3, count(*) FILTER (WHERE stars=2)::int AS s2,
    count(*) FILTER (WHERE stars=1)::int AS s1 FROM app_ratings`);
  const recent = await q(
    `SELECT r.stars, r.comment, r.updated_at, p.handle, p.name FROM app_ratings r LEFT JOIN profiles p ON p.user_id = r.user_id
     ORDER BY r.updated_at DESC LIMIT 100`);
  return { ...stats, recent };
}
