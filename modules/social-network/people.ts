import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { notify } from './notifications';

export async function profile(viewer: string, handle: string) {
  const p = await one(
    `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.country,p.interests,p.avatar_id,p.verified,u.created_at,p.user_id=$1 AS mine,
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
export async function block(me: Me, id: string, on: boolean) {
  if (id === me.id) throw new AppError(400, 'own_profile');
  if (!on) return void (await q('DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2', [me.id, id]));
  await q('INSERT INTO blocks(blocker_id,blocked_id) SELECT $1,id FROM users WHERE id=$2 ON CONFLICT DO NOTHING', [me.id, id]);
  await q('DELETE FROM follows WHERE (follower_id=$1 AND followee_id=$2) OR (follower_id=$2 AND followee_id=$1)', [me.id, id]);
}
export async function updateProfile(me: Me, i: Partial<Pick<Me, 'name' | 'bio' | 'country' | 'locale' | 'interests' | 'show_presence' | 'read_receipts'>> & { avatar_id?: string | null }) {
  if (i.avatar_id && !(await one(`SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND kind='image' AND received=parts`, [i.avatar_id, me.id]))) throw new AppError(400, 'bad_media');
  const n = { ...me, ...i };
  // A badge vouches for a name. Under another name it could be used to impersonate, so it has to be asked for again.
  await q('UPDATE profiles SET name=$2,bio=$3,country=$4,locale=$5,interests=$6,show_presence=$7,read_receipts=$8,avatar_id=$9,verified=CASE WHEN $10 THEN verified END WHERE user_id=$1',
    [me.id, n.name, n.bio, n.country, n.locale, n.interests, n.show_presence, n.read_receipts, n.avatar_id, n.name === me.name || me.role === 'admin']);
}
export const suggestions = (me: Me) => q(
  `SELECT p.user_id AS id,p.handle,p.name,p.bio,p.avatar_id,p.verified,cardinality(ARRAY(SELECT unnest(p.interests) INTERSECT SELECT unnest($2::text[]))) AS shared
   FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id<>$1 AND u.status='active'
     AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.followee_id=p.user_id)
     AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$1))
   ORDER BY shared DESC, (SELECT count(*) FROM follows WHERE followee_id=p.user_id) DESC LIMIT 5`, [me.id, me.interests]);
