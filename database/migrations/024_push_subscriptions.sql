-- Web Push (PWA) subscriptions: one row per browser/device a person allowed notifications on.
CREATE TABLE push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  ua text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user_ix ON push_subscriptions (user_id);

-- Per-person alert preferences, read with defaults (absent key = on). Keys: enabled, social, messages.
ALTER TABLE profiles ADD COLUMN push_prefs jsonb NOT NULL DEFAULT '{}'::jsonb;
