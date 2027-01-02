import { one, q, tx } from '@nexusfera/database/client';
import { enqueue, scheduleDrain } from '@nexusfera/core/jobs/queue';
import { AppError, audit, rateLimit } from '@nexusfera/security/guard';
import { ageOn, type Me } from '../auth/auth';
import { reviewMessage } from '../safety/safety';
import { validateSticker } from '../social-network/stickers';
import { spendAi } from '../ai/quota';
import { NEXUSIA_ID, mentionsNexus } from '../ai/nexusia';

/** Publishes the public key used for end-to-end chats. Adults only; a minor's chats are always readable for safety review. */
export async function setPublicKey(me: Me, publicKey: string) {
  if (me.age < ADULT) throw new AppError(403, 'age_protection');
  await q('UPDATE profiles SET public_key=$2 WHERE user_id=$1', [me.id, publicKey]);
}

const ADULT = 18;
type Person = { id: string; age: number; status: string };
async function people(ids: string[]): Promise<Person[]> {
  const rows = await q('SELECT id, birthdate, status FROM users WHERE id=ANY($1::uuid[])', [ids]);
  if (rows.length !== ids.length) throw new AppError(404, 'not_found');
  return rows.map((r) => ({ id: r.id, status: r.status, age: ageOn(r.birthdate) }));
}
/** Adults and minors never share a private conversation; groups are checked member by member. */
async function assertContact(me: Me, ids: string[]) {
  const others = await people(ids);
  if (others.some((o) => o.status !== 'active')) throw new AppError(403, 'cannot_message');
  if (new Set([me.age >= ADULT, ...others.map((o) => o.age >= ADULT)]).size > 1) {
    await audit('safety.contact_blocked', { userId: me.id, severity: 'warning' });
    throw new AppError(403, 'age_protection');
  }
  const blocked = await one('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=ANY($2::uuid[])) OR (blocked_id=$1 AND blocker_id=ANY($2::uuid[]))', [me.id, ids]);
  if (blocked) throw new AppError(403, 'cannot_message');
}
export async function startConversation(me: Me, i: { kind: 'direct' | 'group' | 'channel'; title: string; members: string[] }) {
  await rateLimit(`conversation:${me.id}`, 30, 3600);
  const others = [...new Set(i.members)].filter((m) => m !== me.id);
  if (i.kind === 'direct') {
    if (others.length !== 1) throw new AppError(400, 'pick_one_person');
    await assertContact(me, others);
    const key = [me.id, others[0]].sort().join(':');
    return tx(async (t) => {
      const [c] = await t(`INSERT INTO conversations(kind,direct_key,created_by) VALUES ('direct',$1,$2) ON CONFLICT (direct_key) DO UPDATE SET direct_key=$1 RETURNING id`, [key, me.id]);
      await t('INSERT INTO conversation_members(conversation_id,user_id) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING', [c.id, [me.id, ...others]]);
      return c.id as string;
    });
  }
  if (!i.title.trim()) throw new AppError(400, 'title_required');
  if (i.kind === 'group') {
    if (!others.length || others.length > 100) throw new AppError(400, 'pick_people');
    await assertContact(me, others);
  } else if (me.age < ADULT) throw new AppError(403, 'age_protection'); // public broadcasting under one's own name is for adults
  return tx(async (t) => {
    const [c] = await t('INSERT INTO conversations(kind,title,created_by) VALUES ($1,$2,$3) RETURNING id', [i.kind, i.title.trim(), me.id]);
    await t(`INSERT INTO conversation_members(conversation_id,user_id,role) VALUES ($1,$2,'owner')`, [c.id, me.id]);
    if (i.kind === 'group') await t('INSERT INTO conversation_members(conversation_id,user_id) SELECT $1,unnest($2::uuid[])', [c.id, others]);
    return c.id as string;
  });
}
export const listConversations = (me: Me) => q(
  `SELECT c.id,c.kind,c.title,c.last_message_at,
     (SELECT json_build_object('id',p.user_id,'handle',p.handle,'name',p.name,'avatar_id',p.avatar_id,'verified',p.verified) FROM conversation_members o JOIN profiles p ON p.user_id=o.user_id WHERE c.kind='direct' AND o.conversation_id=c.id AND o.user_id<>$1 LIMIT 1) AS other,
     (SELECT CASE WHEN m.body='' THEN '📷' ELSE left(m.body,90) END FROM messages m WHERE m.conversation_id=c.id AND m.created_at>=cm.joined_at ORDER BY m.created_at DESC LIMIT 1) AS preview,
     (SELECT count(*)::int FROM messages m WHERE m.conversation_id=c.id AND m.created_at>cm.last_read_at AND m.sender_id IS DISTINCT FROM $1) AS unread
   FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.user_id=$1 ORDER BY c.last_message_at DESC LIMIT 100`, [me.id]);

export const listChannels = (me: Me) => q(
  `SELECT c.id,c.title,(SELECT count(*)::int FROM conversation_members m WHERE m.conversation_id=c.id) AS members,
     EXISTS (SELECT 1 FROM conversation_members m WHERE m.conversation_id=c.id AND m.user_id=$1) AS joined
   FROM conversations c WHERE c.kind='channel' ORDER BY members DESC, c.title LIMIT 50`, [me.id]);

const MAX_GROUP = 101;
/** Adds people to an existing group. Only its owner can, or any member once no owner is left. */
export async function addMembers(me: Me, id: string, ids: string[]) {
  await rateLimit(`group-add:${me.id}`, 30, 3600);
  const c = await membership(me, id);
  if (c.kind !== 'group') throw new AppError(404, 'not_found');
  if (c.role !== 'owner' && (await one(`SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND role='owner'`, [id]))) throw new AppError(403, 'forbidden');
  const before = (await q('SELECT user_id FROM conversation_members WHERE conversation_id=$1', [id])).map((r) => r.user_id as string);
  const added = [...new Set(ids)].filter((x) => !before.includes(x));
  if (!added.length) throw new AppError(400, 'pick_people');
  await assertContact(me, added);
  // The newcomer must also fit everyone already inside: same side of 18 and no block either way.
  if (new Set((await people([...before, ...added])).map((p) => p.age >= ADULT)).size > 1) {
    await audit('safety.contact_blocked', { userId: me.id, severity: 'warning' });
    throw new AppError(403, 'age_protection');
  }
  if (await one('SELECT 1 FROM blocks WHERE (blocker_id=ANY($1::uuid[]) AND blocked_id=ANY($2::uuid[])) OR (blocked_id=ANY($1::uuid[]) AND blocker_id=ANY($2::uuid[]))', [before, added])) throw new AppError(403, 'cannot_message');
  const count = await tx(async (t) => {
    await t('SELECT id FROM conversations WHERE id=$1 FOR UPDATE', [id]); // two additions at once still respect the limit
    const inside = (await t('SELECT user_id FROM conversation_members WHERE conversation_id=$1', [id])).length;
    if (inside + added.length > MAX_GROUP) throw new AppError(400, 'pick_people');
    return (await t('INSERT INTO conversation_members(conversation_id,user_id,joined_at,last_read_at) SELECT $1,unnest($2::uuid[]),clock_timestamp(),clock_timestamp() ON CONFLICT DO NOTHING RETURNING user_id', [id, added])).length;
  });
  await audit('group.members_added', { userId: me.id, detail: { conversation: id, count } });
  return { added: count };
}
export async function joinChannel(me: Me, id: string) {
  const ok = await q(`INSERT INTO conversation_members(conversation_id,user_id) SELECT id,$2 FROM conversations WHERE id=$1 AND kind='channel' ON CONFLICT DO NOTHING RETURNING user_id`, [id, me.id]);
  if (!ok.length && !(await one('SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2', [id, me.id]))) throw new AppError(404, 'not_found');
}
export async function leaveConversation(me: Me, id: string) {
  await q('DELETE FROM conversation_members WHERE conversation_id=$1 AND user_id=$2', [id, me.id]);
}
async function membership(me: Me, id: string) {
  const c = await one('SELECT c.id,c.kind,c.title,m.role,m.joined_at FROM conversations c JOIN conversation_members m ON m.conversation_id=c.id WHERE c.id=$1 AND m.user_id=$2', [id, me.id]);
  if (!c) throw new AppError(404, 'not_found');
  return c;
}
/** Newest page, or only what arrived after `after`. Opening the conversation marks it as read. */
export async function openConversation(me: Me, id: string, after?: string) {
  const c = await membership(me, id);
  const messages = (await q(
    `SELECT m.id,m.body,m.media_id,md.kind AS media_kind,md.transcript AS media_transcript,m.sticker,m.encrypted,m.ai,m.created_at,m.sender_id=$2 AS mine,p.handle,p.name,p.avatar_id,p.verified FROM messages m LEFT JOIN profiles p ON p.user_id=m.sender_id LEFT JOIN media md ON md.id=m.media_id
     WHERE m.conversation_id=$1 AND m.created_at > $3 AND m.created_at >= $4 ORDER BY m.created_at DESC LIMIT 100`, [id, me.id, after ?? '-infinity', c.joined_at])).reverse();
  await q('UPDATE conversation_members SET last_read_at=clock_timestamp() WHERE conversation_id=$1 AND user_id=$2', [id, me.id]);
  // In channels the member list is private. Presence and receipts respect each person's setting, and work both ways.
  const members = c.kind === 'channel' ? [] : await q(
    `SELECT p.user_id AS id,p.handle,p.name,p.avatar_id,p.verified,p.public_key,
       CASE WHEN p.read_receipts AND $3 THEN m.last_read_at END AS read_at,
       (p.show_presence AND $4 AND p.last_seen_at>now()-interval '2 minutes') AS online,
       (u.birthdate <= current_date - interval '18 years') AS adult
     FROM conversation_members m JOIN profiles p ON p.user_id=m.user_id JOIN users u ON u.id=p.user_id WHERE m.conversation_id=$1 AND m.user_id<>$2`, [id, me.id, me.read_receipts, me.show_presence]);
  const pinned = await q('SELECT m.id,m.body,m.media_id,m.encrypted,m.created_at,p.name FROM messages m LEFT JOIN profiles p ON p.user_id=m.sender_id WHERE m.conversation_id=$1 AND m.pinned_at IS NOT NULL AND m.created_at >= $2 ORDER BY m.pinned_at DESC', [id, c.joined_at]);
  // End-to-end is offered only for a direct chat between two adults who have both published a key.
  const e2e = c.kind === 'direct' && me.age >= ADULT && !!me.public_key && members.length === 1 && !!members[0].public_key && members[0].adult;
  return { ...c, can_write: c.kind !== 'channel' || c.role === 'owner', e2e, my_key: me.public_key, messages, members, pinned };
}
export const MAX_PINS = 3;
/** Anyone in a chat or group can pin for everyone; in a channel, only its owner. */
export async function pinMessage(me: Me, id: string, on: boolean) {
  const m = await one('SELECT conversation_id FROM messages WHERE id=$1', [id]);
  if (!m) throw new AppError(404, 'not_found');
  const c = await membership(me, m.conversation_id);
  if (await one('SELECT 1 FROM messages x WHERE x.id=$1 AND x.created_at<$2', [id, c.joined_at])) throw new AppError(404, 'not_found');
  if (c.kind === 'channel' && c.role !== 'owner') throw new AppError(403, 'read_only');
  if (!on) return void (await q('UPDATE messages SET pinned_at=NULL,pinned_by=NULL WHERE id=$1', [id]));
  await tx(async (t) => {
    await t('SELECT id FROM conversations WHERE id=$1 FOR UPDATE', [c.id]); // two people pinning at once still respect the limit
    if ((await t('SELECT id FROM messages WHERE conversation_id=$1 AND pinned_at IS NOT NULL AND id<>$2', [c.id, id])).length >= MAX_PINS) throw new AppError(409, 'pin_limit');
    await t('UPDATE messages SET pinned_at=COALESCE(pinned_at,now()),pinned_by=$2 WHERE id=$1', [id, me.id]);
  });
}
export async function sendMessage(me: Me, id: string, body: string, mediaId?: string, encrypted = false, sticker?: string) {
  await rateLimit(`message:${me.id}`, 60, 60);
  const c = await membership(me, id);
  const sticky = sticker ? await validateSticker(me, sticker) : null;
  if (!body && !mediaId && !sticky) throw new AppError(400, 'empty_message');
  if (sticky && encrypted) throw new AppError(403, 'cannot_encrypt'); // a sticker is not encrypted
  if (c.kind === 'channel' && c.role !== 'owner') throw new AppError(403, 'read_only');
  const others = c.kind === 'channel' ? [] : (await q('SELECT user_id FROM conversation_members WHERE conversation_id=$1 AND user_id<>$2', [id, me.id])).map((r) => r.user_id);
  // Checked on every message: people turn 18, block each other or get suspended after a chat begins.
  if (c.kind === 'direct') await assertContact(me, others);
  const minor = me.age < ADULT;
  if (encrypted) {
    // Ciphertext the server cannot read: allowed only adult-to-adult and in a direct chat, and media cannot be encrypted yet.
    const peers = c.kind === 'direct' ? await people(others) : [];
    if (minor || c.kind !== 'direct' || mediaId || !peers.every((o) => o.age >= ADULT)) throw new AppError(403, 'cannot_encrypt');
  }
  if (mediaId) {
    if (minor) throw new AppError(403, 'media_restricted');
    if (!(await one('SELECT 1 FROM media WHERE id=$1 AND owner_id=$2 AND received=parts', [mediaId, me.id]))) throw new AppError(400, 'bad_media');
  }
  const m = await tx(async (t) => {
    const [m] = await t('INSERT INTO messages(conversation_id,sender_id,body,media_id,encrypted,sticker) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,created_at', [id, me.id, body, mediaId ?? null, encrypted, sticky]);
    await t('UPDATE conversations SET last_message_at=$2 WHERE id=$1', [id, m.created_at]);
    return m;
  });
  // Encrypted adult-to-adult text is unreadable here and carries no minor, so there is nothing to review.
  if (!encrypted && body) await reviewMessage(id, m.id, me.id, body, minor);
  // Content-free push to each recipient: never the text (E2EE-safe), only that something arrived.
  for (const uid of others) await enqueue('push.flush', { userId: uid }, { dedupe: `push:${uid}`, runAt: Date.now() + 20_000 });
  if (others.length) scheduleDrain();
  // @NexusIA in a group or channel (never a direct chat, never encrypted): the invoker spends their
  // own 6h quota, then a job posts the answer. Out of quota or busy → the message stands, no reply.
  if (me.id !== NEXUSIA_ID && !encrypted && body && (c.kind === 'group' || c.kind === 'channel') && mentionsNexus(body)) {
    try { await spendAi(me); await enqueue('nexusia.reply', { kind: 'conversation', conversationId: id, invokerId: me.id, text: body }); scheduleDrain(); } catch { /* over quota or busy: no AI reply */ }
  }
  return { ...m, encrypted, sticker: sticky };
}
/** Insert an answer from the NexusIA system account into a group/channel (server-only; used by the
 *  @NexusIA job). Marked ai=true so it is labelled and never triggers another AI reply. Encrypted
 *  chats are never passed here, so the server only ever writes AI text where it may already read. */
export async function addAiMessage(conversationId: string, body: string): Promise<string | null> {
  if (!body.trim()) return null;
  const c = await one<{ kind: string }>(`SELECT kind FROM conversations WHERE id=$1`, [conversationId]);
  if (!c) return null;
  const m = await tx(async (t) => {
    const [m] = await t('INSERT INTO messages(conversation_id,sender_id,body,ai) VALUES ($1,$2,$3,true) RETURNING id,created_at', [conversationId, NEXUSIA_ID, body.slice(0, 8000)]);
    await t('UPDATE conversations SET last_message_at=$2 WHERE id=$1', [conversationId, m.created_at]);
    return m;
  });
  const others = c.kind === 'channel' ? [] : (await q('SELECT user_id FROM conversation_members WHERE conversation_id=$1 AND user_id<>$2', [conversationId, NEXUSIA_ID])).map((r) => r.user_id);
  for (const uid of others) await enqueue('push.flush', { userId: uid }, { dedupe: `push:${uid}`, runAt: Date.now() + 20_000 });
  if (others.length) scheduleDrain();
  return m.id as string;
}
/** The recent, non-encrypted, human messages of a group/channel, as reference text for @NexusIA.
 *  Encrypted messages are never included; only groups/channels reach here (direct chats are excluded
 *  at the call site), and the invoker is a member, so this is content they can already read. */
export async function conversationContext(conversationId: string): Promise<string> {
  const rows = await q<{ body: string; encrypted: boolean; handle: string | null }>(
    `SELECT m.body, m.encrypted, p.handle FROM messages m LEFT JOIN profiles p ON p.user_id=m.sender_id
     WHERE m.conversation_id=$1 AND m.ai=false ORDER BY m.created_at DESC LIMIT 40`, [conversationId]);
  return rows.reverse().filter((r) => !r.encrypted && r.body).map((r) => `@${r.handle ?? 'user'}: ${r.body}`).join('\n');
}
