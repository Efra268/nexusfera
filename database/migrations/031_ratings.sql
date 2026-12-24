-- In-app store rating: one per user (they can update it), surfaced only to admins.
CREATE TABLE app_ratings (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  stars int NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
