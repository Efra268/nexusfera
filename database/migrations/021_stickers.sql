-- Stickers: a reference string ("p:<name>" for a built-in, "m:<media uuid>" for a
-- user-created one) can ride along with a comment or a message. Users save their
-- own stickers (an uploaded image) for reuse.
ALTER TABLE comments ADD COLUMN sticker text;
ALTER TABLE messages ADD COLUMN sticker text;
CREATE TABLE stickers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stickers_owner_ix ON stickers (owner_id, created_at DESC);
