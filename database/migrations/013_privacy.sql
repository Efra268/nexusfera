-- Account & audience privacy.
-- private: a private account's posts are seen only by approved followers; new follows wait for approval.
-- followers_public / following_public: whether anyone may open this user's follower / following list.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS private boolean NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS followers_public boolean NOT NULL DEFAULT true;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS following_public boolean NOT NULL DEFAULT true;

-- A follow of a private account stays pending until the followee approves it.
ALTER TABLE follows ADD COLUMN IF NOT EXISTS pending boolean NOT NULL DEFAULT false;

-- A post's audience: everyone, or only the author's close friends.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'public' CHECK (audience IN ('public','close'));

-- Each user's own "best friends" list, chosen per post as the close-friends audience.
CREATE TABLE IF NOT EXISTS close_friends (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);
CREATE INDEX IF NOT EXISTS close_friends_friend_ix ON close_friends (friend_id);
CREATE INDEX IF NOT EXISTS follows_pending_ix ON follows (followee_id) WHERE pending;
