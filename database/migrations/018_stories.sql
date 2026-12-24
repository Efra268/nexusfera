-- Stories: short-lived posts (24h) shown as a ring on the author's avatar.
CREATE TABLE IF NOT EXISTS stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('image','video')),
  -- public: anyone who may see the profile; followers: approved followers; close: best friends; select: a chosen list.
  audience text NOT NULL DEFAULT 'public' CHECK (audience IN ('public','followers','close','select')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
CREATE INDEX IF NOT EXISTS stories_author_ix ON stories (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stories_fresh_ix ON stories (expires_at);

-- The chosen viewers when a story's audience is 'select'.
CREATE TABLE IF NOT EXISTS story_audience (
  story_id uuid NOT NULL REFERENCES stories ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (story_id, user_id)
);

-- Who has seen a story (for the view count and the viewer list).
CREATE TABLE IF NOT EXISTS story_views (
  story_id uuid NOT NULL REFERENCES stories ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);
CREATE INDEX IF NOT EXISTS story_views_story_ix ON story_views (story_id);
