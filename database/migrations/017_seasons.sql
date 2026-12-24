-- Commemorative season badges a user has earned (e.g. 'xmas2026'), shown on their profile.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS seasons text[] NOT NULL DEFAULT '{}';
