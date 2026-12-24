-- Each profile can set a background/cover image shown behind the header.
-- When none is set, the app draws a built-in custom design, so every profile looks finished.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cover_id text;
