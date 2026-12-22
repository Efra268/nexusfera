ALTER TABLE messages ADD COLUMN pinned_at timestamptz, ADD COLUMN pinned_by uuid REFERENCES users ON DELETE SET NULL;
CREATE INDEX messages_pinned_ix ON messages (conversation_id) WHERE pinned_at IS NOT NULL;
ALTER TABLE profiles ADD COLUMN pinned_post uuid REFERENCES posts ON DELETE SET NULL;
