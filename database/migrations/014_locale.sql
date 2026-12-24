-- The UI now offers eight languages, but profiles.locale still only allowed es/en/fr,
-- so saving pt/it/de/ru/ar failed with a server error. Widen the allowed set.
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_locale_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_locale_check CHECK (locale IN ('es','en','fr','pt','it','de','ru','ar'));
