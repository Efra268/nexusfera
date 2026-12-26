import { one, q, toVector } from '@nexusfera/database/client';
import { LEARNING_TOPICS, DEBATE_TOPICS, ACADEMIC_TOPICS } from '@nexusfera/core/lexicon';
import { hydrate, VISIBLE, type Post } from './posts';

export type Prefs = { personalized: boolean; diversity: number; freshness: number; learning: number; muted_topics: string[] };
export const DEFAULT_PREFS: Prefs = { personalized: true, diversity: 50, freshness: 50, learning: 50, muted_topics: [] };
export const getPrefs = async (userId: string): Promise<Prefs> =>
  (await one<Prefs>('SELECT personalized,diversity,freshness,learning,muted_topics FROM feed_preferences WHERE user_id=$1', [userId])) ?? DEFAULT_PREFS;
export const setPrefs = (userId: string, p: Prefs) => q(
  `INSERT INTO feed_preferences VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id) DO UPDATE SET personalized=$2,diversity=$3,freshness=$4,learning=$5,muted_topics=$6`,
  [userId, p.personalized, p.diversity, p.freshness, p.learning, p.muted_topics]);

/** What the person likes, as one vector: a weighted mean of the posts they acted on. Same embedding model only. */
export async function tasteVector(userId: string): Promise<{ model: string; vector: number[] } | null> {
  const rows = await q(
    `WITH s AS (
       SELECT post_id, CASE kind WHEN 'disagree' THEN 0.5 ELSE 2 END AS w, created_at AS at FROM reactions WHERE user_id=$1
       UNION ALL SELECT post_id, 3, created_at FROM bookmarks WHERE user_id=$1
       UNION ALL SELECT post_id, 2, created_at FROM comments WHERE author_id=$1
       UNION ALL SELECT id, 1.5, created_at FROM posts WHERE author_id=$1
       UNION ALL SELECT post_id, CASE WHEN not_interested THEN -3 ELSE 1 END, updated_at FROM post_signals WHERE user_id=$1 AND (not_interested OR read_ms>5000))
     SELECT p.embedding::text AS e, p.embedding_model AS m, sum(s.w)::float AS w, max(s.at) AS at FROM s JOIN posts p ON p.id=s.post_id
     WHERE p.embedding IS NOT NULL GROUP BY p.id ORDER BY at DESC LIMIT 80`, [userId]);
  if (!rows.length) return null;
  const model = rows[0].m;
  const v: number[] = [];
  for (const r of rows) if (r.m === model) (JSON.parse(r.e) as number[]).forEach((x, i) => { v[i] = (v[i] ?? 0) + x * r.w; });
  return Math.hypot(...v) > 1e-6 ? { model, vector: v } : null;
}
export type Candidate = { id: string; author_id: string; topic: string; similarity: number; age_h: number; engagement: number; followed: boolean; interest: boolean; seen: number; mine: boolean; staff: boolean; has_video: boolean };
type Scored = Candidate & { score: number; reason: Post['reason'] };

/** The home "Para ti" focus: 'all' is the normal blend, the rest lift one kind of content
 *  without hiding anything else, so the feed leans the way the person asked. */
export type FeedFocus = 'all' | 'learn' | 'debate';
/** Extra weight a focus gives a candidate by its topic. Additive, so 'all' changes nothing. */
function focusBoost(c: Candidate, focus: FeedFocus): number {
  if (focus === 'learn') return (LEARNING_TOPICS as string[]).includes(c.topic) || (ACADEMIC_TOPICS as string[]).includes(c.topic) ? 0.9 : 0;
  if (focus === 'debate') return (DEBATE_TOPICS as string[]).includes(c.topic) ? 0.9 : 0;
  return 0;
}
/** Pure scoring, so the weights can be read and tested. Engagement blends reactions, comments, bookmarks and,
 * lightly, unique views (20 views ~= 1 point), and is log-capped: popularity alone never wins.
 * `focus` is the home selector (Todo / Aprender / Debates); it only adds weight, never removes candidates. */
export function scoreCandidate(c: Candidate, p: Prefs, mode: 'for-you' | 'discover', focus: FeedFocus = 'all'): Scored {
  const quality = Math.min(1, Math.log1p(c.engagement) / Math.log(40));
  const fresh = Math.exp(-c.age_h / (120 - p.freshness));
  const learn = (LEARNING_TOPICS as string[]).includes(c.topic) ? p.learning / 100 : 0;
  // Videos lean harder on reach: popularity (which already counts unique views) weighs more for a video,
  // so a watched video outranks a text post with the same engagement, and reach drives video virality.
  const popular = quality * (mode === 'discover' ? (c.has_video ? 1.1 : 0.8) : (c.has_video ? 0.9 : 0.45));
  const parts: [string, number][] = mode === 'discover'
    ? [['staff', c.staff ? 0.5 : 0], ['discover', c.interest ? 0 : 0.8], ['popular', popular], ['fresh', fresh * 0.5], ['learning', learn * 0.4]]
    : [['yours', c.mine ? 0.6 + fresh : 0], ['staff', c.staff && !c.mine ? 0.6 : 0], ['following', c.followed ? 0.7 : 0], ['interest', c.interest ? 0.6 : 0], ['similar', Math.max(0, c.similarity) * 1.4], ['learning', learn * 0.5], ['popular', popular], ['fresh', fresh * (0.4 + p.freshness / 125)]];
  const score = parts.reduce((s, [, v]) => s + v, 0) - Math.min(0.9, c.seen * 0.3) + focusBoost(c, focus);
  // Freshness helps every new post, so it is the explanation only when nothing more specific applies.
  const best = parts.filter(([k, v]) => k !== 'fresh' && v > 0.15).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'fresh';
  return { ...c, score, reason: { code: best, topic: c.topic } };
}
/** Greedy re-ranking: each repeat of an author or topic costs more, scaled by the person's diversity setting. */
export function diversify<T extends Scored>(items: T[], diversity: number, n: number): T[] {
  const pool = [...items], out: T[] = [], authors = new Map<string, number>(), topics = new Map<string, number>();
  while (out.length < n && pool.length) {
    let best = 0, bestScore = -Infinity;
    pool.forEach((c, i) => {
      const s = c.score - (0.1 + diversity / 250) * (authors.get(c.author_id) ?? 0) - (diversity / 500) * (topics.get(c.topic) ?? 0);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    const [c] = pool.splice(best, 1);
    authors.set(c.author_id, (authors.get(c.author_id) ?? 0) + 1);
    topics.set(c.topic, (topics.get(c.topic) ?? 0) + 1);
    out.push(c);
  }
  return out;
}
const PAGE = 20;
/** True when a post carries at least one video, used to split the feed into videos and the rest. */
const HAS_VIDEO = `EXISTS (SELECT 1 FROM post_media pm JOIN media m ON m.id=pm.media_id WHERE pm.post_id=p.id AND m.kind='video')`;
export type FeedMode = 'for-you' | 'following' | 'latest' | 'discover';
/** `kind` splits the feed: 'video' only videos, 'text' everything but videos, undefined both. */
export type FeedKind = 'video' | 'text';
/** The site's welcome post, pinned at the very top of the feed's first page for brand-new accounts
 *  (their first 21 days). An admin chooses which post via PUT /admin/welcome; nothing shows when unset. */
async function welcomePost(me: { id: string }): Promise<Post[]> {
  const row = await one<{ wid: string | null; fresh: boolean }>(
    `SELECT (SELECT value->>'id' FROM settings WHERE key='feed.welcome') AS wid,
            ((now() - u.created_at) < make_interval(days => 21)) AS fresh
     FROM users u WHERE u.id=$1`, [me.id]);
  if (!row?.wid || !row.fresh) return [];
  if (!(await one(`SELECT 1 FROM posts p WHERE p.id=$2 AND ${VISIBLE}`, [me.id, row.wid]))) return [];
  const [p] = await hydrate(me.id, [row.wid]);
  return p ? [{ ...p, reason: { code: 'welcome', topic: p.topic } }] : [];
}
/** Put the welcome post first, dropping any duplicate of it from the page. */
const withWelcome = (posts: Post[], welcome: Post[]): Post[] =>
  welcome.length ? [...welcome, ...posts.filter((p) => p.id !== welcome[0].id)] : posts;

/** `latest` is the General tab: every topic, or only `topic`. `cursor` is a timestamp in chronological modes and an offset in ranked modes. */
export async function feed(me: { id: string; interests: string[] }, mode: FeedMode, cursor?: string, topic?: string, kind?: FeedKind, focus: FeedFocus = 'all'): Promise<{ posts: Post[]; next: string | null }> {
  const prefs = await getPrefs(me.id);
  const welcome = !cursor ? await welcomePost(me) : [];
  const kindSql = kind === 'video' ? `AND ${HAS_VIDEO}` : kind === 'text' ? `AND NOT ${HAS_VIDEO}` : '';
  if (mode === 'for-you' && !prefs.personalized) mode = 'latest';
  if (mode === 'latest' || mode === 'following') {
    const rows = await q(
      `SELECT p.id,p.created_at FROM posts p WHERE ${VISIBLE} AND p.created_at < $2 ${kindSql}
       ${mode === 'following' ? 'AND (p.author_id=$1 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.author_id) OR EXISTS (SELECT 1 FROM community_members m WHERE m.community_id=p.community_id AND m.user_id=$1))' : topic ? 'AND p.topic=$3' : 'AND p.topic<>ALL($3::text[])'}
       ORDER BY p.created_at DESC LIMIT ${PAGE}`, [me.id, cursor ?? 'infinity', ...(mode === 'latest' ? [topic ?? prefs.muted_topics] : [])]);
    return { posts: withWelcome(await hydrate(me.id, rows.map((r) => r.id)), welcome), next: rows.length === PAGE ? rows.at(-1)!.created_at : null };
  }
  const offset = Math.max(0, Number(cursor) || 0);
  const taste = mode === 'for-you' ? await tasteVector(me.id) : null;
  const rows = await q<Candidate>(
    `SELECT p.id,p.author_id,p.topic,
       ${taste ? `COALESCE(CASE WHEN p.embedding_model=$4 THEN 1-(p.embedding <=> $5::vector) END,0)::float` : '0'} AS similarity,
       (extract(epoch FROM now()-p.created_at)/3600)::float AS age_h,
       ((SELECT count(*) FROM reactions r WHERE r.post_id=p.id)+2*(SELECT count(*) FROM comments k WHERE k.post_id=p.id)+3*(SELECT count(*) FROM bookmarks b WHERE b.post_id=p.id)+(SELECT count(*) FROM post_views pv WHERE pv.post_id=p.id)/20)::int AS engagement,
       EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.author_id) AS followed,
       p.topic=ANY($2::text[]) AS interest,
       p.author_id=$1 AS mine,
       EXISTS (SELECT 1 FROM users u WHERE u.id=p.author_id AND u.role IN ('moderator','admin')) AS staff,
       ${HAS_VIDEO} AS has_video,
       COALESCE((SELECT views FROM post_signals s WHERE s.user_id=$1 AND s.post_id=p.id),0) AS seen
     FROM posts p WHERE ${VISIBLE} AND p.topic<>ALL($3::text[]) ${kindSql}
       AND NOT EXISTS (SELECT 1 FROM post_signals s WHERE s.user_id=$1 AND s.post_id=p.id AND s.not_interested)
       ${mode === 'discover' ? 'AND p.author_id<>$1 AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.author_id)' : ''}
     ORDER BY p.created_at DESC LIMIT 500`, [me.id, me.interests, prefs.muted_topics, ...(taste ? [taste.model, toVector(taste.vector)] : [])]);
  const ranked = diversify(rows.map((c) => scoreCandidate(c, prefs, mode as any, focus)), prefs.diversity, offset + PAGE).slice(offset);
  const why = new Map(ranked.map((r) => [r.id, r.reason]));
  const posts = (await hydrate(me.id, ranked.map((r) => r.id))).map((p) => ({ ...p, reason: why.get(p.id) }));
  return { posts: withWelcome(posts, welcome), next: offset + PAGE < rows.length ? String(offset + PAGE) : null };
}
export async function recordSignals(userId: string, items: { id: string; ms: number }[]) {
  if (!items.length) return;
  await q(`INSERT INTO post_signals(user_id,post_id,views,read_ms) SELECT $1,p.id,1,LEAST(x.ms,600000) FROM (SELECT DISTINCT ON (id) id, ms FROM unnest($2::uuid[],$3::int[]) AS t(id,ms) ORDER BY id, ms DESC) x JOIN posts p ON p.id=x.id
    ON CONFLICT (user_id,post_id) DO UPDATE SET views=post_signals.views+1, read_ms=LEAST(post_signals.read_ms+EXCLUDED.read_ms,3600000), updated_at=now()`, [userId, items.map((i) => i.id), items.map((i) => i.ms)]);
}
export const notInterested = (userId: string, postId: string) => q(`INSERT INTO post_signals(user_id,post_id,not_interested) VALUES ($1,$2,true) ON CONFLICT (user_id,post_id) DO UPDATE SET not_interested=true, updated_at=now()`, [userId, postId]);

export const trending = (viewer: string) => q(
  `SELECT tag, count(DISTINCT p.author_id)::int AS people, count(*)::int AS posts FROM posts p, unnest(p.tags) AS tag
   WHERE ${VISIBLE} AND p.created_at>now()-interval '7 days' GROUP BY tag ORDER BY people DESC, posts DESC, tag LIMIT 8`, [viewer]);
/** The newest posts matching a condition that this viewer may see ($1 = viewer, params from $2). */
export const ids = async (viewer: string, where: string, params: unknown[], order = 'p.created_at DESC', join = '') =>
  hydrate(viewer, (await q(`SELECT p.id FROM posts p ${join} WHERE ${VISIBLE} AND ${where} ORDER BY ${order} LIMIT 50`, [viewer, ...params])).map((r) => r.id));
export const postsByAuthor = async (v: string, author: string) => (await ids(v, 'p.author_id=$2', [author], 'p.id=(SELECT pinned_post FROM profiles WHERE user_id=$2) IS TRUE DESC, p.created_at DESC')).map((p) => (p.pinned ? { ...p, reason: { code: 'pinned', topic: p.topic } } : p));
export const postsByCommunity = (v: string, community: string) => ids(v, 'p.community_id=$2', [community]);
export const postsByTag = (v: string, tag: string) => ids(v, '$2=ANY(p.tags)', [tag]);
export const savedPosts = (v: string) => ids(v, 'bk.user_id=$1', [], 'bk.created_at DESC', 'JOIN bookmarks bk ON bk.post_id=p.id');
export async function search(viewer: string, text: string, emb?: { vector: number[]; model: string }) {
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  const vec = emb ? toVector(emb.vector) : null;
  const [posts, people, communities] = await Promise.all([
    ids(viewer, `(to_tsvector('simple',p.body) @@ plainto_tsquery('simple',$2) OR p.body ILIKE $3)`, [text, like]),
    q(`SELECT p.user_id AS id,p.handle,p.name,p.bio,p.avatar_id,p.verified FROM profiles p JOIN users u ON u.id=p.user_id WHERE u.status='active' AND (p.handle ILIKE $2 OR p.name ILIKE $2)
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id=p.user_id AND b.blocked_id=$1) ORDER BY p.handle LIMIT 20`, [viewer, like]),
    // Hybrid: keyword match (tsvector) blended with meaning (embedding) when a query vector is available.
    q(`SELECT slug,name,description FROM (
         SELECT slug,name,description,
           (CASE WHEN $2::text IS NOT NULL AND embedding_model=$3 THEN 1-(embedding <=> $2::vector) ELSE 0 END) AS sim,
           ts_rank(to_tsvector('simple',name||' '||description), plainto_tsquery('simple',$4)) AS lex
         FROM communities WHERE NOT is_private AND (
           to_tsvector('simple',name||' '||description) @@ plainto_tsquery('simple',$4)
           OR name ILIKE $1 OR description ILIKE $1
           OR ($2::text IS NOT NULL AND embedding_model=$3 AND (embedding <=> $2::vector) < 0.55))
       ) s ORDER BY sim*0.6 + LEAST(lex,1)*0.4 DESC LIMIT 20`, [like, vec, emb?.model ?? null, text]),
  ]);
  return { posts, people, communities };
}
