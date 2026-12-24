-- A comment may carry one image. Dropping the media leaves the comment, just without its photo.
ALTER TABLE comments ADD COLUMN media_id uuid REFERENCES media ON DELETE SET NULL;
