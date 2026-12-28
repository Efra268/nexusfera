-- Academic assistance (/academic): long reports written section by section, plus exam drills,
-- lab templates and tutored tasks. Everything belongs to one account and goes with it.
CREATE TABLE academic_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  topic text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  locale text NOT NULL,
  search_status text NOT NULL DEFAULT 'off',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academic_reports_user ON academic_reports (user_id, updated_at DESC);

-- `summary` is the memory carried into the sections written afterwards.
CREATE TABLE academic_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES academic_reports(id) ON DELETE CASCADE,
  position int NOT NULL,
  heading text NOT NULL,
  brief text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academic_sections_report ON academic_sections (report_id, position);

-- `ref` is the marker used inside the text (S1, S2…). verified = the record exists in a registry.
CREATE TABLE academic_sources (
  report_id uuid NOT NULL REFERENCES academic_reports(id) ON DELETE CASCADE,
  ref text NOT NULL,
  data jsonb NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  PRIMARY KEY (report_id, ref)
);

-- kind: exam | lab | task. `data` includes answers and rubrics: the API only sends them after grading.
CREATE TABLE academic_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('exam', 'lab', 'task')),
  title text NOT NULL,
  data jsonb NOT NULL,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academic_sessions_user ON academic_sessions (user_id, kind, created_at DESC);
