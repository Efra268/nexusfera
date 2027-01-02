-- People added to a group later see it from that moment, not its earlier history.
ALTER TABLE conversation_members ADD COLUMN joined_at timestamptz NOT NULL DEFAULT 'epoch';
