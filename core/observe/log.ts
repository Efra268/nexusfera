/**
 * Structured logging, error capture and lightweight analytics.
 *
 * Output is one JSON object per line on stdout/stderr, which Render (and most log drains)
 * ingest and index without extra setup. Error capture also forwards to Sentry, but only when
 * SENTRY_DSN is set AND the optional `@sentry/node` package is installed — it is loaded by a
 * guarded dynamic import, so the app has no hard dependency on it and never breaks if it is
 * absent. This keeps the free tier working with zero config while allowing Sentry in paid envs.
 */

export type Level = 'debug' | 'info' | 'warn' | 'error';
type Fields = Record<string, unknown>;

const SILENT = process.env.NODE_ENV === 'test' && !process.env.LOG_IN_TESTS;

function emit(level: Level, msg: string, fields?: Fields): void {
  if (SILENT) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...fields });
  if (level === 'error' || level === 'warn') console.error(line);
  else console.log(line);
}

export const log = {
  debug: (msg: string, fields?: Fields) => emit('debug', msg, fields),
  info: (msg: string, fields?: Fields) => emit('info', msg, fields),
  warn: (msg: string, fields?: Fields) => emit('warn', msg, fields),
  error: (msg: string, fields?: Fields) => emit('error', msg, fields),
};

let sentry: { captureException: (e: unknown, hint?: unknown) => void } | null = null;
let sentryTried = false;
async function loadSentry() {
  if (sentryTried) return sentry;
  sentryTried = true;
  if (!process.env.SENTRY_DSN) return null;
  try {
    // Computed specifier so the type-checker and bundler don't require the optional package.
    const pkg = ['@sentry', 'node'].join('/');
    const mod = (await import(/* @vite-ignore */ /* webpackIgnore: true */ pkg).catch(() => null)) as
      | { init: (o: { dsn: string; tracesSampleRate: number }) => void; captureException: (e: unknown) => void }
      | null;
    if (!mod) return null;
    mod.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0 });
    sentry = mod;
  } catch { sentry = null; }
  return sentry;
}

/** Log an error as structured JSON and, if configured, report it to Sentry. Never throws. */
export function captureError(err: unknown, context?: Fields): void {
  const e = err as { message?: string; stack?: string };
  log.error('error', { error: String(e?.message ?? err), stack: e?.stack, ...context });
  void loadSentry().then((s) => { try { s?.captureException(err); } catch { /* ignore */ } });
}

/** Record a product-analytics event (e.g. 'post.created', 'ai.used'). Shows up as level=analytics. */
export function track(event: string, props?: Fields): void {
  if (SILENT) return;
  console.log(JSON.stringify({ t: new Date().toISOString(), level: 'analytics', event, ...props }));
}
