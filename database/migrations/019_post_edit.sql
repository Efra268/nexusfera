-- Let authors edit their own posts; a non-null edited_at marks a post as edited.
ALTER TABLE posts ADD COLUMN edited_at timestamptz;
