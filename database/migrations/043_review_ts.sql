-- Records when a flashcard was last reviewed, so an offline review replayed out of order (e.g. a
-- review made on one device while another already advanced the card) can be skipped instead of
-- applying SM-2 twice. See apps/web/lib/offline.ts for the conflict policy.
ALTER TABLE flashcards ADD COLUMN reviewed_at timestamptz;
