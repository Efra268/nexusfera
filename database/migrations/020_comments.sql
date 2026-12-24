-- Comments can be liked and edited.
ALTER TABLE comments ADD COLUMN edited_at timestamptz;
CREATE TABLE comment_likes (
  comment_id uuid NOT NULL REFERENCES comments ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX comment_likes_comment_ix ON comment_likes (comment_id);
