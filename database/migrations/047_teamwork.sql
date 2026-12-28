-- Group assignments, inside a community or a group chat (never in the encrypted direct chats).
CREATE TABLE group_works (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid REFERENCES communities(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE,
  title text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  due_at timestamptz,
  draft text NOT NULL DEFAULT '', -- last version with the tone unified by the assistant
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((community_id IS NULL) <> (conversation_id IS NULL))
);
CREATE INDEX group_works_community ON group_works (community_id, updated_at DESC) WHERE community_id IS NOT NULL;
CREATE INDEX group_works_conversation ON group_works (conversation_id, updated_at DESC) WHERE conversation_id IS NOT NULL;

-- `version` stops one person's save from silently overwriting another's.
CREATE TABLE group_work_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id uuid NOT NULL REFERENCES group_works(id) ON DELETE CASCADE,
  position int NOT NULL,
  heading text NOT NULL,
  assignee uuid REFERENCES users(id) ON DELETE SET NULL,
  due_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'review', 'done')),
  content text NOT NULL DEFAULT '',
  refs text NOT NULL DEFAULT '',
  version int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX group_work_sections_work ON group_work_sections (work_id, position);
CREATE INDEX group_work_sections_assignee ON group_work_sections (assignee) WHERE assignee IS NOT NULL;

-- Presentation rehearsals live with the other academic sessions.
ALTER TABLE academic_sessions DROP CONSTRAINT academic_sessions_kind_check;
ALTER TABLE academic_sessions ADD CONSTRAINT academic_sessions_kind_check CHECK (kind IN ('exam', 'lab', 'task', 'talk'));
