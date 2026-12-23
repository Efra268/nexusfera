-- Profile: occupation, and (for students) their university.
ALTER TABLE profiles ADD COLUMN occupation text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN university text NOT NULL DEFAULT '';
