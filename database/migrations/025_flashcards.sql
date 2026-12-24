-- Spaced-repetition flashcards (SM-2) built from study notes, plus daily study streaks.
CREATE TABLE decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title text NOT NULL,
  material_id uuid REFERENCES materials ON DELETE SET NULL,
  community_id uuid REFERENCES communities ON DELETE SET NULL, -- shared into this community, if any
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decks_owner_ix ON decks (owner_id, created_at DESC);
CREATE INDEX decks_community_ix ON decks (community_id) WHERE community_id IS NOT NULL;

CREATE TABLE flashcards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id uuid NOT NULL REFERENCES decks ON DELETE CASCADE,
  front text NOT NULL,
  back text NOT NULL,
  ease real NOT NULL DEFAULT 2.5,       -- SM-2 easiness factor (>= 1.3)
  interval_days int NOT NULL DEFAULT 0,  -- days until next review
  reps int NOT NULL DEFAULT 0,           -- consecutive successful reviews
  due timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX flashcards_due_ix ON flashcards (deck_id, due);

-- O(1) daily study streak, bumped on each flashcard review.
CREATE TABLE study_streaks (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  current int NOT NULL DEFAULT 0,
  longest int NOT NULL DEFAULT 0,
  last_day date
);
