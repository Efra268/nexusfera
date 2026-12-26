import { isTimezone } from '../auth/auth';
import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import { DEBATE_TOPICS } from '@nexusfera/core/lexicon';
import type { Me } from '../auth/auth';
import { isPlus } from '../plus/plus';
import { notify } from './notifications';
import { VISIBLE, hydrate } from './posts';

export async function profile(viewer: string, handle: string) {
  const p = await one(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.country,p.occupation,p.university,p.interests,p.avatar_id,p.verified,u.created_at,(u.plus_until>now()) AS plus,p.user_id=$1 AS mine,
      p.private,p.followers_public,p.following_public,p.frame,p.cover_id,p.seasons,
      (p.show_presence AND p.last_seen_at>now()-interval '2 minutes') AS online,
      (SELECT count(*)::int FROM follows WHERE followee_id=p.user_id AND NOT pending) AS followers,(SELECT count(*)::int FROM follows WHERE follower_id=p.user_id AND NOT pending) AS following,
      EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id AND NOT pending) AS followed,
      EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id AND pending) AS requested,
      EXISTS (SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=p.user_id) AS blocked
     FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.handle=$2 AND u.status<>'banned' AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id=p.user_id AND b.blocked_id=$1)`, [viewer, handle.toLowerCase()]);
  if (!p) throw new AppError(404, 'not_found');
  return p;
}
export async function follow(me: Me, id: string, on: boolean) {
  if (id === me.id) throw new AppError(400, 'own_profile');
  if (!on) { await q('DELETE FROM follows WHERE follower_id=$1 AND followee_id=$2', [me.id, id]); return { pending: false }; }
  if (await one('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)', [me.id, id])) throw new AppError(403, 'blocked');
  const target = await one<{ private: boolean }>(`SELECT p.private FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND u.status<>'banned'`, [id]);
  if (!target) throw new AppError(404, 'not_found');
  // A private account approves its followers; everyone else is followed at once.
  const added = await q('INSERT INTO follows(follower_id,followee_id,pending) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING followee_id', [me.id, id, target.private]);
  if (added.length) await notify(id, me.id, target.private ? 'follow_request' : 'follow', `/u/${me.handle}`);
  return { pending: target.private };
}
/** The followee approves a pending follow request, or turns it down. */
export async function acceptFollow(me: Me, followerId: string) {
  const r = await q('UPDATE follows SET pending=false WHERE follower_id=$2 AND followee_id=$1 AND pending RETURNING follower_id', [me.id, followerId]);
  if (r.length) await notify(followerId, me.id, 'follow_accepted', `/u/${me.handle}`);
  return { ok: r.length > 0 };
}
export async function rejectFollow(me: Me, followerId: string) {
  await q('DELETE FROM follows WHERE follower_id=$2 AND followee_id=$1 AND pending', [me.id, followerId]);
  return { ok: true };
}
/** Pending follow requests waiting for my approval, newest first. */
export const followRequests = (me: Me) => q(
  `SELECT p.user_id AS id,p.handle,p.name,p.avatar_id,p.verified,p.frame,(p.show_presence AND p.last_seen_at>now()-interval '2 minutes') AS online,f.created_at
   FROM follows f JOIN profiles p ON p.user_id=f.follower_id JOIN users u ON u.id=p.user_id
   WHERE f.followee_id=$1 AND f.pending AND u.status='active'
     AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$1))
   ORDER BY f.created_at DESC LIMIT 100`, [me.id]);
/** My "best friends" list, and adding to or removing from it. */
export const closeFriends = (me: Me) => q(
  `SELECT p.user_id AS id,p.handle,p.name,p.avatar_id,p.verified,p.frame,(p.show_presence AND p.last_seen_at>now()-interval '2 minutes') AS online FROM close_friends cf JOIN profiles p ON p.user_id=cf.friend_id JOIN users u ON u.id=p.user_id
   WHERE cf.user_id=$1 AND u.status='active' ORDER BY cf.created_at DESC LIMIT 500`, [me.id]);
export async function setCloseFriend(me: Me, id: string, on: boolean) {
  if (id === me.id) throw new AppError(400, 'own_profile');
  if (!on) return void (await q('DELETE FROM close_friends WHERE user_id=$1 AND friend_id=$2', [me.id, id]));
  await q('INSERT INTO close_friends(user_id,friend_id) SELECT $1,id FROM users WHERE id=$2 ON CONFLICT DO NOTHING', [me.id, id]);
}
/** The people who follow a user, or the people a user follows, newest first. Viewer-aware (follow state) and hides anyone in a block either way. */
export async function followList(me: Me, handle: string, rel: 'followers' | 'following') {
  const target = await one<{ user_id: string; followers_public: boolean; following_public: boolean }>('SELECT user_id,followers_public,following_public FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.handle=$1 AND u.status<>$3 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id=p.user_id AND b.blocked_id=$2)', [handle.toLowerCase(), me.id, 'banned']);
  if (!target) throw new AppError(404, 'not_found');
  // Each list obeys the owner's choice to keep it public; the owner always sees their own.
  if (target.user_id !== me.id && !(rel === 'followers' ? target.followers_public : target.following_public)) throw new AppError(403, 'private_list');
  const join = rel === 'followers' ? 'JOIN follows f ON f.follower_id=p.user_id AND f.followee_id=$2 AND NOT f.pending' : 'JOIN follows f ON f.followee_id=p.user_id AND f.follower_id=$2 AND NOT f.pending';
  return q(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.avatar_id,p.verified,p.frame,(p.show_presence AND p.last_seen_at>now()-interval '2 minutes') AS online,p.user_id=$1 AS mine,
       EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id AND NOT pending) AS followed,
       EXISTS (SELECT 1 FROM close_friends cf WHERE cf.user_id=$1 AND cf.friend_id=p.user_id) AS close_friend
     FROM profiles p JOIN users u ON u.id=p.user_id ${join}
     WHERE u.status='active' AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=p.user_id AND b.blocked_id=$1) OR (b.blocker_id=$1 AND b.blocked_id=p.user_id))
     ORDER BY f.created_at DESC LIMIT 200`, [me.id, target.user_id]);
}
export async function block(me: Me, id: string, on: boolean) {
  if (id === me.id) throw new AppError(400, 'own_profile');
  if (!on) return void (await q('DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2', [me.id, id]));
  await q('INSERT INTO blocks(blocker_id,blocked_id) SELECT $1,id FROM users WHERE id=$2 ON CONFLICT DO NOTHING', [me.id, id]);
  await q('DELETE FROM follows WHERE (follower_id=$1 AND followee_id=$2) OR (follower_id=$2 AND followee_id=$1)', [me.id, id]);
}
/** The avatar frames a user may choose; the first set is Christmas-themed. */
export const FRAMES = ['none', 'christmas', 'gold', 'snow', 'evergreen', 'newyear', 'aura', 'royal'] as const;
/** Frames only Nexusfera Plus members may wear; they animate and stand out from the rest. */
export const PLUS_FRAMES = ['aura', 'royal'] as const;
/** Built-in profile covers served from /covers/<name>.svg, usable without uploading an image. */
export const PRESET_COVERS = ['xmas'];
export async function updateProfile(me: Me, i: Partial<Pick<Me, 'name' | 'bio' | 'country' | 'occupation' | 'university' | 'locale' | 'interests' | 'show_presence' | 'read_receipts' | 'private' | 'followers_public' | 'following_public' | 'timezone' | 'frame'>> & { avatar_id?: string | null; cover_id?: string | null }) {
  if (i.avatar_id && !(await one(`SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND kind='image' AND received=parts`, [i.avatar_id, me.id]))) throw new AppError(400, 'bad_media');
  if (i.cover_id) {
    // A cover is either a built-in design (preset:<name>) or one of the user's own uploaded images.
    if (i.cover_id.startsWith('preset:')) { if (!PRESET_COVERS.includes(i.cover_id.slice(7))) throw new AppError(400, 'bad_media'); }
    else if (!(await one(`SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND kind='image' AND received=parts`, [i.cover_id, me.id]))) throw new AppError(400, 'bad_media');
  }
  if (i.timezone !== undefined && !isTimezone(i.timezone)) throw new AppError(400, 'bad_timezone');
  if (i.frame !== undefined && !FRAMES.includes(i.frame as any)) throw new AppError(400, 'bad_frame');
  if (i.frame && PLUS_FRAMES.includes(i.frame as any) && !(await isPlus(me.id))) throw new AppError(403, 'plus_only');
  const n = { ...me, ...i };
  // A badge vouches for a name. Under another name it could be used to impersonate, so it has to be asked for again.
  await q('UPDATE profiles SET name=$2,bio=$3,country=$4,locale=$5,interests=$6,show_presence=$7,read_receipts=$8,avatar_id=$9,occupation=$11,university=$12,private=$13,followers_public=$14,following_public=$15,timezone=$16,frame=$17,cover_id=$18,verified=CASE WHEN $10 THEN verified END WHERE user_id=$1',
    [me.id, n.name, n.bio, n.country, n.locale, n.interests, n.show_presence, n.read_receipts, n.avatar_id, n.name === me.name || me.role === 'admin', n.occupation, n.university, n.private, n.followers_public, n.following_public, n.timezone, n.frame, n.cover_id]);
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const PLAIN = (col: string) => `translate(lower(${col}),'áéíóúàèìòùâêîôûäëïöüãõñç','aeiouaeiouaeiouaeiouaonc')`;
const SAME_AGE = `(u.birthdate > current_date - interval '18 years') = $2`;
/** Finds people by name, username, bio, country or verified role, ignoring accents. With no text it is a directory, where adults and minors are not shown to each other. */
export async function findPeople(me: Me, o: { text: string; kind?: string; topic?: string }) {
  const words = plain(o.text).replace(/@/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6), first = words[0] ?? '';
  const browse = !words.length && !o.kind && !o.topic; // pure discovery: personalise and hide people already followed
  return q(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.country,p.avatar_id,p.verified,p.frame,(p.show_presence AND p.last_seen_at>now()-interval '2 minutes') AS online,p.user_id=$1 AS mine,
       cardinality(ARRAY(SELECT unnest(p.interests) INTERSECT SELECT unnest($7::text[]))) AS shared,
       (SELECT count(*)::int FROM follows WHERE followee_id=p.user_id) AS followers,
       EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id) AS followed
     FROM profiles p JOIN users u ON u.id=p.user_id
     WHERE u.status='active' AND ${words.length ? '$2::boolean IS NOT NULL' : `p.user_id<>$1 AND ${SAME_AGE}`}
       ${browse ? 'AND NOT EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id)' : ''}
       AND NOT EXISTS (SELECT 1 FROM unnest($3::text[]) AS w WHERE ${PLAIN(`p.handle||' '||p.name||' '||p.bio||' '||p.country||' '||COALESCE(p.verified->>'title','')`)} NOT LIKE '%'||w||'%')
       AND ($5::text IS NULL OR p.verified->>'kind'=$5) AND ($6::text IS NULL OR p.verified->>'topic'=$6 OR $6=ANY(p.interests))
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=p.user_id AND b.blocked_id=$1) OR (b.blocker_id=$1 AND b.blocked_id=p.user_id))
     ORDER BY p.handle=$4 DESC, ${PLAIN('p.name')} LIKE $4||'%' OR p.handle LIKE $4||'%' DESC, shared DESC, p.verified IS NOT NULL DESC, followers DESC, p.handle LIMIT 40`,
    [me.id, me.age < 18, words.map((w) => w.replace(/[\\%_]/g, '\\$&')), first.replace(/[\\%_]/g, '\\$&'), o.kind ?? null, o.topic ?? null, me.interests]);
}
export const suggestions = (me: Me) => q(
  `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.avatar_id,p.verified,p.frame,(p.show_presence AND p.last_seen_at>now()-interval '2 minutes') AS online,cardinality(ARRAY(SELECT unnest(p.interests) INTERSECT SELECT unnest($2::text[]))) AS shared
   FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id<>$1 AND u.status='active' AND (u.birthdate > current_date - interval '18 years') = $3
     AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.user_id)
     AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$1))
   ORDER BY shared DESC, (SELECT count(*) FROM follows WHERE followee_id=p.user_id) DESC LIMIT 5`, [me.id, me.interests, me.age < 18]);

/** Up to 6 people whose handle or name starts with `text`, for @-mention autocomplete: people you follow first,
 * yourself and blocks excluded, and kept within your own age bracket like the rest of discovery (minor protection). */
export const suggestMentions = (me: Me, text: string) => q(
  `SELECT p.handle,p.name,p.avatar_id,p.verified FROM profiles p JOIN users u ON u.id=p.user_id
   WHERE p.user_id<>$1 AND u.status='active' AND (u.birthdate > current_date - interval '18 years') = $3
     AND (p.handle ILIKE $2 OR p.name ILIKE $2)
     AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$1))
   ORDER BY EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.user_id AND NOT f.pending) DESC, length(p.handle), p.handle
   LIMIT 6`, [me.id, text.replace(/[%_\\]/g, '\\$&') + '%', me.age < 18]);

const DEBATE = DEBATE_TOPICS as string[];
/**
 * The "Académico" tab: the user's university and interests, the flashcard decks they have shared into
 * public communities, a few of their most-engaged debate/news posts, and an "Aporte Intelectual" index.
 * The index rewards real contribution — posts others save, decks others clone, comments others find
 * useful, debate participation and answers verified as the solution by someone else — never empty likes. A private account hides the lists from non-followers.
 */
export async function academicProfile(viewer: string, handle: string) {
  const u = await one<{ id: string; university: string; interests: string[]; private: boolean; mine: boolean; followed: boolean }>(
    `SELECT p.user_id AS id, p.university, p.interests, p.private, p.user_id=$1 AS mine,
       EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.user_id AND NOT f.pending) AS followed
     FROM profiles p JOIN users u ON u.id=p.user_id
     WHERE p.handle=$2 AND u.status<>'banned'
       AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker_id=p.user_id AND b.blocked_id=$1) OR (b.blocker_id=$1 AND b.blocked_id=p.user_id))`,
    [viewer, handle.toLowerCase()]);
  if (!u) throw new AppError(404, 'not_found');
  const locked = u.private && !u.mine && !u.followed;

  const decks = locked ? [] : await q(
    `SELECT d.id, d.title, c.slug, c.name AS community, (SELECT count(*)::int FROM flashcards f WHERE f.deck_id=d.id) AS cards
     FROM decks d JOIN communities c ON c.id=d.community_id
     WHERE d.owner_id=$1 AND NOT c.is_private ORDER BY d.created_at DESC LIMIT 12`, [u.id]);

  const rows = locked ? [] : await q<{ id: string }>(
    `SELECT p.id FROM posts p
     WHERE p.author_id=$2 AND p.topic = ANY($3) AND p.repost_of IS NULL AND (${VISIBLE})
     ORDER BY (SELECT count(*) FROM reactions r WHERE r.post_id=p.id) + (SELECT count(*) FROM comments cm WHERE cm.post_id=p.id AND cm.hidden_at IS NULL) DESC, p.created_at DESC
     LIMIT 3`, [viewer, u.id, DEBATE]);
  const debates = rows.length ? await hydrate(viewer, rows.map((r) => r.id)) : [];

  const [m] = await q<{ saves: number; clones: number; useful: number; debated: number; solutions: number }>(
    `SELECT
       (SELECT count(*)::int FROM bookmarks b JOIN posts p ON p.id=b.post_id WHERE p.author_id=$1 AND b.user_id<>$1) AS saves,
       (SELECT count(*)::int FROM decks d WHERE d.owner_id<>$1 AND d.source_deck_id IN (SELECT id FROM decks WHERE owner_id=$1)) AS clones,
       (SELECT count(*)::int FROM comments c WHERE c.author_id=$1 AND c.hidden_at IS NULL
          AND EXISTS (SELECT 1 FROM comment_likes cl WHERE cl.comment_id=c.id AND cl.user_id<>$1)) AS useful,
       (SELECT count(*)::int FROM posts p WHERE p.author_id=$1 AND p.topic = ANY($2) AND p.hidden_at IS NULL) AS debated,
       (SELECT count(*)::int FROM posts p JOIN comments c ON c.id=p.solution_id
          WHERE c.author_id=$1 AND c.hidden_at IS NULL AND p.hidden_at IS NULL AND p.author_id<>$1 AND p.solved_by IS DISTINCT FROM $1) AS solutions`,
    [u.id, DEBATE]);
  const contribution = { saves: m.saves, clones: m.clones, useful: m.useful, debates: m.debated, solutions: m.solutions, index: m.saves * 2 + m.clones * 3 + m.useful * 2 + m.debated + m.solutions * 5 };
  return { university: u.university, interests: u.interests, locked, decks, debates, contribution };
}
