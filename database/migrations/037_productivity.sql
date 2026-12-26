-- Productividad Estudiantil (Fase A): private notes (Markdown) and a to-do list with priority,
-- subject and due date. Each row belongs to one user and is read/written by
-- modules/education/productivity.ts. Notes may link to a study material.
CREATE TABLE notes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title       text NOT NULL DEFAULT '',
  body        text NOT NULL DEFAULT '',
  material_id uuid REFERENCES materials ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notes_user_ix ON notes (user_id, updated_at DESC);

CREATE TABLE study_tasks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title      text NOT NULL,
  subject    text NOT NULL DEFAULT 'general',
  priority   text NOT NULL DEFAULT 'med',   -- 'low' | 'med' | 'high'
  kind       text NOT NULL DEFAULT 'task',  -- 'task' | 'exam'
  due_at     timestamptz,
  done       boolean NOT NULL DEFAULT false,
  remind     boolean NOT NULL DEFAULT false,
  reminded   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_tasks_user_ix ON study_tasks (user_id, done, due_at);
