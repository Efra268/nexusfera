-- Phase 2: @NexusIA in non-encrypted comments, groups and channels.
-- Mark AI-authored comments and messages so the UI can label them and the AI never answers itself.
ALTER TABLE comments ADD COLUMN IF NOT EXISTS ai boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS ai boolean NOT NULL DEFAULT false;

-- The NexusIA system account that posts the AI's answers in a thread. Login is impossible
-- (placeholder hash, non-deliverable email); it is never a conversation member, and only the
-- server ever writes as it. Encrypted (E2EE) chats are never read, so it never posts there.
INSERT INTO users (id, email, password_hash, role, birthdate)
VALUES ('00000000-0000-0000-0000-00000000a1a1', 'nexusia@system.nexusfera.invalid', 'x', 'user', '2000-01-01')
ON CONFLICT (id) DO NOTHING;
INSERT INTO profiles (user_id, handle, name, bio, locale)
VALUES ('00000000-0000-0000-0000-00000000a1a1', 'nexusia', 'NexusIA', 'Asistente de NEXUSFERA', 'es')
ON CONFLICT (user_id) DO NOTHING;
