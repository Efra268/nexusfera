import { q } from '@nexusfera/database/client';
import { enqueue, onJob } from '@nexusfera/core/jobs/queue';
import { notify } from '../social-network/notifications';

/**
 * Background-job handlers. Importing this module registers them; it has no other effect.
 * Keep handlers idempotent: a job can be retried, and drains can overlap across servers.
 */

/**
 * A scheduled post has reached its publish time. Its repost/mention notifications were held
 * back at creation (they must not fire before the post is public), so send them now.
 * Visibility itself is already time-gated in SQL, so this job only delivers notifications.
 */
onJob('post.activate', async (p) => {
  const postId = String(p.postId ?? '');
  const actorId = String(p.actorId ?? '');
  if (!postId || !actorId) return;
  const live = await q(`SELECT 1 FROM posts WHERE id = $1`, [postId]);
  if (!live.length) return; // deleted before it went live

  if (p.repostAuthorId) await notify(String(p.repostAuthorId), actorId, 'repost', `/p/${postId}`);

  // Same handle rule as posts.ts mentions().
  const body = String(p.body ?? '');
  const handles = [...new Set([...body.matchAll(/(?<![\w@])@([a-z0-9_]{3,24})/gi)].map((m) => m[1].toLowerCase()))].slice(0, 10);
  if (handles.length) {
    for (const u of await q<{ user_id: string }>(`SELECT user_id FROM profiles WHERE handle = ANY($1)`, [handles])) {
      await notify(u.user_id, actorId, 'mention', `/p/${postId}`);
    }
  }
});

/**
 * Delete stories past their 24h expiry. Expired stories are already hidden by the visibility
 * query, so this is storage hygiene. Re-queues itself hourly so it keeps running even on a
 * free host with no always-on worker.
 */
onJob('stories.cleanup', async () => {
  await q(`DELETE FROM stories WHERE expires_at < now()`);
  await enqueue('stories.cleanup', {}, { runAt: Date.now() + 60 * 60_000, dedupe: 'stories.cleanup' });
});

/** Make sure the recurring jobs exist. Called from the cron endpoint; dedupe keeps it to one each. */
export async function seedRecurringJobs(): Promise<void> {
  await enqueue('stories.cleanup', {}, { dedupe: 'stories.cleanup' });
}
