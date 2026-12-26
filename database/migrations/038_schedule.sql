-- Productividad Estudiantil (Fase B): weekly class schedule. Exams and deliverables stay in
-- study_tasks (they have a one-off due_at); this table holds recurring weekly classes.
-- Read/written by modules/education/productivity.ts. Times are minutes from midnight, local to
-- the student (rendered in their timezone by the client); weekday is 0=Mon … 6=Sun.
CREATE TABLE class_slots (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  subject    text NOT NULL DEFAULT 'general',
  title      text NOT NULL DEFAULT '',
  weekday    int  NOT NULL,
  start_min  int  NOT NULL,
  end_min    int  NOT NULL,
  location   text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX class_slots_user_ix ON class_slots (user_id, weekday, start_min);
