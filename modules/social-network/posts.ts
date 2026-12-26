import type { Verified } from '../verification/verification';
import { one, q, toVector, tx } from '@nexusfera/database/client';
import { emit, on } from '@nexusfera/core/event-system/bus';
import { detectLang, detectTopic } from '@nexusfera/core/lexicon';
import { embed } from '@nexusfera/integrations/embeddings';
import { AppError, rateLimit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { reviewPublic } from '../safety/safety';
import { notify } from './notifications';
import { enqueue } from '@nexusfera/core/jobs/queue';
import { validateSticker } from './stickers';
import { spendAi } from '../ai/quota';
import { NEXUSIA_ID, NEXUSIA_HANDLE, mentionsNexus } from '../ai/nexusia';

export type Post = {
  id: string; body: string; lang: string; topic: string; tags: string[]; created_at: string; scheduled: string | null; edited: boolean; mine: boolean;
  author: { id: string; handle: string; name: string; avatar_id: string | null; verified: Verified | null; frame?: string | null; plus?: boolean; followed: boolean };
  pinned: boolean | null;
  community: { slug: string; name: string } | null;
  media: { id: string; kind: 'image' | 'video' | 'audio'; transcript?: string | null }[];
  poll: { id: string; label: string; votes: number }[] | null; my_vote: string | null;
  reactions: Record<string, number>; my_reaction: string | null; comments: number; reposts: number; reposted: boolean; saved: boolean; views: number;
  /** Only for questions: the verified answer, if any, and whether this viewer may verify one. */
  question: { solution_id: string | null; can_solve: boolean } | null;
  repost: Post | null; reason?: { code: string; topic?: string };
};
/** Who may see post `p` ($1 = viewer). Every query that returns posts must include it. */
export const VISIBLE = `p.hidden_at IS NULL
  AND (p.scheduled_at IS NULL OR p.scheduled_at <= now() OR p.author_id=$1)
  AND EXISTS (SELECT 1 FROM users u WHERE u.id=p.author_id AND u.status<>'banned')
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.author_id) OR (b.blocker_id=p.author_id AND b.blocked_id=$1))
  AND (p.community_id IS NULL OR EXISTS (SELECT 1 FROM communities c WHERE c.id=p.community_id AND (NOT c.is_private OR EXISTS
       (SELECT 1 FROM community_members cm WHERE cm.community_id=c.id AND cm.user_id=$1 AND cm.role<>'pending'))))
  AND (p.community_id IS NOT NULL OR p.author_id=$1
       OR (p.audience='close' AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id=p.author_id AND cf.friend_id=$1))
       OR (p.audience='public' AND NOT EXISTS (SELECT 1 FROM profiles pr WHERE pr.user_id=p.author_id AND pr.private
            AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.author_id AND NOT f.pending))))`;

export async function hydrate(viewer: string, ids: string[], nested = false): Promise<Post[]> {
  if (!ids.length) return [];
  const rows = await q(
    `SELECT p.id,p.body,p.lang,p.topic,p.tags,p.created_at,CASE WHEN p.scheduled_at>now() THEN p.scheduled_at END AS scheduled,p.edited_at IS NOT NULL AS edited,p.repost_of,p.author_id=$1 AS mine,p.id=a.pinned_post AS pinned,
      json_build_object('id',a.user_id,'handle',a.handle,'name',a.name,'avatar_id',a.avatar_id,'verified',a.verified,'frame',a.frame,
        'plus',(SELECT u2.plus_until>now() FROM users u2 WHERE u2.id=a.user_id),
        'followed',EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=a.user_id)) AS author,
      (SELECT json_build_object('slug',c.slug,'name',c.name) FROM communities c WHERE c.id=p.community_id) AS community,
      COALESCE((SELECT json_agg(json_build_object('id',m.id,'kind',m.kind,'transcript',m.transcript) ORDER BY pm.position) FROM post_media pm JOIN media m ON m.id=pm.media_id WHERE pm.post_id=p.id),'[]') AS media,
      (SELECT json_agg(json_build_object('id',o.id,'label',o.label,'votes',(SELECT count(*) FROM poll_votes v WHERE v.option_id=o.id)) ORDER BY o.position) FROM poll_options o WHERE o.post_id=p.id) AS poll,
      (SELECT option_id FROM poll_votes v WHERE v.post_id=p.id AND v.user_id=$1) AS my_vote,
      COALESCE((SELECT json_object_agg(kind,n) FROM (SELECT kind,count(*) AS n FROM reactions r WHERE r.post_id=p.id GROUP BY kind) x),'{}') AS reactions,
      (SELECT kind FROM reactions r WHERE r.post_id=p.id AND r.user_id=$1) AS my_reaction,
      (SELECT count(*)::int FROM comments k WHERE k.post_id=p.id AND k.hidden_at IS NULL) AS comments,
      (SELECT count(*)::int FROM posts x WHERE x.repost_of=p.id) AS reposts,
      (SELECT count(*)::int FROM post_views pv WHERE pv.post_id=p.id) AS views,
      EXISTS (SELECT 1 FROM posts x WHERE x.repost_of=p.id AND x.author_id=$1 AND x.body='') AS reposted,
      EXISTS (SELECT 1 FROM bookmarks b WHERE b.post_id=p.id AND b.user_id=$1) AS saved,
      CASE WHEN p.kind='question' THEN json_build_object(
        'solution_id',(SELECT s.id FROM comments s WHERE s.id=p.solution_id AND s.hidden_at IS NULL),
        'can_solve',p.author_id=$1 OR EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id=p.community_id AND cm.user_id=$1 AND cm.role IN ('owner','moderator'))) END AS question
     FROM posts p JOIN profiles a ON a.user_id=p.author_id WHERE p.id=ANY($2::uuid[]) AND ${VISIBLE}`, [viewer, ids]);
  const inner = nested ? [] : await hydrate(viewer, rows.map((r) => r.repost_of).filter(Boolean), true);
  const originals = new Map(inner.map((p) => [p.id, p]));
  const by = new Map(rows.map(({ repost_of, ...r }) => [r.id, { ...r, repost: repost_of ? originals.get(repost_of) ?? null : null } as Post]));
  // An empty repost whose original is no longer visible has nothing left to show.
  return ids.map((id) => by.get(id)!).filter((p) => p && (p.body || p.media.length || p.poll || p.repost));
}
export async function mustSee(viewer: string, id: string) {
  const p = await one(`SELECT p.id,p.author_id,p.body,p.repost_of,p.community_id,p.kind FROM posts p WHERE p.id=$2 AND ${VISIBLE}`, [viewer, id]);
  if (!p) throw new AppError(404, 'not_found');
  return p;
}
export const getPost = async (viewer: string, id: string) => { await mustSee(viewer, id); return (await hydrate(viewer, [id]))[0]; };
/** Record that a person has seen these posts (deduped). The author's own views never count. */
export async function recordViews(viewerId: string, ids: string[]) {
  const unique = [...new Set(ids)].slice(0, 50); // dedupe and cap, whatever the client sent
  if (!unique.length) return { ok: true };
  await rateLimit(`views:${viewerId}`, 300, 60); // generous for real scrolling, caps hammering
  // A view counts once per person (PK), only on a post the viewer may actually see (VISIBLE), never the author's own.
  await q(`INSERT INTO post_views(post_id,viewer_id) SELECT p.id,$1 FROM posts p WHERE p.id=ANY($2::uuid[]) AND p.author_id<>$1 AND ${VISIBLE} ON CONFLICT DO NOTHING`, [viewerId, unique]);
  return { ok: true };
}

async function mentions(me: Me, text: string, target: string) {
  const handles = [...new Set([...text.matchAll(/(?<![\w@])@([a-z0-9_]{3,24})/gi)].map((m) => m[1].toLowerCase()))].filter((h) => h !== NEXUSIA_HANDLE).slice(0, 10);
  for (const u of await q('SELECT user_id FROM profiles WHERE handle=ANY($1)', [handles])) await notify(u.user_id, me.id, 'mention', target);
}
export async function createPost(me: Me, i: { body: string; topic?: string; media: string[]; poll: string[]; communitySlug?: string; repostOf?: string; audience?: 'public' | 'close'; scheduledAt?: string; kind?: 'post' | 'question' }) {
  await rateLimit(`post:${me.id}`, 40, 3600);
  if (i.kind === 'question' && (!i.body.trim() || !i.communitySlug || i.repostOf || i.poll.length)) throw new AppError(400, 'bad_question');
  if (!i.body && !i.media.length && !i.repostOf) throw new AppError(400, 'empty_post');
  // Schedule for the future (a plain repost cannot be scheduled); otherwise publish now.
  const when = i.scheduledAt ? Date.parse(i.scheduledAt) : NaN;
  if (!Number.isNaN(when) && (when < Date.now() + 30_000 || when > Date.now() + 60 * 864e5)) throw new AppError(400, 'bad_schedule');
  const sched = !Number.isNaN(when) ? new Date(when).toISOString() : null;
  let communityId: string | null = null;
  if (i.communitySlug) {
    const c = await one(`SELECT c.id FROM communities c JOIN community_members m ON m.community_id=c.id WHERE c.slug=$1 AND m.user_id=$2 AND m.role<>'pending'`, [i.communitySlug, me.id]);
    if (!c) throw new AppError(403, 'join_first');
    communityId = c.id;
  }
  let original: { id: string; author_id: string } | undefined;
  if (i.repostOf) {
    let p = await mustSee(me.id, i.repostOf);
    if (p.repost_of && !p.body) p = await mustSee(me.id, p.repost_of);
    if (p.community_id && (await one('SELECT is_private FROM communities WHERE id=$1', [p.community_id]))!.is_private) throw new AppError(403, 'private_community');
    original = p as any;
    if (!i.body && !i.media.length) {
      const [gone] = await q(`DELETE FROM posts WHERE author_id=$1 AND repost_of=$2 AND body='' RETURNING id`, [me.id, p.id]);
      if (gone) return { undone: true as const };
    }
  }
  const tags = [...new Set([...i.body.matchAll(/#([\p{L}\p{N}_]{2,40})/gu)].map((m) => m[1].toLowerCase()))].slice(0, 10);
  const id = await tx(async (t) => {
    const [p] = await t('INSERT INTO posts(author_id,community_id,repost_of,body,lang,topic,tags,audience,scheduled_at,created_at,kind) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,COALESCE($9,now()),$10) RETURNING id',
      [me.id, communityId, original?.id ?? null, i.body, detectLang(i.body), i.topic ?? detectTopic(i.body), tags, communityId ? 'public' : i.audience === 'close' ? 'close' : 'public', sched, i.kind ?? 'post']);
    for (const [n, m] of i.media.entries()) {
      const ok = await t('INSERT INTO post_media(post_id,media_id,position) SELECT $1,id,$3 FROM media WHERE id=$2 AND owner_id=$4 AND received=parts RETURNING media_id', [p.id, m, n, me.id]);
      if (!ok.length) throw new AppError(400, 'bad_media');
    }
    for (const [n, label] of i.poll.entries()) await t('INSERT INTO poll_options(post_id,position,label) VALUES ($1,$2,$3)', [p.id, n, label]);
    return p.id as string;
  });
  // A scheduled post is not public yet: hold its repost/mention notifications until it is live.
  if (!sched) {
    if (original) await notify(original.author_id, me.id, 'repost', `/p/${id}`);
    await mentions(me, i.body, `/p/${id}`);
  } else {
    // Deliver the held-back notifications as a background job when the post goes live.
    await enqueue('post.activate', { postId: id, actorId: me.id, body: i.body, repostAuthorId: original?.author_id ?? null }, { runAt: sched });
  }
  await reviewPublic('post', id, me.id, i.body);
  await emit('post.created', { postId: id, text: [i.body, ...i.poll].join(' ') });
  return (await hydrate(me.id, [id]))[0];
}
on('post.created', async ({ postId, text }) => {
  if (!text.trim()) return;
  const e = await embed(text);
  await q('UPDATE posts SET embedding=$2::vector, embedding_model=$3 WHERE id=$1', [postId, toVector(e.vector), e.model]);
});
export async function deletePost(me: Me, id: string) {
  const gone = await q(
    `DELETE FROM posts p WHERE p.id=$1 AND (p.author_id=$2 OR EXISTS (SELECT 1 FROM community_members m WHERE m.community_id=p.community_id AND m.user_id=$2 AND m.role IN ('owner','moderator'))) RETURNING id`, [id, me.id]);
  if (!gone.length) throw new AppError(404, 'not_found');
}
/** Edit the text of one's own post. Re-detects language and tags, re-checks the content, and marks the post as edited. */
export async function editPost(me: Me, id: string, body: string) {
  const p = await one<{ repost_of: string | null; media: number; poll: boolean; kind: string }>(
    `SELECT p.repost_of, p.kind, (SELECT count(*)::int FROM post_media WHERE post_id=p.id) AS media, EXISTS (SELECT 1 FROM poll_options WHERE post_id=p.id) AS poll
     FROM posts p WHERE p.id=$1 AND p.author_id=$2 AND p.hidden_at IS NULL`, [id, me.id]);
  if (!p) throw new AppError(404, 'not_found');
  if (p.repost_of && !body) throw new AppError(400, 'empty_post'); // a bare repost has no text to edit
  if (p.kind === 'question' && !body.trim()) throw new AppError(400, 'bad_question');
  if (!body && !p.media && !p.poll) throw new AppError(400, 'empty_post');
  const tags = [...new Set([...body.matchAll(/#([\p{L}\p{N}_]{2,40})/gu)].map((m) => m[1].toLowerCase()))].slice(0, 10);
  await q('UPDATE posts SET body=$2,lang=$3,tags=$4,edited_at=now() WHERE id=$1', [id, body, detectLang(body), tags]);
  await reviewPublic('post', id, me.id, body);
  await emit('post.created', { postId: id, text: body });
  return (await hydrate(me.id, [id]))[0];
}
export async function react(me: Me, id: string, kind: string | null) {
  const p = await mustSee(me.id, id);
  if (!kind) await q('DELETE FROM reactions WHERE post_id=$1 AND user_id=$2', [id, me.id]);
  else {
    await q('INSERT INTO reactions(post_id,user_id,kind) VALUES ($1,$2,$3) ON CONFLICT (post_id,user_id) DO UPDATE SET kind=$3', [id, me.id, kind]);
    await notify(p.author_id, me.id, 'reaction', `/p/${id}`);
  }
  return (await hydrate(me.id, [id]))[0];
}
export async function bookmark(me: Me, id: string, on: boolean) {
  await mustSee(me.id, id);
  await q(on ? 'INSERT INTO bookmarks(post_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING' : 'DELETE FROM bookmarks WHERE post_id=$1 AND user_id=$2', [id, me.id]);
}
/** One post stays first on one's own profile. */
export async function pinPost(me: Me, id: string, on: boolean) {
  const r = on ? await q('UPDATE profiles SET pinned_post=$2 WHERE user_id=$1 AND EXISTS (SELECT 1 FROM posts WHERE id=$2 AND author_id=$1 AND hidden_at IS NULL) RETURNING user_id', [me.id, id])
    : await q('UPDATE profiles SET pinned_post=NULL WHERE user_id=$1 RETURNING user_id', [me.id]);
  if (!r.length) throw new AppError(404, 'not_found');
}
export async function vote(me: Me, id: string, option: string) {
  await mustSee(me.id, id);
  await q('INSERT INTO poll_votes(post_id,user_id,option_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [id, me.id, option]).catch((e) => { throw e.code === '23503' ? new AppError(400, 'bad_option') : e; });
  return (await hydrate(me.id, [id]))[0];
}
/** Oldest first; under a question, the verified solution comes first and then the answers with most votes. */
export async function listComments(viewer: string, postId: string) {
  const p = await mustSee(viewer, postId);
  const votes = '(SELECT count(*) FROM comment_likes l WHERE l.comment_id=c.id)';
  return q(`SELECT c.id,c.parent_id,c.body,c.sticker,c.media_id,c.created_at,c.edited_at IS NOT NULL AS edited,c.author_id=$1 AS mine,c.ai,p.handle,p.name,p.avatar_id,p.verified,
      (SELECT count(*)::int FROM comment_likes l WHERE l.comment_id=c.id) AS likes,
      EXISTS (SELECT 1 FROM comment_likes l WHERE l.comment_id=c.id AND l.user_id=$1) AS liked
    FROM comments c JOIN profiles p ON p.user_id=c.author_id
    WHERE c.post_id=$2 AND c.hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=c.author_id) OR (b.blocker_id=c.author_id AND b.blocked_id=$1))
    ORDER BY ${p.kind === 'question' ? `c.id=(SELECT solution_id FROM posts WHERE id=$2) IS TRUE DESC, c.parent_id IS NULL DESC, CASE WHEN c.parent_id IS NULL THEN ${votes} END DESC, ` : ''}c.created_at LIMIT 500`, [viewer, postId]);
}
export async function addComment(me: Me, postId: string, body: string, parentId?: string, sticker?: string, mediaId?: string) {
  await rateLimit(`comment:${me.id}`, 120, 3600);
  const sticky = sticker ? await validateSticker(me, sticker) : null;
  const media = mediaId ? await one<{ id: string }>("SELECT id FROM media WHERE id=$1 AND owner_id=$2 AND kind='image' AND received=parts", [mediaId, me.id]) : null;
  if (mediaId && !media) throw new AppError(400, 'bad_media');
  if (!body.trim() && !sticky && !media) throw new AppError(400, 'empty_post');
  const p = await mustSee(me.id, postId);
  const parent = parentId ? await one('SELECT id,author_id,parent_id FROM comments WHERE id=$1 AND post_id=$2', [parentId, postId]) : undefined;
  if (parentId && !parent) throw new AppError(404, 'not_found');
  // Two visual levels: replying to a reply joins the same thread.
  const [c] = await q('INSERT INTO comments(post_id,author_id,body,parent_id,sticker,media_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [postId, me.id, body, parent?.parent_id ?? parent?.id ?? null, sticky, media?.id ?? null]);
  if (parent) await notify(parent.author_id, me.id, 'reply', `/p/${postId}`);
  if (parent?.author_id !== p.author_id) await notify(p.author_id, me.id, p.kind === 'question' && !parent ? 'answer' : 'comment', `/p/${postId}`);
  await mentions(me, body, `/p/${postId}`);
  if (body.trim()) await reviewPublic('comment', c.id, me.id, body);
  // @NexusIA in a comment: the invoker spends their own 6h quota, then a job posts the answer in
  // the thread. If they are out of quota (or the AI is busy), the comment still stands, with no reply.
  if (me.id !== NEXUSIA_ID && body.trim() && mentionsNexus(body)) {
    try { await spendAi(me); await enqueue('nexusia.reply', { kind: 'comment', postId, invokerId: me.id, parentCommentId: c.id, text: body }); } catch { /* over quota or busy: no AI reply */ }
  }
}
/** Insert an answer from the NexusIA system account into a post's comments (server-only; used by the
 *  @NexusIA job). Marked ai=true so it is labelled in the UI and never triggers another AI reply. */
export async function addAiComment(postId: string, body: string, parentId: string | null): Promise<string | null> {
  if (!body.trim()) return null;
  if (!(await one(`SELECT 1 FROM posts WHERE id=$1`, [postId]))) return null; // post deleted meanwhile
  const [c] = await q('INSERT INTO comments(post_id,author_id,body,parent_id,ai) VALUES ($1,$2,$3,$4,true) RETURNING id', [postId, NEXUSIA_ID, body.slice(0, 8000), parentId]);
  return c.id as string;
}
export async function deleteComment(me: Me, id: string) {
  if (!(await q('DELETE FROM comments WHERE id=$1 AND author_id=$2 RETURNING id', [id, me.id])).length) throw new AppError(404, 'not_found');
}
/** Like or unlike a comment; the author is notified of a new like. */
export async function likeComment(me: Me, id: string, on: boolean) {
  const c = await one<{ author_id: string; post_id: string }>(
    `SELECT c.author_id, c.post_id FROM comments c WHERE c.id=$1 AND c.hidden_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=c.author_id) OR (b.blocker_id=c.author_id AND b.blocked_id=$2))`, [id, me.id]);
  if (!c) throw new AppError(404, 'not_found');
  const p = await mustSee(me.id, c.post_id); // the post (and so the comment) must be visible to the viewer
  if (on && p.kind === 'question' && c.author_id === me.id) throw new AppError(403, 'own_answer'); // under a question a like is a vote
  if (on) {
    await q('INSERT INTO comment_likes(comment_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, me.id]);
    if (c.author_id !== me.id) await notify(c.author_id, me.id, 'reaction', `/p/${c.post_id}`);
  } else await q('DELETE FROM comment_likes WHERE comment_id=$1 AND user_id=$2', [id, me.id]);
  return { on };
}
/** Edit the text of one's own comment; re-checks the content and marks it edited. */
export async function editComment(me: Me, id: string, body: string) {
  if (!body.trim()) throw new AppError(400, 'empty_post');
  const c = await one<{ post_id: string }>('SELECT post_id FROM comments WHERE id=$1 AND author_id=$2 AND hidden_at IS NULL', [id, me.id]);
  if (!c) throw new AppError(404, 'not_found');
  await q('UPDATE comments SET body=$2,edited_at=now() WHERE id=$1', [id, body]);
  await mentions(me, body, `/p/${c.post_id}`);
  await reviewPublic('comment', id, me.id, body);
  return { ok: true };
}
