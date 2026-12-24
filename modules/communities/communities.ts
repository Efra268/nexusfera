import { one, q, toVector, tx } from '@nexusfera/database/client';
import { AppError, rateLimit } from '@nexusfera/security/guard';
import { emit, on } from '@nexusfera/core/event-system/bus';
import { embed } from '@nexusfera/integrations/embeddings';
import type { Me } from '../auth/auth';
import { notify } from '../social-network/notifications';

// Keep each community searchable by meaning, like posts. Runs after creation, never blocks it.
on('community.saved', async ({ id, text }) => {
  const e = await embed(text);
  await q('UPDATE communities SET embedding=$2::vector, embedding_model=$3 WHERE id=$1', [id, toVector(e.vector), e.model]);
});

const COLUMNS = `c.id,c.slug,c.name,c.description,c.topic,c.is_private,
  (SELECT count(*)::int FROM community_members m WHERE m.community_id=c.id AND m.role<>'pending') AS members,
  (SELECT role FROM community_members m WHERE m.community_id=c.id AND m.user_id=$1) AS my_role`;

export const listCommunities = (me: Me) => q(`SELECT ${COLUMNS} FROM communities c ORDER BY (SELECT 1 FROM community_members m WHERE m.community_id=c.id AND m.user_id=$1) NULLS LAST, members DESC, c.name LIMIT 100`, [me.id]);
export async function getCommunity(me: Me, slug: string) {
  const c = await one(`SELECT ${COLUMNS} FROM communities c WHERE c.slug=$2`, [me.id, slug]);
  if (!c) throw new AppError(404, 'not_found');
  return { ...c, can_read: !c.is_private || (!!c.my_role && c.my_role !== "pending") } as typeof c & { can_read: boolean };
}
export async function createCommunity(me: Me, i: { name: string; description: string; topic: string; isPrivate: boolean }) {
  await rateLimit(`community:${me.id}`, 5, 86400);
  const base = i.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'com';
  for (let n = 0; n < 6; n++) {
    const slug = n || base.length < 3 ? `${base}-${Math.random().toString(36).slice(2, 6)}` : base;
    try {
      const c = await tx(async (t) => {
        const [row] = await t('INSERT INTO communities(slug,name,description,topic,is_private,created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,slug', [slug, i.name, i.description, i.topic, i.isPrivate, me.id]);
        await t(`INSERT INTO community_members(community_id,user_id,role) VALUES ($1,$2,'owner')`, [row.id, me.id]);
        return row as { id: string; slug: string };
      });
      await emit('community.saved', { id: c.id, text: `${i.name} ${i.description} ${i.topic}` });
      return c.slug;
    } catch (e: any) { if (e.code !== '23505') throw e; }
  }
  throw new AppError(409, 'name_taken');
}
export async function joinCommunity(me: Me, slug: string) {
  const c = await getCommunity(me, slug);
  if (c.my_role) return c.my_role as string;
  const role = c.is_private ? 'pending' : 'member';
  await q('INSERT INTO community_members(community_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [c.id, me.id, role]);
  if (c.is_private)
    for (const m of await q(`SELECT user_id FROM community_members WHERE community_id=$1 AND role IN ('owner','moderator')`, [c.id])) await notify(m.user_id, me.id, 'community_request', `/c/${slug}`);
  return role;
}
export async function leaveCommunity(me: Me, slug: string) {
  const c = await getCommunity(me, slug);
  if (c.my_role === 'owner') throw new AppError(400, 'owner_cannot_leave');
  await q('DELETE FROM community_members WHERE community_id=$1 AND user_id=$2', [c.id, me.id]);
}
export async function communityMembers(me: Me, slug: string) {
  const c = await getCommunity(me, slug);
  if (!c.can_read) throw new AppError(403, 'join_first');
  const staff = ['owner', 'moderator'].includes(c.my_role);
  return q(`SELECT p.user_id AS id,p.handle,p.name,p.avatar_id,p.verified,m.role FROM community_members m JOIN profiles p ON p.user_id=m.user_id WHERE m.community_id=$1 ${staff ? '' : `AND m.role<>'pending'`}
    ORDER BY array_position(ARRAY['pending','owner','moderator','member'],m.role), p.handle LIMIT 200`, [c.id]);
}
/** role=null removes the person. Owners manage everyone; moderators only accept or remove ordinary members. */
export async function setMember(me: Me, slug: string, userId: string, role: 'member' | 'moderator' | null) {
  const c = await getCommunity(me, slug);
  const target = await one('SELECT role FROM community_members WHERE community_id=$1 AND user_id=$2', [c.id, userId]);
  if (!target) throw new AppError(404, 'not_found');
  const allowed = c.my_role === 'owner' ? target.role !== 'owner' : c.my_role === 'moderator' && ['pending', 'member'].includes(target.role) && role !== 'moderator';
  if (!allowed) throw new AppError(403, 'forbidden');
  if (!role) return void (await q('DELETE FROM community_members WHERE community_id=$1 AND user_id=$2', [c.id, userId]));
  await q('UPDATE community_members SET role=$3 WHERE community_id=$1 AND user_id=$2', [c.id, userId, role]);
  if (target.role === 'pending') await notify(userId, me.id, 'community_accepted', `/c/${slug}`);
}
