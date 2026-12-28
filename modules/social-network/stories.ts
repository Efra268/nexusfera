import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';

export type Audience = 'public' | 'followers' | 'close' | 'select';

/** Which active stories a viewer ($1) may see: not blocked, not expired, author not banned, and allowed by the story's audience. */
export const VISIBLE = `s.expires_at > now()
  AND EXISTS (SELECT 1 FROM users u WHERE u.id=s.author_id AND u.status<>'banned')
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=s.author_id) OR (b.blocker_id=s.author_id AND b.blocked_id=$1))
  AND ( s.author_id=$1
    OR (s.audience='public' AND NOT EXISTS (SELECT 1 FROM profiles pr WHERE pr.user_id=s.author_id AND pr.private
          AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=s.author_id AND NOT f.pending)))
    OR (s.audience='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=s.author_id AND NOT f.pending))
    OR (s.audience='close' AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id=s.author_id AND cf.friend_id=$1))
    OR (s.audience='select' AND EXISTS (SELECT 1 FROM story_audience sa WHERE sa.story_id=s.id AND sa.user_id=$1)) )`;

export async function createStory(me: Me, i: { mediaId: string; audience: Audience; allow: string[] }) {
  const m = await one<{ kind: string }>(`SELECT kind FROM media WHERE id=$1 AND owner_id=$2 AND kind IN ('image','video') AND received=parts`, [i.mediaId, me.id]);
  if (!m) throw new AppError(400, 'bad_media');
  await q(`DELETE FROM stories WHERE expires_at < now()`); // opportunistic cleanup of old stories
  const [s] = await q<{ id: string }>(`INSERT INTO stories(author_id,media_id,kind,audience) VALUES ($1,$2,$3,$4) RETURNING id`, [me.id, i.mediaId, m.kind, i.audience]);
  if (i.audience === 'select' && i.allow.length) {
    const ids = [...new Set(i.allow)].slice(0, 200).filter((x) => x !== me.id);
    if (ids.length) await q(`INSERT INTO story_audience(story_id,user_id) SELECT $1, u FROM unnest($2::uuid[]) u WHERE EXISTS (SELECT 1 FROM users x WHERE x.id=u) ON CONFLICT DO NOTHING`, [s.id, ids]);
  }
  return { id: s.id };
}

/** One tray per author with active stories the viewer may see; unseen ones (not the viewer's own) come first. */
export async function trays(me: Me) {
  return q(`SELECT a.user_id AS id,a.handle,a.name,a.avatar_id,a.verified,a.frame,
      max(s.created_at) AS last_at,
      bool_or(s.author_id<>$1 AND NOT EXISTS (SELECT 1 FROM story_views v WHERE v.story_id=s.id AND v.viewer_id=$1)) AS unseen,
      count(*)::int AS count
    FROM stories s JOIN profiles a ON a.user_id=s.author_id
    WHERE ${VISIBLE}
    GROUP BY a.user_id,a.handle,a.name,a.avatar_id,a.verified,a.frame
    ORDER BY (a.user_id=$1) DESC, unseen DESC, last_at DESC
    LIMIT 100`, [me.id]);
}

export async function userStories(me: Me, authorId: string) {
  const author = await one(`SELECT user_id AS id,handle,name,avatar_id,verified,frame FROM profiles WHERE user_id=$1`, [authorId]);
  if (!author) throw new AppError(404, 'not_found');
  const stories = await q(`SELECT s.id,s.media_id,s.kind,s.audience,s.created_at,s.author_id=$1 AS mine,
      (SELECT count(*)::int FROM story_views v WHERE v.story_id=s.id) AS views,
      EXISTS (SELECT 1 FROM story_views v WHERE v.story_id=s.id AND v.viewer_id=$1) AS seen
    FROM stories s WHERE s.author_id=$2 AND ${VISIBLE} ORDER BY s.created_at ASC`, [me.id, authorId]);
  return { author, stories };
}

/** Record that the viewer has seen a story (never their own); silent if they may not see it. */
export async function view(me: Me, id: string) {
  await q(`INSERT INTO story_views(story_id,viewer_id) SELECT s.id,$1 FROM stories s WHERE s.id=$2 AND s.author_id<>$1 AND ${VISIBLE} ON CONFLICT DO NOTHING`, [me.id, id]);
  return { ok: true };
}

/** The people who have viewed one of my stories, newest first (owner only). */
export async function viewers(me: Me, id: string) {
  if (!(await one(`SELECT 1 FROM stories WHERE id=$1 AND author_id=$2`, [id, me.id]))) throw new AppError(403, 'forbidden');
  const list = await q(`SELECT p.user_id AS id,p.handle,p.name,p.avatar_id,p.verified,p.frame,v.seen_at
    FROM story_views v JOIN profiles p ON p.user_id=v.viewer_id WHERE v.story_id=$1 ORDER BY v.seen_at DESC`, [id]);
  return { count: list.length, viewers: list };
}

export async function remove(me: Me, id: string) {
  const r = await q(`DELETE FROM stories WHERE id=$1 AND author_id=$2 RETURNING id`, [id, me.id]);
  if (!r.length) throw new AppError(404, 'not_found');
  return { ok: true };
}
