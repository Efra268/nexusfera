-- Password reset: one active emailed code per user. The code itself is never stored,
-- only its SHA-256 hash; it is short-lived and single-use with a hard attempt cap.
CREATE TABLE password_resets (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
