-- Regional news: a national/regional article's world region (hispano, europe, africa, asia,
-- oceania, northam). Derived from the publisher's country, or set directly on pan-regional
-- sources. Nullable, so international and existing rows stay valid.
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS region text;
CREATE INDEX IF NOT EXISTS news_region_ix ON news_articles (region) WHERE region IS NOT NULL;
