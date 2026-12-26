import { one, q } from '@nexusfera/database/client';
import { enqueue, onJob } from '@nexusfera/core/jobs/queue';
import { badges, notify } from '../social-network/notifications';
import { pushToUser, summaryFor } from '../notifications/push';
import { transcribeMedia } from '../multimedia/media';
import { ageOn } from '../auth/auth';
import { getPost, listComments, addAiComment } from '../social-network/posts';
import { addAiMessage, conversationContext } from '../messaging/messaging';
import { nexusAnswer } from '../ai/assistant';
import { NEXUSIA_ID } from '../ai/nexusia';

/**
 * Background-job handlers. Importing this module registers them; it has no other effect.
 * Keep handlers idempotent: a job can be retried, and drains can overlap across servers.
 */

/**
 * A scheduled post has reached its publish time. Its repost/mention notifications were held
 * back at creation (they must not fire before the post is public), so send them now.
 * Visibility itself is already time-gated in SQL, so this job only delivers notifications.
 */
// Generate subtitles for a freshly uploaded voice note (Groq Whisper, best-effort).
onJob('audio.transcribe', async (p) => {
  const mediaId = String(p.mediaId ?? '');
  if (mediaId) await transcribeMedia(mediaId);
});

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

/**
 * Deliver a grouped Web Push to a user. Debounced at the enqueue site (dedupe + delay) so a burst
 * of activity becomes one push. Carries only counts — never message/post text or sender identity.
 */
onJob('push.flush', async (p) => {
  const userId = String(p.userId ?? '');
  if (!userId) return;
  const b = await badges(userId);
  const summary = await summaryFor(userId, { notifications: b.notifications, messages: b.messages });
  if (summary) await pushToUser(userId, summary);
});

/**
 * Post an @NexusIA answer in a thread. The invoker's 6h quota was already spent at the call site,
 * so this job never re-charges it. The thread is read with the INVOKER's own permissions and only
 * for non-encrypted comments / groups / channels — encrypted (E2EE) chats never reach here.
 */
onJob('nexusia.reply', async (p) => {
  const invokerId = String(p.invokerId ?? '');
  const ask = String(p.text ?? '').replace(/(?<![\w@])@nexusia\b/gi, '').trim();
  if (!invokerId) return;
  const u = await one<{ locale: string; birthdate: string }>(`SELECT pr.locale, u.birthdate FROM users u JOIN profiles pr ON pr.user_id=u.id WHERE u.id=$1`, [invokerId]);
  if (!u) return;
  const invoker = { id: invokerId, locale: u.locale, age: ageOn(u.birthdate) };
  if (p.kind === 'comment') {
    const postId = String(p.postId ?? '');
    if (!postId) return;
    let reference: string;
    try {
      const post = await getPost(invokerId, postId); // enforces that the invoker may still see it
      const cs = (await listComments(invokerId, postId)).slice(0, 40);
      reference = `POST by @${post.author.handle}: ${post.body}${cs.length ? `\n\nCOMMENTS\n${cs.map((c: any) => `@${c.handle}: ${c.body}`).join('\n')}` : ''}`;
    } catch { return; } // deleted or no longer visible to the invoker
    const answer = await nexusAnswer(invoker, ask, reference);
    const id = await addAiComment(postId, answer, (String(p.parentCommentId ?? '') || null));
    if (id) await notify(invokerId, NEXUSIA_ID, 'reply', `/p/${postId}`);
  } else if (p.kind === 'conversation') {
    const conversationId = String(p.conversationId ?? '');
    if (!conversationId) return;
    const reference = await conversationContext(conversationId);
    const answer = await nexusAnswer(invoker, ask, reference);
    await addAiMessage(conversationId, answer);
  }
});

/** Make sure the recurring jobs exist. Called from the cron endpoint; dedupe keeps it to one each. */
export async function seedRecurringJobs(): Promise<void> {
  await enqueue('stories.cleanup', {}, { dedupe: 'stories.cleanup' });
}
