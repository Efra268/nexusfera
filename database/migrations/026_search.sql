-- Hybrid search (keyword + meaning) over communities and study materials.
-- Mirrors how posts and news_articles already carry an embedding + full-text index.
ALTER TABLE communities ADD COLUMN embedding vector(384);
ALTER TABLE communities ADD COLUMN embedding_model text;
ALTER TABLE materials ADD COLUMN embedding vector(384);
ALTER TABLE materials ADD COLUMN embedding_model text;

CREATE INDEX communities_fts_ix ON communities USING gin (to_tsvector('simple', name || ' ' || description));
CREATE INDEX materials_fts_ix ON materials USING gin (to_tsvector('simple', title || ' ' || subject));
