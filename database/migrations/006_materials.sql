-- Study materials: a student uploads notes or a PDF for a subject, and studies from them.
CREATE TABLE materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  subject text NOT NULL,
  title text NOT NULL,
  text text NOT NULL,
  chars int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX materials_user ON materials (user_id, created_at DESC);
