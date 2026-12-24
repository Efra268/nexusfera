-- National news: tag each article with the publisher's country (ISO-3166 alpha-2).
-- Nullable, so international articles and existing rows stay valid. (users.country already exists.)
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS country text;
CREATE INDEX IF NOT EXISTS news_country_ix ON news_articles (country) WHERE country IS NOT NULL;
