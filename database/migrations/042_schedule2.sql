-- Productividad Estudiantil: class cycles + exam dates with early reminders.
-- Extends class_slots (038) with the enrolment cycle, modality, teacher and a validity range, and adds
-- a dedicated exams table linked to a class. Read/written by modules/education/productivity.ts; exam
-- reminders are delivered by the durable queue job exam.reminders (modules/jobs/handlers.ts).

-- Class cycle / validity window and extra fields. location (038) stays as the room/building.
ALTER TABLE class_slots ADD COLUMN modality   text NOT NULL DEFAULT 'presential'; -- 'virtual' | 'presential'
ALTER TABLE class_slots ADD COLUMN teacher    text NOT NULL DEFAULT '';
ALTER TABLE class_slots ADD COLUMN start_date date;
ALTER TABLE class_slots ADD COLUMN end_date   date;

-- hora_fin > hora_inicio: nudge any legacy equal/invalid rows so the strict check can be added.
UPDATE class_slots SET end_min = start_min + 1 WHERE end_min <= start_min;
ALTER TABLE class_slots ADD CONSTRAINT class_slots_time_ck CHECK (end_min > start_min);
-- fecha_fin >= fecha_inicio when both are set.
ALTER TABLE class_slots ADD CONSTRAINT class_slots_dates_ck
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date);

-- Exams tied to a class (class_id is kept nullable: the class may be deleted, the exam stays).
-- offsets/reminded are lead times in MINUTES before `at`; default 7 days, 3 days, 24 hours.
CREATE TABLE exams (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  class_id   uuid REFERENCES class_slots ON DELETE SET NULL,
  title      text NOT NULL,
  subject    text NOT NULL DEFAULT 'general',
  at         timestamptz NOT NULL,
  location   text NOT NULL DEFAULT '',
  note       text NOT NULL DEFAULT '',
  remind     boolean NOT NULL DEFAULT true,
  offsets    int[] NOT NULL DEFAULT '{10080,4320,1440}',
  reminded   int[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exams_user_ix ON exams (user_id, at);
-- The exam reminder scan runs every few minutes: keep only exams still awaiting a push.
CREATE INDEX exams_remind_ix ON exams (at) WHERE remind;
