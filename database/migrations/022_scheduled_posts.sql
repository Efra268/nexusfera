-- Scheduled posts: a post with scheduled_at in the future is visible only to its
-- author until that time, then appears for everyone. created_at is set to the
-- scheduled time so it sorts into feeds at the right moment.
ALTER TABLE posts ADD COLUMN scheduled_at timestamptz;
CREATE INDEX posts_scheduled_ix ON posts (scheduled_at) WHERE scheduled_at IS NOT NULL;
