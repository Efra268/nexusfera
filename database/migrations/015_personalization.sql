-- Each user picks their region (IANA time zone) for how dates and times are shown,
-- and an optional decorative frame around their avatar (seasonal, starting with Christmas).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/El_Salvador';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS frame text NOT NULL DEFAULT 'none';
