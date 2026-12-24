-- Cache of on-demand comment translations, one row per (comment, target language),
-- mirroring the post `translations` table so a comment is translated by AI only once per language.
CREATE TABLE comment_translations (
  comment_id uuid NOT NULL REFERENCES comments ON DELETE CASCADE,
  lang text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, lang)
);
