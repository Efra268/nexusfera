import { one, q, tx } from '@nexusfera/database/client';
import { emit, on } from '@nexusfera/core/event-system/bus';
import { AppError, audit, rateLimit } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { notify } from '../social-network/notifications';

/**
 * Rules look for CONDUCT (luring, exploitation, threats), never for topics or opinions.
 * A match only opens a case for a human; nothing is removed automatically.
 */
const CONDUCT: { flag: string; group: 'grooming' | 'critical'; re: RegExp }[] = [
  { flag: 'secrecy', group: 'grooming', re: /no (se )?lo (digas|cuentes)|(que sea|es) nuestro secreto|don'?t tell (your|anyone)|our (little )?secret|ne (le )?dis (rien )?a (tes|personne)|notre secret/ },
  { flag: 'photo_request', group: 'grooming', re: /(manda|envia|pasa)me (una |unas )?fotos?|send (me )?(a |some )?(pics?|photos?|nudes?)|envoie[- ]moi (une |des )?photos?/ },
  { flag: 'meet_alone', group: 'grooming', re: /(vernos|quedar|ven) (a )?solos?|meet (up )?(alone|in private)|se voir seuls?/ },
  { flag: 'age_probe', group: 'grooming', re: /cuantos anos tienes|how old are you|quel age as[- ]tu|t'?as quel age/ },
  { flag: 'parents_absent', group: 'grooming', re: /(estas sol[oa]|tus padres (no )?estan)|are your parents (home|there)|are you home alone|tes parents sont/ },
  { flag: 'move_platform', group: 'grooming', re: /(pasa(me)?|dame) tu (whatsapp|telegram|snap|numero)|(whats|what is) your (snap|number|whatsapp)|ton (snap|numero)/ },
  { flag: 'gift_bait', group: 'grooming', re: /te (compro|regalo|pago)|i('| wi)ll (buy|pay) you|je t'?(achete|paie)/ },
  { flag: 'minor_sexual', group: 'critical', re: /(porno(grafia)?|sexo|desnud[oa]s?|nudes?|sex|porn) (infantil|con (menores|ninos|ninas)|de (menores|ninos|ninas)|with (minors?|kids|children)|of (minors?|kids|children))|child porn|pedopornograph/ },
  { flag: 'threat', group: 'critical', re: /te voy a matar|i('m going to| will|'ll) kill you|je vais te tuer/ },
];
export function conductFlags(text: string) {
  const t = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’]/g, "'");
  const hits = CONDUCT.filter((c) => c.re.test(t));
  return { critical: hits.filter((h) => h.group === 'critical').map((h) => h.flag), grooming: hits.filter((h) => h.group === 'grooming').map((h) => h.flag) };
}
/** Public text: only critical conduct opens a case. */
export async function reviewPublic(kind: 'post' | 'comment', id: string, userId: string, text: string) {
  const f = conductFlags(text);
  if (f.critical.length) await emit('content.flagged', { kind, id, userId, text, flags: f.critical, priority: 90 });
}
/** Private text: with a minor present, two different luring signals within the last 30 messages open a case. */
export async function reviewMessage(conversationId: string, messageId: string, senderId: string, text: string, minorPresent: boolean) {
  const f = conductFlags(text);
  if (f.critical.length) return emit('content.flagged', { kind: 'message', id: messageId, userId: senderId, text, flags: f.critical, priority: 95 });
  if (!minorPresent || !f.grooming.length) return;
  const recent = await q('SELECT body FROM messages WHERE conversation_id=$1 AND sender_id=$2 ORDER BY created_at DESC LIMIT 30', [conversationId, senderId]);
  const flags = [...new Set(recent.flatMap((m) => conductFlags(m.body).grooming))];
  if (flags.length >= 2) await emit('content.flagged', { kind: 'message', id: messageId, userId: senderId, text: recent.map((m) => m.body).reverse().join('\n').slice(-4000), flags, priority: 100 });
}
on('content.flagged', async (e) => {
  const dup = await one(`SELECT 1 FROM reports WHERE reporter_id IS NULL AND target_user_id=$1 AND target_kind=$2 AND status='open' AND created_at>now()-interval '1 day'`, [e.userId, e.kind]);
  if (dup) return;
  await q(`INSERT INTO reports(target_kind,target_id,target_user_id,reason,details,evidence,priority) VALUES ($1,$2,$3,'safety_rule',$4,$5,$6)`, [e.kind, e.id, e.userId, e.flags.join(', '), e.text.slice(0, 4000), e.priority]);
  await audit('safety.flagged', { userId: e.userId, severity: e.priority >= 90 ? 'critical' : 'warning', detail: { kind: e.kind, flags: e.flags } });
});

export const REASONS = ['child_safety', 'violence', 'harassment', 'sexual_content', 'self_harm', 'spam', 'impersonation', 'other'] as const;
export async function report(me: Me, i: { kind: 'post' | 'comment' | 'message' | 'user'; id: string; reason: string; details: string }) {
  await rateLimit(`report:${me.id}`, 30, 3600);
  const sql = {
    post: 'SELECT author_id AS uid, body FROM posts WHERE id=$1',
    comment: 'SELECT author_id AS uid, body FROM comments WHERE id=$1',
    user: `SELECT user_id AS uid, name||' @'||handle||' '||bio AS body FROM profiles WHERE user_id=$1`,
    message: 'SELECT m.sender_id AS uid, m.body FROM messages m JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=$2 AND m.created_at>=cm.joined_at WHERE m.id=$1',
  }[i.kind];
  const t = await one(sql, i.kind === 'message' ? [i.id, me.id] : [i.id]);
  if (!t) throw new AppError(404, 'not_found');
  if (t.uid === me.id) throw new AppError(400, 'own_content');
  const priority = i.reason === 'child_safety' ? 100 : ['violence', 'self_harm'].includes(i.reason) ? 80 : ['sexual_content', 'harassment'].includes(i.reason) ? 50 : 10;
  await q('INSERT INTO reports(reporter_id,target_kind,target_id,target_user_id,reason,details,evidence,priority) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [me.id, i.kind, i.id, t.uid, i.reason, i.details, String(t.body).slice(0, 4000), priority]);
}
export const queue = (status: string) => q(
  `SELECT r.*, p.handle AS target_handle, p.name AS target_name, u.status AS target_status, u.role AS target_role, rp.handle AS reporter_handle,
     (SELECT count(*)::int FROM moderation_actions a WHERE a.target_user_id=r.target_user_id AND a.action IN ('hide_content','suspend','ban')) AS prior_actions
   FROM reports r LEFT JOIN profiles p ON p.user_id=r.target_user_id LEFT JOIN users u ON u.id=r.target_user_id LEFT JOIN profiles rp ON rp.user_id=r.reporter_id
   WHERE r.status=$1 ORDER BY r.priority DESC, r.created_at LIMIT 100`, [status]);

async function sanction(t: typeof q, mod: Me, targetId: string, action: 'suspend' | 'ban' | 'reinstate', days: number) {
  const [u] = await t('SELECT role FROM users WHERE id=$1 FOR UPDATE', [targetId]);
  if (!u) throw new AppError(404, 'not_found');
  if (targetId === mod.id || (u.role !== 'user' && mod.role !== 'admin')) throw new AppError(403, 'forbidden');
  if (action === 'suspend') await t(`UPDATE users SET status='suspended', suspended_until=now()+make_interval(days=>$2) WHERE id=$1`, [targetId, days]);
  if (action === 'ban') await t(`UPDATE users SET status='banned', suspended_until=NULL WHERE id=$1`, [targetId]);
  if (action === 'reinstate') await t(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1`, [targetId]);
}
export async function resolveReport(mod: Me, id: string, action: 'dismiss' | 'hide_content' | 'suspend' | 'ban', note: string, days: number) {
  if (action !== 'dismiss' && !note.trim()) throw new AppError(400, 'note_required');
  const r = await tx(async (t) => {
    const [r] = await t(`SELECT * FROM reports WHERE id=$1 AND status='open' FOR UPDATE`, [id]);
    if (!r) throw new AppError(404, 'not_found');
    if (action !== 'dismiss') {
      if (r.target_kind === 'post') await t('UPDATE posts SET hidden_at=now() WHERE id=$1', [r.target_id]);
      else if (r.target_kind === 'comment') await t('UPDATE comments SET hidden_at=now() WHERE id=$1', [r.target_id]);
      else if (action === 'hide_content') throw new AppError(400, 'nothing_to_hide');
    }
    if (action === 'suspend' || action === 'ban') await sanction(t as any, mod, r.target_user_id, action, days);
    await t('UPDATE reports SET status=$2, resolved_at=now() WHERE id=$1', [id, action === 'dismiss' ? 'dismissed' : 'actioned']);
    await t('INSERT INTO moderation_actions(moderator_id,target_user_id,report_id,action,note) VALUES ($1,$2,$3,$4,$5)', [mod.id, r.target_user_id, id, action, note]);
    return r;
  });
  if (action !== 'dismiss' && r.target_user_id) await notify(r.target_user_id, null, 'moderation', '/settings');
  await audit(`moderation.${action}`, { userId: mod.id, detail: { report: id, target: r.target_user_id } });
}
export async function sanctionUser(mod: Me, targetId: string, action: 'suspend' | 'ban' | 'reinstate', note: string, days: number) {
  if (!note.trim()) throw new AppError(400, 'note_required');
  await tx(async (t) => {
    await sanction(t as any, mod, targetId, action, days);
    await t('INSERT INTO moderation_actions(moderator_id,target_user_id,action,note) VALUES ($1,$2,$3,$4)', [mod.id, targetId, action, note]);
  });
  await audit(`moderation.${action}`, { userId: mod.id, detail: { target: targetId } });
}
export const myStanding = async (me: Me) => ({
  actions: await q(`SELECT action, note, created_at FROM moderation_actions WHERE target_user_id=$1 AND action<>'dismiss' ORDER BY created_at DESC LIMIT 20`, [me.id]),
  appeals: await q('SELECT id, body, status, created_at FROM appeals WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10', [me.id]),
});
export async function appeal(me: Me, body: string) {
  await rateLimit(`appeal:${me.id}`, 3, 86400);
  if (await one(`SELECT 1 FROM appeals WHERE user_id=$1 AND status='open'`, [me.id])) throw new AppError(409, 'appeal_open');
  if (!(await one(`SELECT 1 FROM moderation_actions WHERE target_user_id=$1 AND action IN ('hide_content','suspend','ban')`, [me.id]))) throw new AppError(400, 'nothing_to_appeal');
  await q('INSERT INTO appeals(user_id,body) VALUES ($1,$2)', [me.id, body]);
}
export const openAppeals = () => q(`SELECT a.*, p.handle, p.name, u.status AS user_status FROM appeals a JOIN profiles p ON p.user_id=a.user_id JOIN users u ON u.id=a.user_id WHERE a.status='open' ORDER BY a.created_at`);
export async function resolveAppeal(mod: Me, id: string, accept: boolean) {
  const [a] = await q(`UPDATE appeals SET status=$2, resolved_at=now() WHERE id=$1 AND status='open' RETURNING user_id`, [id, accept ? 'accepted' : 'rejected']);
  if (!a) throw new AppError(404, 'not_found');
  if (accept) await sanctionUser(mod, a.user_id, 'reinstate', 'Appeal accepted', 0);
  await notify(a.user_id, null, 'appeal', '/settings');
  await audit('appeal.resolved', { userId: mod.id, detail: { appeal: id, accept } });
}
