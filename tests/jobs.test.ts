import { afterAll, describe, expect, it, vi } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { drainJobs, enqueue, onJob, pendingJobs, scheduleDrain } from '@nexusfera/core/jobs/queue';
import { background } from '@nexusfera/core/event-system/bus';
import '@nexusfera/modules/jobs/handlers'; // registers post.activate and stories.cleanup
import { person } from './helpers';

afterAll(closeDb);

describe('job queue', () => {
  it('runs a due job once and clears it', async () => {
    let ran = 0;
    onJob('test.ok', async (p) => { ran += Number(p.n ?? 0); });
    await enqueue('test.ok', { n: 3 });
    expect(await pendingJobs()).toBeGreaterThan(0);
    const r = await drainJobs();
    expect(r.done).toBeGreaterThanOrEqual(1);
    expect(ran).toBe(3);
    // A second drain finds nothing new to do for this kind.
    const before = ran;
    await drainJobs();
    expect(ran).toBe(before);
  });

  it('scheduleDrain runs a due job on its own, without a /me poll', async () => {
    let ran = 0;
    onJob('test.sched', async () => { ran++; });
    await enqueue('test.sched', {});
    scheduleDrain(30); // fire shortly, as it would ~21s after real activity
    await new Promise((r) => setTimeout(r, 200));
    expect(ran).toBe(1);
  });

  it('does not run a job before it is due', async () => {
    let ran = 0;
    onJob('test.future', async () => { ran++; });
    await enqueue('test.future', {}, { runAt: Date.now() + 60_000 });
    await drainJobs();
    expect(ran).toBe(0);
  });

  it('collapses duplicates with a dedupe key', async () => {
    onJob('test.dedupe', async () => {});
    await enqueue('test.dedupe', {}, { dedupe: 'only-one' });
    await enqueue('test.dedupe', {}, { dedupe: 'only-one' });
    const [{ n }] = await q<{ n: string }>(`SELECT count(*) AS n FROM jobs WHERE kind='test.dedupe' AND done_at IS NULL`);
    expect(Number(n)).toBe(1);
  });

  it('retries a failing job with backoff, then parks it at max attempts', async () => {
    onJob('test.boom', async () => { throw new Error('nope'); });
    await enqueue('test.boom', {}, { maxAttempts: 2 });
    const first = await drainJobs();
    expect(first.failed).toBeGreaterThanOrEqual(1);
    // It was pushed into the future, so it is not due right now.
    const [row1] = await q<{ attempts: number; done_at: string | null; run_at: string }>(`SELECT attempts, done_at, run_at FROM jobs WHERE kind='test.boom'`);
    expect(row1.attempts).toBe(1);
    expect(row1.done_at).toBeNull();
    expect(new Date(row1.run_at).getTime()).toBeGreaterThan(Date.now());
    // Force it due again; the second failure reaches max_attempts and parks it.
    await q(`UPDATE jobs SET run_at = now() WHERE kind='test.boom'`);
    await drainJobs();
    const [row2] = await q<{ attempts: number; done_at: string | null; last_error: string }>(`SELECT attempts, done_at, last_error FROM jobs WHERE kind='test.boom'`);
    expect(row2.attempts).toBe(2);
    expect(row2.done_at).not.toBeNull();
    expect(row2.last_error).toContain('nope');
  });
});

describe('scheduled post activation', () => {
  it('delivers a scheduled post\'s mention notification only once it goes live', async () => {
    const [a, b] = [await person(), await person()];
    const future = new Date(Date.now() + 3600_000).toISOString();
    const p = await a.ok('POST', '/posts', { body: `Nos vemos @${b.handle}`, scheduledAt: future });
    expect(p.scheduled).toBeTruthy();
    // Not public yet: no mention notification, and a pending activation job exists.
    // Only this post's job: on a shared database other test files leave scheduled posts of their own.
    expect((await b.ok('GET', '/notifications')).map((n: any) => n.kind)).not.toContain('mention');
    const [{ n }] = await q<{ n: string }>(`SELECT count(*) AS n FROM jobs WHERE kind='post.activate' AND done_at IS NULL AND payload->>'postId' = $1`, [p.id]);
    expect(Number(n)).toBe(1);
    // Fast-forward: make the activation job due and drain it.
    await q(`UPDATE jobs SET run_at = now() WHERE kind='post.activate' AND done_at IS NULL AND payload->>'postId' = $1`, [p.id]);
    await drainJobs();
    expect((await b.ok('GET', '/notifications')).map((n: any) => n.kind)).toContain('mention');
  });
});

describe('background work', () => {
  it('a failure nobody waits for is logged, never left unhandled', async () => {
    const seen: unknown[] = [], note = (e: unknown) => seen.push(e), log = vi.spyOn(console, 'error').mockImplementation(() => {});
    process.on('unhandledRejection', note);
    try {
      background.run(Promise.reject(new Error('sin base de datos')));
      await new Promise((r) => setTimeout(r, 20));
      expect(seen).toEqual([]);
      expect(log).toHaveBeenCalledWith('[background]', 'sin base de datos');
    } finally { process.off('unhandledRejection', note); log.mockRestore(); }
  });
});
