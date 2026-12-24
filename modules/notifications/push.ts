import webpush from 'web-push';
import { one, q } from '@nexusfera/database/client';
import { captureError } from '@nexusfera/core/observe/log';

/**
 * Web Push (PWA) delivery. VAPID keys come from the environment; when they are missing (e.g. the
 * free tier before they are set) every send is a safe no-op, so the app works without push.
 *
 * Privacy & E2EE: push payloads NEVER carry message text, post text or sender identity — only
 * counts and a generic label. End-to-end encrypted messages stay unreadable here anyway, and we
 * do not leak who wrote what to the device's push service. Blocked actors are already filtered
 * upstream in notify(); message counts come from the recipient's own unread state.
 */

const PUB = process.env.VAPID_PUBLIC_KEY;
const PRIV = process.env.VAPID_PRIVATE_KEY;
const SUBJECT = process.env.VAPID_SUBJECT ?? 'mailto:hola@nexusfera.app';
export const pushConfigured = Boolean(PUB && PRIV);
if (pushConfigured) {
  try { webpush.setVapidDetails(SUBJECT, PUB!, PRIV!); } catch { /* bad keys: stays a no-op */ }
}

/** The public VAPID key the browser needs to subscribe, or null when push is not configured. */
export const vapidPublicKey = (): string | null => (pushConfigured ? PUB! : null);

export type PushPrefs = { enabled: boolean; social: boolean; messages: boolean };
const readPrefs = (raw: Record<string, unknown> | null | undefined): PushPrefs => ({
  enabled: raw?.enabled !== false,
  social: raw?.social !== false,
  messages: raw?.messages !== false,
});

export async function getPrefs(userId: string): Promise<PushPrefs> {
  const row = await one<{ push_prefs: Record<string, unknown> }>(`SELECT push_prefs FROM profiles WHERE user_id = $1`, [userId]);
  return readPrefs(row?.push_prefs);
}

export async function setPrefs(userId: string, patch: Partial<PushPrefs>): Promise<PushPrefs> {
  const current = await getPrefs(userId);
  const next = { ...current, ...patch };
  await q(`UPDATE profiles SET push_prefs = $2::jsonb WHERE user_id = $1`, [userId, JSON.stringify(next)]);
  return next;
}

/** Store (or refresh) a device's subscription. Endpoint is unique, so the same device re-subscribes cleanly. */
export async function subscribe(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, ua: string | null): Promise<void> {
  await q(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, ua) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = $1, p256dh = $3, auth = $4, ua = $5`,
    [userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, ua],
  );
}

export async function unsubscribe(userId: string, endpoint: string): Promise<void> {
  await q(`DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2`, [userId, endpoint]);
}

export const hasSubscription = async (userId: string): Promise<boolean> =>
  Boolean(await one(`SELECT 1 FROM push_subscriptions WHERE user_id = $1 LIMIT 1`, [userId]));

type Sub = { endpoint: string; p256dh: string; auth: string };

/** Send one payload to every device of a user; prune subscriptions the push service has dropped. */
export async function pushToUser(userId: string, payload: { title: string; body: string; url?: string }): Promise<number> {
  if (!pushConfigured) return 0;
  const subs = await q<Sub>(`SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1`, [userId]);
  const data = JSON.stringify(payload);
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data);
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await q(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [s.endpoint]);
      else captureError(err, { scope: 'push', userId });
    }
  }
  return sent;
}

// Short, content-free grouped summaries in the eight supported languages.
const SUMMARY: Record<string, (n: number, m: number) => { title: string; body: string }> = {
  es: (n, m) => ({ title: 'NEXUSFERA', body: parts(['novedad', 'novedades', n], ['mensaje', 'mensajes', m], 'Tienes', 'y') }),
  en: (n, m) => ({ title: 'NEXUSFERA', body: parts(['update', 'updates', n], ['message', 'messages', m], 'You have', 'and') }),
  fr: (n, m) => ({ title: 'NEXUSFERA', body: parts(['nouveauté', 'nouveautés', n], ['message', 'messages', m], 'Vous avez', 'et') }),
  pt: (n, m) => ({ title: 'NEXUSFERA', body: parts(['novidade', 'novidades', n], ['mensagem', 'mensagens', m], 'Tens', 'e') }),
  it: (n, m) => ({ title: 'NEXUSFERA', body: parts(['novità', 'novità', n], ['messaggio', 'messaggi', m], 'Hai', 'e') }),
  de: (n, m) => ({ title: 'NEXUSFERA', body: parts(['Neuigkeit', 'Neuigkeiten', n], ['Nachricht', 'Nachrichten', m], 'Du hast', 'und') }),
  ru: (n, m) => ({ title: 'NEXUSFERA', body: parts(['новость', 'новостей', n], ['сообщение', 'сообщений', m], 'У вас', 'и') }),
  ar: (n, m) => ({ title: 'NEXUSFERA', body: parts(['إشعار', 'إشعارات', n], ['رسالة', 'رسائل', m], 'لديك', 'و') }),
};
function parts(a: [string, string, number], b: [string, string, number], have: string, and: string): string {
  const seg = ([singular, plural, c]: [string, string, number]) => (c > 0 ? `${c} ${c === 1 ? singular : plural}` : '');
  const list = [seg(a), seg(b)].filter(Boolean).join(` ${and} `);
  return `${have} ${list}`.trim();
}

/** Build the grouped summary for a user from their unread counts, honouring preferences. Null if nothing to send. */
export async function summaryFor(userId: string, counts: { notifications: number; messages: number }): Promise<{ title: string; body: string; url: string } | null> {
  const prefs = await getPrefs(userId);
  if (!prefs.enabled) return null;
  const n = prefs.social ? counts.notifications : 0;
  const m = prefs.messages ? counts.messages : 0;
  if (n + m <= 0) return null;
  const row = await one<{ locale: string }>(`SELECT locale FROM profiles WHERE user_id = $1`, [userId]);
  const make = SUMMARY[row?.locale ?? 'es'] ?? SUMMARY.es;
  return { ...make(n, m), url: m > 0 && n === 0 ? '/mensajes' : '/' };
}
