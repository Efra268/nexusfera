import { q } from '@nexusfera/database/client';

/**
 * Durable background-job queue backed by the `jobs` table (migration 023).
 *
 * Why Postgres and not Redis/BullMQ: Render's free web service sleeps when idle and has
 * no always-on worker process, so a long-lived queue consumer cannot run reliably. Jobs
 * are instead drained opportunistically on ordinary requests and by the external
 * /cron/refresh ping; the row stays in Postgres (which persists) until a drain picks it up,
 * so nothing is lost while the service is asleep. The same `enqueue`/`drainJobs` interface
 * can later sit in front of a hosted serverless queue without touching callers.
 */

export type JobPayload = Record<string, unknown>;
export type JobHandler = (payload: JobPayload) => Promise<void>;

const handlers = new Map<string, JobHandler>();

/** Register (or replace) the worker for a job kind. Safe to call again on hot reload. */
export function onJob(kind: string, handler: JobHandler): void {
  handlers.set(kind, handler);
}

export type EnqueueOptions = {
  /** When the job becomes due. Default: now. */
  runAt?: Date | string | number;
  /** How many attempts before it is parked as failed. Default: 5. */
  maxAttempts?: number;
  /** Collapse duplicates: at most one pending job of this kind per dedupe key. */
  dedupe?: string;
};

/** Add a job to the queue. With `dedupe`, a matching pending job is kept instead of duplicated. */
export async function enqueue(kind: string, payload: JobPayload = {}, opts: EnqueueOptions = {}): Promise<void> {
  const runAtIso = opts.runAt == null ? null : new Date(opts.runAt).toISOString();
  const max = opts.maxAttempts ?? 5;
  if (opts.dedupe) {
    const body = JSON.stringify({ ...payload, _dedupe: opts.dedupe });
    await q(
      `INSERT INTO jobs (kind, payload, run_at, max_attempts)
       SELECT $1, $2::jsonb, COALESCE($3::timestamptz, now()), $4
       WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE kind = $1 AND payload->>'_dedupe' = $5 AND done_at IS NULL)`,
      [kind, body, runAtIso, max, opts.dedupe],
    ).catch((e: unknown) => {
      // A concurrent insert can still race the unique index; that is the dedupe working.
      if (!/jobs_dedupe_ix|duplicate key|unique/i.test(String((e as Error)?.message))) throw e;
    });
  } else {
    await q(
      `INSERT INTO jobs (kind, payload, run_at, max_attempts) VALUES ($1, $2::jsonb, COALESCE($3::timestamptz, now()), $4)`,
      [kind, JSON.stringify(payload), runAtIso, max],
    );
  }
}

type ClaimedJob = { id: string; kind: string; payload: JobPayload; attempts: number; max_attempts: number };

const WORKER = `${process.pid}:${Math.random().toString(36).slice(2, 8)}`;
const STALE_LOCK = `5 minutes`; // a job locked longer than this is assumed crashed and retried

/**
 * Claim and run due jobs. Safe to call from several servers at once: each job is locked with
 * `FOR UPDATE SKIP LOCKED`, so two drains never run the same job. Returns how many finished
 * and how many failed (a failure is retried later with exponential backoff until max_attempts).
 */
export async function drainJobs(opts: { batch?: number; budget?: number } = {}): Promise<{ done: number; failed: number }> {
  const batch = opts.batch ?? 10;
  const budget = opts.budget ?? 50; // hard cap on jobs per drain, so one request never runs forever
  let done = 0;
  let failed = 0;
  let processed = 0;

  while (processed < budget) {
    const claimed = await q<ClaimedJob>(
      `UPDATE jobs SET locked_at = now(), locked_by = $1, attempts = attempts + 1
       WHERE id IN (
         SELECT id FROM jobs
         WHERE done_at IS NULL AND run_at <= now() AND (locked_at IS NULL OR locked_at < now() - interval '${STALE_LOCK}')
         ORDER BY run_at
         LIMIT $2
         FOR UPDATE SKIP LOCKED)
       RETURNING id, kind, payload, attempts, max_attempts`,
      [WORKER, Math.min(batch, budget - processed)],
    );
    if (!claimed.length) break;

    for (const job of claimed) {
      processed++;
      const handler = handlers.get(job.kind);
      if (!handler) {
        // Unknown kind (e.g. an old job after a deploy): park it so it never spins the queue.
        await q(`UPDATE jobs SET done_at = now(), locked_at = NULL, last_error = 'no handler' WHERE id = $1`, [job.id]);
        failed++;
        continue;
      }
      try {
        await handler(job.payload);
        await q(`UPDATE jobs SET done_at = now(), locked_at = NULL, last_error = NULL WHERE id = $1`, [job.id]);
        done++;
      } catch (err) {
        const msg = String((err as Error)?.message ?? err).slice(0, 500);
        const giveUp = job.attempts >= job.max_attempts;
        if (giveUp) {
          await q(`UPDATE jobs SET done_at = now(), locked_at = NULL, last_error = $2 WHERE id = $1`, [job.id, msg]);
        } else {
          const delayMin = Math.min(60, 2 ** Math.max(0, job.attempts - 1)); // 1,2,4,8,...,60 min
          await q(
            `UPDATE jobs SET locked_at = NULL, run_at = now() + ($3 || ' minutes')::interval, last_error = $2 WHERE id = $1`,
            [job.id, msg, String(delayMin)],
          );
        }
        failed++;
      }
    }
  }
  return { done, failed };
}

let drainTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Make sure the queue is drained around `delayMs` from now, even if no client polls /me meanwhile.
 * One coalesced one-shot timer at a time; when it fires it drains due jobs and chains another drain
 * only while a job is due within ~90s, so a debounced push.flush (runAt now+20s) is delivered on the
 * long-lived server without a perpetual loop that would keep Postgres awake. Where there is no
 * persistent process the job simply waits in Postgres for the next /me or /cron drain, as before.
 */
export function scheduleDrain(delayMs = 21_000): void {
  if (typeof setTimeout !== 'function' || drainTimer) return;
  drainTimer = setTimeout(async () => {
    drainTimer = null;
    try {
      await drainJobs({ budget: 20 });
      // Chain one more drain only if another job is due very soon; recurring far-future jobs are ignored.
      const soon = await q<{ ms: number | null }>(`SELECT EXTRACT(EPOCH FROM (min(run_at) - now())) * 1000 AS ms FROM jobs WHERE done_at IS NULL AND run_at <= now() + interval '90 seconds'`);
      const ms = soon[0]?.ms;
      if (ms != null && Number.isFinite(Number(ms))) scheduleDrain(Math.max(1000, Math.min(Number(ms) + 1000, 90_000)));
    } catch { /* the next /me or /cron drain picks it up */ }
  }, delayMs);
  drainTimer.unref?.();
}

/** Test/ops helper: how many jobs are waiting to run now. */
export async function pendingJobs(): Promise<number> {
  const r = await q<{ n: string }>(`SELECT count(*) AS n FROM jobs WHERE done_at IS NULL AND run_at <= now()`);
  return Number(r[0]?.n ?? 0);
}
