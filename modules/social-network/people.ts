import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { notify } from './notifications';

export async function profile(viewer: string, handle: string) {
  const p = await one(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.country,p.occupation,p.university,p.interests,p.avatar_id,p.verified,u.created_at,p.user_id=$1 AS mine,
      (SELECT count(*)::int FROM follows WHERE followee_id=p.user_id) AS followers,(SELECT count(*)::int FROM follows WHERE follower_id=p.user_id) AS following,
      EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id) AS followed,
      EXISTS (SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=p.user_id) AS blocked
     FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.handle=$2 AND u.status<>'banned' AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id=p.user_id AND b.blocked_id=$1)`, [viewer, handle.toLowerCase()]);
  if (!p) throw new AppError(404, 'not_found');
  return p;
}
export async function follow(me: Me, id: string, on: boolean) {
  if (id === me.id) throw new AppError(400, 'own_profile');
  if (!on) return void (await q('DELETE FROM follows WHERE follower_id=$1 AND followee_id=$2', [me.id, id]));
  if (await one('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)', [me.id, id])) throw new AppError(403, 'blocked');
  const added = await q('INSERT INTO follows(follower_id,followee_id) SELECT $1,id FROM users WHERE id=$2 ON CONFLICT DO NOTHING RETURNING followee_id', [me.id, id]);
  if (added.length) await notify(id, me.id, 'follow', `/u/${me.handle}`);
}
/** The people who follow a user, or the people a user follows, newest first. Viewer-aware (follow state) and hides anyone in a block either way. */
export async function followList(me: Me, handle: string, rel: 'followers' | 'following') {
  const target = await one('SELECT user_id FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.handle=$1 AND u.status<>$3 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id=p.user_id AND b.blocked_id=$2)', [handle.toLowerCase(), me.id, 'banned']);
  if (!target) throw new AppError(404, 'not_found');
  const join = rel === 'followers' ? 'JOIN follows f ON f.follower_id=p.user_id AND f.followee_id=$2' : 'JOIN follows f ON f.followee_id=p.user_id AND f.follower_id=$2';
  return q(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.avatar_id,p.verified,p.user_id=$1 AS mine,
       EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id) AS followed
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
export async function updateProfile(me: Me, i: Partial<Pick<Me, 'name' | 'bio' | 'country' | 'occupation' | 'university' | 'locale' | 'interests' | 'show_presence' | 'read_receipts'>> & { avatar_id?: string | null }) {
  if (i.avatar_id && !(await one(`SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND kind='image' AND received=parts`, [i.avatar_id, me.id]))) throw new AppError(400, 'bad_media');
  const n = { ...me, ...i };
  // A badge vouches for a name. Under another name it could be used to impersonate, so it has to be asked for again.
  await q('UPDATE profiles SET name=$2,bio=$3,country=$4,locale=$5,interests=$6,show_presence=$7,read_receipts=$8,avatar_id=$9,occupation=$11,university=$12,verified=CASE WHEN $10 THEN verified END WHERE user_id=$1',
    [me.id, n.name, n.bio, n.country, n.locale, n.interests, n.show_presence, n.read_receipts, n.avatar_id, n.name === me.name || me.role === 'admin', n.occupation, n.university]);
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const PLAIN = (col: string) => `translate(lower(${col}),'áéíóúàèìòùâêîôûäëïöüãõñç','aeiouaeiouaeiouaeiouaonc')`;
const SAME_AGE = `(u.birthdate > current_date - interval '18 years') = $2`;
/** Finds people by name, username, bio, country or verified role, ignoring accents. With no text it is a directory, where adults and minors are not shown to each other. */
export async function findPeople(me: Me, o: { text: string; kind?: string; topic?: string }) {
  const words = plain(o.text).replace(/@/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6), first = words[0] ?? '';
  return q(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.country,p.avatar_id,p.verified,p.user_id=$1 AS mine,
       (SELECT count(*)::int FROM follows WHERE followee_id=p.user_id) AS followers,
       EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=p.user_id) AS followed
     FROM profiles p JOIN users u ON u.id=p.user_id
     WHERE u.status='active' AND ${words.length ? '$2::boolean IS NOT NULL' : `p.user_id<>$1 AND ${SAME_AGE}`}
       AND NOT EXISTS (SELECT 1 FROM unnest($3::text[]) AS w WHERE ${PLAIN(`p.handle||' '||p.name||' '||p.bio||' '||p.country||' '||COALESCE(p.verified->>'title','')`)} NOT LIKE '%'||w||'%')
       AND ($5::text IS NULL OR p.verified->>'kind'=$5) AND ($6::text IS NULL OR p.verified->>'topic'=$6 OR $6=ANY(p.interests))
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=p.user_id AND b.blocked_id=$1) OR (b.blocker_id=$1 AND b.blocked_id=p.user_id))
     ORDER BY p.handle=$4 DESC, ${PLAIN('p.name')} LIKE $4||'%' OR p.handle LIKE $4||'%' DESC, p.verified IS NOT NULL DESC, followers DESC, p.handle LIMIT 40`,
    [me.id, me.age < 18, words.map((w) => w.replace(/[\\%_]/g, '\\$&')), first.replace(/[\\%_]/g, '\\$&'), o.kind ?? null, o.topic ?? null]);
}
export const suggestions = (me: Me) => q(
  `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.avatar_id,p.verified,cardinality(ARRAY(SELECT unnest(p.interests) INTERSECT SELECT unnest($2::text[]))) AS shared
   FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id<>$1 AND u.status='active' AND (u.birthdate > current_date - interval '18 years') = $3
     AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.user_id)
     AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$1))
   ORDER BY shared DESC, (SELECT count(*) FROM follows WHERE followee_id=p.user_id) DESC LIMIT 5`, [me.id, me.interests, me.age < 18]);
