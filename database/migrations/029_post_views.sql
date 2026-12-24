-- Per-post unique viewers: one row per person who has seen a post, so counts are distinct people.
CREATE TABLE post_views (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, viewer_id)
);
CREATE INDEX post_views_post_ix ON post_views(post_id);
