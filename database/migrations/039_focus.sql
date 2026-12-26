-- Productividad Estudiantil (Fase C): Pomodoro focus log. Each completed focus block is one row,
-- read/written by modules/education/productivity.ts (recordFocus / focusStats). Completing a block
-- also bumps the shared daily study streak (study_streaks), so focus counts toward the Learn streak.
CREATE TABLE focus_sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  minutes    int  NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX focus_sessions_user_ix ON focus_sessions (user_id, created_at DESC);
