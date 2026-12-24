import { one, q, tx } from '@nexusfera/database/client';
import { hashPassword, newToken, sha256, verifyPassword } from '@nexusfera/security/crypto';
import { AppError, audit, rateLimit } from '@nexusfera/security/guard';
import type { Verified } from '../verification/verification';
import { deleteFiles } from '../multimedia/media';

export const SESSION_DAYS = 30;
export const TERMS_VERSION = '2026-12';
export const MIN_AGE = 13; // younger accounts need verifiable parental consent, which does not exist yet
export type Me = {
  id: string; email: string; role: 'user' | 'moderator' | 'admin'; status: 'active' | 'suspended' | 'banned'; suspended_until: string | null;
  age: number; handle: string; name: string; bio: string; country: string; occupation: string; university: string; avatar_id: string | null; verified: Verified | null; locale: 'es' | 'en' | 'fr'; interests: string[];
  show_presence: boolean; read_receipts: boolean; public_key: string | null;
};
export function ageOn(birthdate: string, now = new Date()) {
  const [y, m, d] = birthdate.split('-').map(Number);
  const a = now.getUTCFullYear() - y;
  return now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d) ? a - 1 : a;
}
async function openSession(userId: string, ua: string) {
  const token = newToken();
  await q('INSERT INTO sessions(token_hash,user_id,user_agent,expires_at) VALUES ($1,$2,$3,now()+make_interval(days=>$4))', [sha256(token), userId, ua.slice(0, 200), SESSION_DAYS]);
  return token;
}
export async function signup(i: { email: string; password: string; name: string; handle: string; birthdate: string; country: string; locale: string; interests: string[] }, ua: string, ip: string) {
  if (ip) await rateLimit(`signup:${ip}`, 10, 3600); // unknown behind an undeclared proxy: see TRUST_PROXY
  const age = ageOn(i.birthdate);
  if (!(age >= 0 && age < 120)) throw new AppError(400, 'bad_birthdate');
  if (age < MIN_AGE) throw new AppError(403, 'too_young');
  const hash = await hashPassword(i.password);
  const id = await tx(async (t) => {
    const [u] = await t('INSERT INTO users(email,password_hash,birthdate) VALUES ($1,$2,$3) RETURNING id', [i.email.toLowerCase(), hash, i.birthdate]);
    await t('INSERT INTO profiles(user_id,handle,name,country,locale,interests) VALUES ($1,$2,$3,$4,$5,$6)', [u.id, i.handle, i.name, i.country, i.locale, i.interests]);
    await t(`INSERT INTO consents(user_id,kind,version) VALUES ($1,'terms',$2)`, [u.id, TERMS_VERSION]);
    return u.id as string;
  }).catch((e) => {
    if (e.code === '23505') throw new AppError(409, String(e.constraint ?? e.message).includes('handle') ? 'handle_taken' : 'email_taken');
    throw e;
  });
  return openSession(id, ua);
}
let dummy: Promise<string> | undefined;
export async function login(email: string, password: string, ua: string, ip: string) {
  email = email.toLowerCase();
  if (ip) await rateLimit(`login-ip:${ip}`, 30, 900);
  try { await rateLimit(`login:${sha256(email)}`, 8, 900); }
  catch (e) { await audit('login.throttled', { severity: 'warning', detail: { email_hash: sha256(email).slice(0, 12) } }); throw e; }
  const u = await one('SELECT id, password_hash FROM users WHERE lower(email)=$1', [email]);
  // Hash even when the account does not exist, so timing does not reveal which emails are registered.
  const ok = await verifyPassword(password, u?.password_hash ?? (await (dummy ??= hashPassword(newToken()))));
  if (!u || !ok) {
    await audit('login.failed', { userId: u?.id, severity: 'warning' });
    throw new AppError(401, 'bad_credentials');
  }
  await q('DELETE FROM rate_limits WHERE key=$1', [`login:${sha256(email)}`]);
  await q('DELETE FROM sessions WHERE expires_at < now()');
  return openSession(u.id, ua);
}
export async function userByToken(token?: string): Promise<Me | null> {
  if (!token) return null;
  const u = await one(
    `SELECT u.id,u.email,u.role,u.status,u.suspended_until,u.birthdate,p.handle,p.name,p.bio,p.country,p.occupation,p.university,p.avatar_id,p.verified,p.locale,p.interests,p.show_presence,p.read_receipts,p.public_key,p.last_seen_at
     FROM sessions s JOIN users u ON u.id=s.user_id JOIN profiles p ON p.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()`, [sha256(token)]);
  if (!u) return null;
  if (u.status === 'suspended' && u.suspended_until && u.suspended_until < new Date().toISOString()) {
    await q(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1`, [u.id]);
    u.status = 'active'; u.suspended_until = null;
  }
  if (!u.last_seen_at || Date.now() - Date.parse(u.last_seen_at) > 60_000) await q('UPDATE profiles SET last_seen_at=now() WHERE user_id=$1', [u.id]);
  const { birthdate, last_seen_at, ...me } = u;
  return { ...me, age: ageOn(birthdate) } as Me;
}
export const logout = (token: string) => q('DELETE FROM sessions WHERE token_hash=$1', [sha256(token)]);

async function confirm(me: Me, password: string) {
  await rateLimit(`confirm:${me.id}`, 8, 900);
  const u = await one('SELECT password_hash FROM users WHERE id=$1', [me.id]);
  if (!(await verifyPassword(password, u!.password_hash))) throw new AppError(403, 'bad_password');
}
export async function changePassword(me: Me, current: string, next: string, token: string) {
  await confirm(me, current);
  await q('UPDATE users SET password_hash=$2 WHERE id=$1', [me.id, await hashPassword(next)]);
  await q('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2', [me.id, sha256(token)]); // sign out everywhere else
  await audit('password.changed', { userId: me.id });
}
export async function deleteAccount(me: Me, password: string) {
  await confirm(me, password);
  const files = await q('SELECT id,parts FROM media WHERE owner_id=$1', [me.id]);
  await q('DELETE FROM users WHERE id=$1', [me.id]);
  await deleteFiles(files as { id: string; parts: number }[]);
  await audit('account.deleted');
}
export async function exportData(me: Me) {
  const [posts, comments, messages, follows, reactions, bookmarks, ai, quizzes, preferences, consents, verification] = await Promise.all([
    'SELECT id,body,topic,created_at FROM posts WHERE author_id=$1', 'SELECT post_id,body,created_at FROM comments WHERE author_id=$1',
    'SELECT conversation_id,body,created_at FROM messages WHERE sender_id=$1', 'SELECT followee_id,created_at FROM follows WHERE follower_id=$1',
    'SELECT post_id,kind,created_at FROM reactions WHERE user_id=$1', 'SELECT post_id,created_at FROM bookmarks WHERE user_id=$1',
    'SELECT m.role,m.content,m.created_at FROM ai_messages m JOIN ai_conversations c ON c.id=m.conversation_id WHERE c.user_id=$1',
    'SELECT subject,topic,level,score,created_at FROM quizzes WHERE user_id=$1', 'SELECT * FROM feed_preferences WHERE user_id=$1', 'SELECT kind,version,accepted_at FROM consents WHERE user_id=$1',
    'SELECT kind,topic,title,proof,status,note,created_at FROM verification_requests WHERE user_id=$1',
  ].map((s) => q(s, [me.id])));
  return { exported_at: new Date().toISOString(), profile: me, posts, comments, messages, follows, reactions, bookmarks, ai, quizzes, preferences, consents, verification };
}
