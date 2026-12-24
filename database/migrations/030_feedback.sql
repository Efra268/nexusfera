-- Lightweight beta feedback: a bug report or idea, with the context the client captured
-- (current route, language, PWA/web + app version). user_id survives account deletion as NULL.
CREATE TABLE feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users ON DELETE SET NULL,
  kind text NOT NULL,
  message text NOT NULL,
  path text,
  locale text,
  app text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feedback_created_ix ON feedback (created_at DESC);
