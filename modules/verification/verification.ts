import { one, q, tx } from '@nexusfera/database/client';
import { AppError, audit, rateLimit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { notify } from '../social-network/notifications';

/** founder: runs or founded an organisation. official: holds public or diplomatic office. candidate: seeks office, and must never look like holding it. */
export const KINDS = ['founder', 'expert', 'creator', 'media', 'official', 'candidate'] as const;
export type Kind = (typeof KINDS)[number];
export type Verified = { kind: Kind; topic: string | null; title: string; since: string };
export type Claim = { kind: Kind; topic?: string | null; title: string };
const BY_TOPIC: Kind[] = ['expert', 'creator'];

function badge(c: Claim): Verified {
  if (BY_TOPIC.includes(c.kind) && !c.topic) throw new AppError(400, 'topic_required');
  return { kind: c.kind, topic: BY_TOPIC.includes(c.kind) ? c.topic! : null, title: c.title, since: new Date().toISOString() };
}
export const myVerification = async (me: Me) => ({
  verified: (await one('SELECT verified FROM profiles WHERE user_id=$1', [me.id]))!.verified as Verified | null,
  request: await one('SELECT kind,topic,title,status,note,created_at FROM verification_requests WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [me.id]) ?? null,
});
export async function requestVerification(me: Me, c: Claim & { proof: string }) {
  if (me.age < 18) throw new AppError(403, 'verification_adults');
  await rateLimit(`verification:${me.id}`, 5, 86400);
  const b = badge(c);
  const r = await q('INSERT INTO verification_requests(user_id,kind,topic,title,proof) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id', [me.id, b.kind, b.topic, b.title, c.proof]);
  if (!r.length) throw new AppError(409, 'verification_open');
  for (const a of await q(`SELECT id FROM users WHERE role='admin' AND status='active'`)) await notify(a.id, me.id, 'verification_request', '/admin');
}
export const openRequests = () => q(
  `SELECT r.id,r.kind,r.topic,r.title,r.proof,r.created_at,p.handle,p.name,p.avatar_id,p.verified,p.country,u.created_at AS joined
   FROM verification_requests r JOIN profiles p ON p.user_id=r.user_id JOIN users u ON u.id=r.user_id WHERE r.status='open' ORDER BY r.created_at LIMIT 100`);

/** A person decides every request. The administrator may correct the public title before approving. */
export async function resolveRequest(admin: Me, id: string, approve: boolean, note: string, title?: string) {
  if (!approve && !note) throw new AppError(400, 'note_required');
  const r = await tx(async (t) => {
    const [r] = await t(`UPDATE verification_requests SET status=$2,note=$3,resolved_at=now(),resolved_by=$4 WHERE id=$1 AND status='open' RETURNING user_id,kind,topic,title`, [id, approve ? 'approved' : 'rejected', note, admin.id]);
    if (!r) throw new AppError(404, 'not_found');
    if (approve) await t('UPDATE profiles SET verified=$2 WHERE user_id=$1', [r.user_id, JSON.stringify(badge({ kind: r.kind, topic: r.topic, title: title || r.title }))]);
    return r;
  });
  await notify(r.user_id, null, approve ? 'verified' : 'verification_rejected', '/settings');
  await audit(approve ? 'verification.approved' : 'verification.rejected', { userId: admin.id, severity: 'warning', detail: { target: r.user_id, kind: r.kind } });
}
/** Grants, changes or withdraws (null) a badge directly. */
export async function setVerified(admin: Me, userId: string, c: Claim | null) {
  const r = await q('UPDATE profiles SET verified=$2 WHERE user_id=$1 RETURNING user_id', [userId, c && JSON.stringify(badge(c))]);
  if (!r.length) throw new AppError(404, 'not_found');
  if (c) await notify(userId, null, 'verified', '/settings');
  await audit(c ? 'verification.granted' : 'verification.removed', { userId: admin.id, severity: 'warning', detail: { target: userId, kind: c?.kind ?? '' } });
}
