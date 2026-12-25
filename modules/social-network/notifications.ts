import { one, q } from '@nexusfera/database/client';
import { enqueue, scheduleDrain } from '@nexusfera/core/jobs/queue';
export async function notify(userId: string, actorId: string | null, kind: string, target: string) {
  if (userId === actorId) return;
  // Nobody hears from people they blocked, and repeating an action does not repeat the alert.
  const inserted = await q(`INSERT INTO notifications(user_id,actor_id,kind,target) SELECT $1,$2::uuid,$3,$4
    WHERE NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=$2::uuid)
      AND NOT EXISTS (SELECT 1 FROM notifications WHERE user_id=$1 AND actor_id=$2::uuid AND kind=$3 AND target=$4 AND read_at IS NULL)
    RETURNING user_id`, [userId, actorId, kind, target]);
  // A new alert: schedule a debounced, content-free push. Dedupe + delay group a burst into one.
  if (inserted.length) { await enqueue('push.flush', { userId }, { dedupe: `push:${userId}`, runAt: Date.now() + 20_000 }); scheduleDrain(); }
}
export async function listNotifications(userId: string) {
  const rows = await q(`SELECT n.id,n.kind,n.target,n.read_at,n.created_at,n.actor_id,p.handle,p.name,p.avatar_id,p.verified,
    EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=n.actor_id AND f.followee_id=$1 AND f.pending) AS pending
    FROM notifications n LEFT JOIN profiles p ON p.user_id=n.actor_id WHERE n.user_id=$1 ORDER BY n.created_at DESC LIMIT 60`, [userId]);
  await q('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [userId]);
  return rows;
}
export const badges = async (userId: string) => (await one(
  `SELECT (SELECT count(*)::int FROM notifications WHERE user_id=$1 AND read_at IS NULL) AS notifications,
   (SELECT count(*)::int FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.user_id=$1
      AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.created_at>cm.last_read_at AND m.sender_id IS DISTINCT FROM $1)) AS messages`, [userId]))!;
