-- App installs: one row per device that installs NEXUSFERA as an app (PWA) and opens it.
-- Recorded from the client on the browser's appinstalled event or the first standalone launch.
-- user_id is null when the installer was not signed in; the admin overview counts the rows.
CREATE TABLE IF NOT EXISTS app_installs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  platform text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_installs_created_ix ON app_installs (created_at);
