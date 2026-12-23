-- Media bytes live in the database so they survive restarts and redeploys
-- (hosts like Render wipe the local disk on every restart). Each row is one
-- file or one 4 MiB part, keyed exactly like the on-disk storage backend.
CREATE TABLE blobs (
  key text PRIMARY KEY,
  data bytea NOT NULL
);
