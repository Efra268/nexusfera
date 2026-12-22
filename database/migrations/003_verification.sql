-- What a badge says about someone: {kind, topic, title, since}. Only administrators write it.
ALTER TABLE profiles ADD COLUMN verified jsonb;
CREATE TABLE verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('founder','expert','creator','media','official','candidate')),
  topic text,
  title text NOT NULL,
  proof text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','approved','rejected')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users ON DELETE SET NULL
);
CREATE UNIQUE INDEX verification_one_open ON verification_requests (user_id) WHERE status='open';
