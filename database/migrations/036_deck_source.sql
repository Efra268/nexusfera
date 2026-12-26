-- Track where a cloned deck came from, so a creator's "Aporte Intelectual" can count how many of
-- their shared decks others have cloned. Null for original decks. Written by flashcards.cloneDeck,
-- read by people.academicProfile.
ALTER TABLE decks ADD COLUMN IF NOT EXISTS source_deck_id uuid REFERENCES decks(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS decks_source_ix ON decks (source_deck_id) WHERE source_deck_id IS NOT NULL;
