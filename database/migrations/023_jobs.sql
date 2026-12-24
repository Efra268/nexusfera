-- Durable background-job queue. Fits Render's free tier (the web service sleeps and
-- has no always-on worker): jobs are drained opportunistically on requests and by the
-- external /cron/refresh ping, so nothing is lost while the service is asleep.
CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  run_at timestamptz NOT NULL DEFAULT now(),
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 5,
  locked_at timestamptz,
  locked_by text,
  done_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Pending work, ordered by when it is due. Done jobs leave the index so it stays small.
CREATE INDEX jobs_due_ix ON jobs (run_at) WHERE done_at IS NULL;
-- At most one pending job per (kind, dedupe_key) — set via payload->>'_dedupe'.
CREATE UNIQUE INDEX jobs_dedupe_ix ON jobs (kind, (payload->>'_dedupe')) WHERE done_at IS NULL AND payload ? '_dedupe';
