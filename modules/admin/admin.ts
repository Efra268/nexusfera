import { z } from 'zod';
import { AGENT_IDS, availableAgents } from '@nexusfera/agents/registry';
import { defaultRoutes, getSetting, setSetting } from '@nexusfera/core/model-router/config';
import { engine, one, q } from '@nexusfera/database/client';
import { providers } from '@nexusfera/integrations/registry';
import { usingRedis } from '@nexusfera/core/cache/cache';
import { emailConfigured } from '@nexusfera/integrations/email';
import { pushReady } from '../notifications/push';
import { AppError, audit } from '@nexusfera/security/guard';
import { DEFAULT_LEARN, DEFAULT_NEXUS } from '../ai/quota';
import type { Me } from '../auth/auth';

const isZone = (tz: string) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };

export async function overview(tz = 'UTC') {
  const zone = isZone(tz) ? tz : 'UTC'; // bucket the signups chart by the admin's local day, not UTC
  const t = performance.now();
  const totals = await one(`SELECT (SELECT count(*)::int FROM users) AS users,(SELECT count(*)::int FROM profiles WHERE last_seen_at>now()-interval '1 day') AS active_day,
    (SELECT count(*)::int FROM posts WHERE created_at>now()-interval '1 day') AS posts_day,(SELECT count(*)::int FROM messages WHERE created_at>now()-interval '1 day') AS messages_day,
    (SELECT count(*)::int FROM reports WHERE status='open') AS open_reports,(SELECT count(*)::int FROM appeals WHERE status='open') AS open_appeals,(SELECT count(*)::int FROM verification_requests WHERE status='open') AS open_verifications,
    (SELECT count(*)::int FROM audit_log WHERE event='login.failed' AND created_at>now()-interval '1 day') AS failed_logins,
    (SELECT count(*)::int FROM app_installs) AS app_installs`);
  return {
    totals, database: { engine: (await engine()).kind, latency_ms: Math.round(performance.now() - t) },
    rating: await one(`SELECT round(avg(stars)::numeric,2)::float AS avg, count(*)::int AS count FROM app_ratings`),
    // Which integrations are live vs. running in a degraded/in-memory fallback. Booleans and mode names only — never a key or secret.
    integrations: {
      email: emailConfigured(),
      push: await pushReady(),
      voice_subtitles: !!process.env.GROQ_API_KEY,
      errors: !!process.env.SENTRY_DSN,
      cron_protected: !!process.env.CRON_SECRET,
      ai: Object.values(providers).some((p) => p.configured()),
      cache: usingRedis ? 'redis' : 'memory',
      media: process.env.MEDIA_STORAGE ?? 'db',
    },
    signups: await q(`SELECT d::date AS day,(SELECT count(*)::int FROM users WHERE (created_at AT TIME ZONE $1)::date=d::date) AS n FROM generate_series((now() AT TIME ZONE $1)::date - interval '13 days',(now() AT TIME ZONE $1)::date,'1 day') d ORDER BY 1`, [zone]),
    alerts: await q(`SELECT a.id,a.event,a.severity,a.detail,a.created_at,p.handle FROM audit_log a LEFT JOIN profiles p ON p.user_id=a.user_id WHERE a.severity<>'info' ORDER BY a.created_at DESC LIMIT 40`),
  };
}
/** Records one app install (PWA), reported by the client; user_id is null when the installer was not signed in. */
export async function recordInstall(platform: string | null, userId: string | null) {
  await q('INSERT INTO app_installs(user_id,platform) VALUES ($1,$2)', [userId, platform ? platform.slice(0, 20) : null]);
  return { ok: true };
}
export async function aiStatus() {
  return {
    providers: Object.values(providers).map((p) => ({ id: p.id, label: p.label, configured: p.configured() })),
    routes: await getSetting('ai.routes', defaultRoutes()),
    nexus_limit: await getSetting('ai.nexus_limit', DEFAULT_NEXUS), learn_limit: await getSetting('ai.learn_limit', DEFAULT_LEARN),
    disabled_agents: await getSetting<string[]>('ai.disabled_agents', []), agents: availableAgents(), paused: await getSetting('ai.paused', false),
    usage: await q(`SELECT provider,model,count(*)::int AS calls,count(*) FILTER (WHERE NOT ok)::int AS failed,sum(input_tokens)::int AS input,sum(output_tokens)::int AS output,
      sum(cost_usd)::float AS cost,bool_or(ok AND cost_usd IS NULL) AS cost_unknown,round(avg(latency_ms) FILTER (WHERE ok))::int AS latency FROM ai_usage WHERE created_at>now()-interval '30 days' GROUP BY 1,2 ORDER BY calls DESC`),
    errors: await q('SELECT provider,model,purpose,error,created_at FROM ai_usage WHERE NOT ok ORDER BY created_at DESC LIMIT 10'),
  };
}
const RouteList = z.array(z.object({ provider: z.string().refine((p) => p in providers, 'unknown provider'), model: z.string().trim().min(1).max(120) })).min(1).max(12);
export const AiConfig = z.object({ routes: z.object({ fast: RouteList, deep: RouteList }), nexus_limit: z.number().int().min(1).max(100000), learn_limit: z.number().int().min(1).max(100000), disabled_agents: z.array(z.enum(AGENT_IDS as [string, ...string[]])).max(AGENT_IDS.length - 1), paused: z.boolean().default(false) });
export async function saveAi(me: Me, c: z.infer<typeof AiConfig>) {
  await setSetting('ai.routes', c.routes); await setSetting('ai.nexus_limit', c.nexus_limit); await setSetting('ai.learn_limit', c.learn_limit); await setSetting('ai.disabled_agents', c.disabled_agents); await setSetting('ai.paused', c.paused);
  await audit('admin.ai_config', { userId: me.id, severity: 'warning' });
}
export const listUsers = (text: string) => q(
  `SELECT u.id,u.email,u.role,u.status,u.suspended_until,u.plus_until,u.created_at,p.handle,p.name,p.verified,p.last_seen_at,p.country FROM users u JOIN profiles p ON p.user_id=u.id WHERE $1='' OR p.handle ILIKE '%'||$1||'%' OR p.name ILIKE '%'||$1||'%' OR lower(u.email)=lower($1) ORDER BY u.created_at DESC LIMIT 60`, [text.replace(/[\\%_]/g, '\\$&')]);
export async function setRole(me: Me, id: string, role: string) {
  if (id === me.id) throw new AppError(400, 'own_role');
  if (!(await q('UPDATE users SET role=$2 WHERE id=$1 RETURNING id', [id, role])).length) throw new AppError(404, 'not_found');
  await audit('admin.role', { userId: me.id, severity: 'warning', detail: { target: id, role } });
}

/** The post pinned as the welcome at the top of new users' feed (stored in the settings kv). */
export async function welcomePost() {
  const r = await one<{ value: { id?: string } }>(`SELECT value FROM settings WHERE key='feed.welcome'`);
  return { postId: r?.value?.id ?? null };
}
/** Pin a post as the welcome for new users; postId null clears it. */
export async function setWelcomePost(me: Me, postId: string | null) {
  if (postId && !(await one('SELECT 1 FROM posts WHERE id=$1 AND hidden_at IS NULL', [postId]))) throw new AppError(404, 'not_found');
  if (postId) await q(`INSERT INTO settings(key,value) VALUES ('feed.welcome',$1) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=now()`, [JSON.stringify({ id: postId })]);
  else await q(`DELETE FROM settings WHERE key='feed.welcome'`);
  await audit('admin.welcome_post', { userId: me.id, severity: 'info', detail: { post: postId } });
  return { postId };
}
