-- Notas de Contexto Ético: one cached, AI-generated context card per post (debate/news topics).
-- It never hides or edits the post; it only adds neutral context beside it. One row per post,
-- in the post's own language. Written and read by modules/ai/context-note.ts.
CREATE TABLE IF NOT EXISTS post_context_notes (
  post_id      uuid PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  lang         text NOT NULL,
  summary      text NOT NULL,
  biases       jsonb NOT NULL DEFAULT '[]'::jsonb,
  perspectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  model        text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
