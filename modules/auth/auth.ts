import { randomInt } from 'node:crypto';
import { one, q, tx } from '@nexusfera/database/client';
import { hashPassword, newToken, safeEqual, sha256, verifyPassword } from '@nexusfera/security/crypto';
import { AppError, audit, rateLimit } from '@nexusfera/security/guard';
import { emailConfigured, sendEmail } from '@nexusfera/integrations/email';
import type { Verified } from '../verification/verification';
import { deleteFiles } from '../multimedia/media';
import * as billing from '../plus/billing';

export const SESSION_DAYS = 30;
/** Same as the column default: the zone of anyone whose browser did not report one. */
export const DEFAULT_TIMEZONE = 'America/El_Salvador';
export const isTimezone = (tz: string) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };
export const TERMS_VERSION = '2026-12';
export const MIN_AGE = 13; // younger accounts need verifiable parental consent, which does not exist yet
export type Me = {
  id: string; email: string; role: 'user' | 'moderator' | 'admin'; status: 'active' | 'suspended' | 'banned'; suspended_until: string | null;
  age: number; handle: string; name: string; bio: string; country: string; occupation: string; university: string; avatar_id: string | null; verified: Verified | null; locale: 'es' | 'en' | 'fr' | 'pt' | 'it' | 'de' | 'ru' | 'ar'; interests: string[];
  show_presence: boolean; read_receipts: boolean; public_key: string | null;
  private: boolean; followers_public: boolean; following_public: boolean;
  timezone: string; frame: string; cover_id: string | null; seasons: string[];
  plus: boolean; plus_until: string | null;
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
export async function signup(i: { email: string; password: string; name: string; handle: string; birthdate: string; country: string; locale: string; interests: string[]; timezone?: string }, ua: string, ip: string) {
  if (ip) await rateLimit(`signup:${ip}`, 10, 3600); // unknown behind an undeclared proxy: see TRUST_PROXY
  const age = ageOn(i.birthdate);
  if (!(age >= 0 && age < 120)) throw new AppError(400, 'bad_birthdate');
  if (age < MIN_AGE) throw new AppError(403, 'too_young');
  // Reserved for the platform and its system accounts, so no one can impersonate them.
  if (['nexusia', 'nexusfera', 'nexus', 'admin', 'administrador', 'support', 'soporte', 'system', 'sistema', 'staff'].includes(i.handle.toLowerCase())) throw new AppError(409, 'handle_taken');
  const hash = await hashPassword(i.password);
  const id = await tx(async (t) => {
    const [u] = await t('INSERT INTO users(email,password_hash,birthdate) VALUES ($1,$2,$3) RETURNING id', [i.email.toLowerCase(), hash, i.birthdate]);
    await t('INSERT INTO profiles(user_id,handle,name,country,locale,interests,timezone) VALUES ($1,$2,$3,$4,$5,$6,$7)', [u.id, i.handle, i.name, i.country, i.locale, i.interests, i.timezone && isTimezone(i.timezone) ? i.timezone : DEFAULT_TIMEZONE]);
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
    `SELECT u.id,u.email,u.role,u.status,u.suspended_until,u.plus_until,u.birthdate,p.handle,p.name,p.bio,p.country,p.occupation,p.university,p.avatar_id,p.verified,p.locale,p.interests,p.show_presence,p.read_receipts,p.public_key,p.private,p.followers_public,p.following_public,p.timezone,p.frame,p.cover_id,p.seasons,p.last_seen_at
     FROM sessions s JOIN users u ON u.id=s.user_id JOIN profiles p ON p.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()`, [sha256(token)]);
  if (!u) return null;
  if (u.status === 'suspended' && u.suspended_until && u.suspended_until < new Date().toISOString()) {
    await q(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1`, [u.id]);
    u.status = 'active'; u.suspended_until = null;
  }
  if (!u.last_seen_at || Date.now() - Date.parse(u.last_seen_at) > 60_000) await q('UPDATE profiles SET last_seen_at=now() WHERE user_id=$1', [u.id]);
  const { birthdate, last_seen_at, plus_until, ...me } = u;
  return { ...me, age: ageOn(birthdate), plus_until: plus_until ?? null, plus: !!plus_until && plus_until > new Date().toISOString() } as Me;
}
export const logout = (token: string) => q('DELETE FROM sessions WHERE token_hash=$1', [sha256(token)]);

export type DeviceAccount = { token: string; id: string; handle: string; name: string; avatar_id: string | null; verified: Verified | null };
/**
 * Resolves the session tokens stored on one device into their accounts, in the given order,
 * deduplicated by user and dropping any token that is unknown or expired. Powers account switching:
 * the device holds several valid session tokens at once and chooses which one is active.
 */
export async function accountsFor(tokens: string[]): Promise<DeviceAccount[]> {
  const uniq = [...new Set(tokens)].filter(Boolean).slice(0, 8);
  if (!uniq.length) return [];
  const rows = await q(
    `SELECT s.token_hash, u.id, p.handle, p.name, p.avatar_id, p.verified
     FROM sessions s JOIN users u ON u.id=s.user_id JOIN profiles p ON p.user_id=u.id
     WHERE s.token_hash = ANY($1) AND s.expires_at>now()`, [uniq.map(sha256)]);
  const byHash = new Map(rows.map((r: any) => [r.token_hash, r]));
  const seen = new Set<string>(), out: DeviceAccount[] = [];
  for (const token of uniq) {
    const r = byHash.get(sha256(token));
    if (r && !seen.has(r.id)) { seen.add(r.id); out.push({ token, id: r.id, handle: r.handle, name: r.name, avatar_id: r.avatar_id, verified: r.verified }); }
  }
  return out;
}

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
const RESET_TTL_MIN = 20, RESET_MAX_TRIES = 6;
const resetMail = (locale: string, code: string): [string, string] => {
  const m: Record<string, [string, string]> = {
    es: ['Tu código de NEXUSFERA', `Tu código para restablecer la contraseña es:\n\n    ${code}\n\nCaduca en ${RESET_TTL_MIN} minutos y solo sirve una vez. Si no lo pediste, ignora este correo: tu contraseña seguirá igual.`],
    en: ['Your NEXUSFERA code', `Your password reset code is:\n\n    ${code}\n\nIt expires in ${RESET_TTL_MIN} minutes and works once. If you didn't request it, ignore this email: your password stays the same.`],
    fr: ['Ton code NEXUSFERA', `Ton code de réinitialisation est :\n\n    ${code}\n\nIl expire dans ${RESET_TTL_MIN} minutes et ne sert qu'une fois. Si tu ne l'as pas demandé, ignore cet e-mail.`],
  };
  return m[locale] ?? m.es;
};
/** Step 1: email a one-time code. Always resolves the same way, so it never reveals whether an email is registered. */
export async function requestReset(email: string, ip: string, locale = 'es') {
  email = email.toLowerCase();
  if (ip) await rateLimit(`reset-ip:${ip}`, 6, 3600);
  await rateLimit(`reset:${sha256(email)}`, 4, 3600);
  const u = await one('SELECT id FROM users WHERE lower(email)=$1', [email]);
  if (u && emailConfigured()) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await q(`INSERT INTO password_resets(user_id,code_hash,expires_at,attempts) VALUES ($1,$2,now()+make_interval(mins=>$3),0)
             ON CONFLICT (user_id) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, created_at=now()`, [u.id, sha256(code), RESET_TTL_MIN]);
    const [subject, body] = resetMail(locale, code);
    await sendEmail(email, subject, body).catch((e) => console.error('[reset] email', e?.message));
    await audit('password.reset_requested', { userId: u.id });
  }
  return { ok: true, email_configured: emailConfigured() };
}
/** Step 2: check the code, set a new password, sign out every session and sign in. */
export async function resetPassword(email: string, code: string, next: string, ua: string, ip: string) {
  email = email.toLowerCase();
  if (ip) await rateLimit(`reset-verify-ip:${ip}`, 12, 3600);
  await rateLimit(`reset-verify:${sha256(email)}`, 10, 3600);
  const u = await one('SELECT id FROM users WHERE lower(email)=$1', [email]);
  const bad = (): never => { throw new AppError(400, 'bad_code'); };
  if (!u) return bad();
  const r = await one('SELECT code_hash, expires_at, attempts FROM password_resets WHERE user_id=$1', [u.id]);
  if (!r || Date.parse(r.expires_at) < Date.now() || r.attempts >= RESET_MAX_TRIES) { await q('DELETE FROM password_resets WHERE user_id=$1', [u.id]); return bad(); }
  if (!safeEqual(r.code_hash, sha256(code))) { await q('UPDATE password_resets SET attempts=attempts+1 WHERE user_id=$1', [u.id]); return bad(); }
  await q('UPDATE users SET password_hash=$2 WHERE id=$1', [u.id, await hashPassword(next)]);
  await q('DELETE FROM password_resets WHERE user_id=$1', [u.id]);
  await q('DELETE FROM sessions WHERE user_id=$1', [u.id]); // sign out everywhere, then start one fresh session below
  await audit('password.reset', { userId: u.id });
  return openSession(u.id, ua);
}
export async function deleteAccount(me: Me, password: string) {
  await confirm(me, password);
  await billing.forget(me.id);
  const files = await q('SELECT id,parts FROM media WHERE owner_id=$1', [me.id]);
  await q('DELETE FROM users WHERE id=$1', [me.id]);
  await deleteFiles(files as { id: string; parts: number }[]);
  await audit('account.deleted');
}
export async function exportData(me: Me) {
  const [posts, comments, messages, follows, reactions, bookmarks, ai, quizzes, preferences, consents, verification, reports, study, teamwork, payments] = await Promise.all([
    'SELECT id,body,topic,created_at FROM posts WHERE author_id=$1', 'SELECT post_id,body,created_at FROM comments WHERE author_id=$1',
    'SELECT conversation_id,body,created_at FROM messages WHERE sender_id=$1', 'SELECT followee_id,created_at FROM follows WHERE follower_id=$1',
    'SELECT post_id,kind,created_at FROM reactions WHERE user_id=$1', 'SELECT post_id,created_at FROM bookmarks WHERE user_id=$1',
    'SELECT m.role,m.content,m.created_at FROM ai_messages m JOIN ai_conversations c ON c.id=m.conversation_id WHERE c.user_id=$1',
    'SELECT subject,topic,level,score,created_at FROM quizzes WHERE user_id=$1', 'SELECT * FROM feed_preferences WHERE user_id=$1', 'SELECT kind,version,accepted_at FROM consents WHERE user_id=$1',
    'SELECT kind,topic,title,proof,status,note,created_at FROM verification_requests WHERE user_id=$1',
    'SELECT r.title,r.topic,r.instructions,r.created_at,s.position,s.heading,s.content FROM academic_reports r JOIN academic_sections s ON s.report_id=r.id WHERE r.user_id=$1 ORDER BY r.created_at,s.position',
    'SELECT kind,title,data,result,created_at FROM academic_sessions WHERE user_id=$1',
    'SELECT w.title,s.heading,s.status,s.content,s.refs,s.updated_at FROM group_work_sections s JOIN group_works w ON w.id=s.work_id WHERE s.assignee=$1',
    'SELECT amount,days,created_at,paid_at FROM wompi_payments WHERE user_id=$1',
  ].map((s) => q(s, [me.id])));
  return { exported_at: new Date().toISOString(), profile: me, posts, comments, messages, follows, reactions, bookmarks, ai, quizzes, preferences, consents, verification, academic_reports: reports, academic_sessions: study, group_work: teamwork, payments };
}
