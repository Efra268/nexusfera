CREATE EXTENSION IF NOT EXISTS vector;

-- Identity ------------------------------------------------------------------
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned')),
  suspended_until timestamptz,
  birthdate date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE profiles (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  handle text NOT NULL CHECK (handle ~ '^[a-z0-9_]{3,24}$'),
  name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  avatar_id uuid,
  country text NOT NULL DEFAULT '',
  locale text NOT NULL DEFAULT 'es' CHECK (locale IN ('es','en','fr')),
  interests text[] NOT NULL DEFAULT '{}',
  show_presence boolean NOT NULL DEFAULT true,
  read_receipts boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz
);
CREATE UNIQUE INDEX profiles_handle_uq ON profiles (handle);

-- Evidence of what each person accepted, and when.
CREATE TABLE consents (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL,
  version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, version)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_ix ON sessions (user_id);

CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX follows_followee_ix ON follows (followee_id);

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_ix ON blocks (blocked_id);

-- Communities ---------------------------------------------------------------
CREATE TABLE communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,40}$'),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  topic text NOT NULL DEFAULT 'general',
  is_private boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE community_members (
  community_id uuid NOT NULL REFERENCES communities ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('pending','member','moderator','owner')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
CREATE INDEX community_members_user_ix ON community_members (user_id);

-- Media & posts -------------------------------------------------------------
CREATE TABLE media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('image','video')),
  mime text NOT NULL,
  bytes int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profiles ADD CONSTRAINT profiles_avatar_fk FOREIGN KEY (avatar_id) REFERENCES media ON DELETE SET NULL;

CREATE TABLE posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  community_id uuid REFERENCES communities ON DELETE CASCADE,
  repost_of uuid REFERENCES posts ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'und',
  topic text NOT NULL DEFAULT 'general',
  tags text[] NOT NULL DEFAULT '{}',
  hidden_at timestamptz,
  embedding vector(384),
  embedding_model text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_created_ix ON posts (created_at DESC);
CREATE INDEX posts_author_ix ON posts (author_id, created_at DESC);
CREATE INDEX posts_community_ix ON posts (community_id, created_at DESC);
CREATE INDEX posts_tags_ix ON posts USING gin (tags);
CREATE INDEX posts_fts_ix ON posts USING gin (to_tsvector('simple', body));
CREATE UNIQUE INDEX posts_repost_uq ON posts (author_id, repost_of) WHERE repost_of IS NOT NULL AND body = '';
CREATE INDEX posts_repost_ix ON posts (repost_of);

CREATE TABLE post_media (
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media ON DELETE CASCADE,
  position int NOT NULL,
  PRIMARY KEY (post_id, media_id)
);
CREATE INDEX post_media_media_ix ON post_media (media_id);
CREATE TABLE poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  position int NOT NULL,
  label text NOT NULL,
  UNIQUE (post_id, position),
  UNIQUE (post_id, id)
);
CREATE TABLE poll_votes (
  post_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  option_id uuid NOT NULL,
  PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id, option_id) REFERENCES poll_options (post_id, id) ON DELETE CASCADE
);
CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  parent_id uuid REFERENCES comments ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  body text NOT NULL,
  hidden_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_post_ix ON comments (post_id, created_at);
CREATE TABLE reactions (
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('like','insight','love','laugh','disagree')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX reactions_user_ix ON reactions (user_id, created_at DESC);
CREATE TABLE bookmarks (
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX bookmarks_user_ix ON bookmarks (user_id, created_at DESC);

-- Recommendations -----------------------------------------------------------
-- One row per (user, post): what the person did with it. Feeds the ranking.
CREATE TABLE post_signals (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  views int NOT NULL DEFAULT 0,
  read_ms int NOT NULL DEFAULT 0,
  not_interested boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE TABLE feed_preferences (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  personalized boolean NOT NULL DEFAULT true,
  diversity int NOT NULL DEFAULT 50 CHECK (diversity BETWEEN 0 AND 100),
  freshness int NOT NULL DEFAULT 50 CHECK (freshness BETWEEN 0 AND 100),
  learning int NOT NULL DEFAULT 50 CHECK (learning BETWEEN 0 AND 100),
  muted_topics text[] NOT NULL DEFAULT '{}'
);

-- Messaging -----------------------------------------------------------------
CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('direct','group','channel')),
  title text NOT NULL DEFAULT '',
  direct_key text UNIQUE,
  created_by uuid REFERENCES users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE conversation_members (
  conversation_id uuid NOT NULL REFERENCES conversations ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','owner')),
  last_read_at timestamptz NOT NULL DEFAULT 'epoch',
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX conversation_members_user_ix ON conversation_members (user_id);
CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations ON DELETE CASCADE,
  sender_id uuid REFERENCES users ON DELETE SET NULL,
  body text NOT NULL DEFAULT '',
  media_id uuid REFERENCES media ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX messages_conv_ix ON messages (conversation_id, created_at DESC);
CREATE INDEX messages_media_ix ON messages (media_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  actor_id uuid REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL,
  target text NOT NULL DEFAULT '',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_ix ON notifications (user_id, created_at DESC);

-- AI ------------------------------------------------------------------------
CREATE TABLE ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  summarized_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_conversations_user_ix ON ai_conversations (user_id, updated_at DESC);
CREATE TABLE ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES ai_conversations ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  agents text[] NOT NULL DEFAULT '{}',
  model text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ai_messages_conv_ix ON ai_messages (conversation_id, created_at);
-- One run = one request to the orchestrator; it holds the envelopes agents exchanged.
CREATE TABLE agent_runs (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  conversation_id uuid REFERENCES ai_conversations ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('running','done','partial','failed','cancelled')),
  plan jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX agent_runs_created_ix ON agent_runs (created_at DESC);
CREATE TABLE agent_messages (
  id uuid PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES agent_runs ON DELETE CASCADE,
  reply_to uuid,
  sender text NOT NULL,
  recipient text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('task','result','error')),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX agent_messages_run_ix ON agent_messages (run_id, created_at);
CREATE TABLE ai_usage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  run_id uuid,
  purpose text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  cost_usd numeric(12,6),
  latency_ms int NOT NULL DEFAULT 0,
  ok boolean NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_created_ix ON ai_usage (created_at DESC);
CREATE TABLE translations (
  post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
  lang text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, lang)
);

-- Education -----------------------------------------------------------------
CREATE TABLE quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  subject text NOT NULL,
  topic text NOT NULL,
  level text NOT NULL,
  questions jsonb NOT NULL,
  answers int[],
  score int,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX quizzes_user_ix ON quizzes (user_id, created_at DESC);

-- News ----------------------------------------------------------------------
CREATE TABLE news_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL UNIQUE,
  source text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  lang text NOT NULL,
  category text NOT NULL,
  is_opinion boolean NOT NULL DEFAULT false,
  published_at timestamptz NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  embedding vector(384),
  embedding_model text
);
CREATE INDEX news_published_ix ON news_articles (published_at DESC);

-- Governance & security -----------------------------------------------------
CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES users ON DELETE SET NULL,   -- NULL = raised by the safety rules
  target_kind text NOT NULL CHECK (target_kind IN ('post','comment','message','user')),
  target_id uuid NOT NULL,
  target_user_id uuid REFERENCES users ON DELETE CASCADE,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  evidence text NOT NULL DEFAULT '',                      -- snapshot at report time
  priority int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX reports_queue_ix ON reports (status, priority DESC, created_at);
CREATE TABLE moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  moderator_id uuid REFERENCES users ON DELETE SET NULL,
  target_user_id uuid REFERENCES users ON DELETE CASCADE,
  report_id uuid REFERENCES reports ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('dismiss','hide_content','suspend','ban','reinstate')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX appeals_open_uq ON appeals (user_id) WHERE status = 'open';
CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  event text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warning','critical')),
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_ix ON audit_log (created_at DESC);
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  hits int NOT NULL,
  resets_at timestamptz NOT NULL
);
CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
