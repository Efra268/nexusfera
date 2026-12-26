-- Indexes missing for queries added by recent migrations, plus the unread counter polled by every open tab.
-- Aporte Intelectual counts a person's comments; account deletion and data export also look them up by author.
CREATE INDEX comments_author_ix ON comments (author_id);
-- Foreign keys without an index: deleting the parent row scanned the whole table.
CREATE INDEX comments_parent_ix ON comments (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX comments_media_ix ON comments (media_id) WHERE media_id IS NOT NULL;
CREATE INDEX notes_material_ix ON notes (material_id) WHERE material_id IS NOT NULL;
CREATE INDEX decks_material_ix ON decks (material_id) WHERE material_id IS NOT NULL;
-- The reminder scan runs every few minutes over everyone's tasks: keep only the ones still pending.
CREATE INDEX study_tasks_remind_ix ON study_tasks (due_at) WHERE remind AND NOT reminded AND NOT done;
-- Unread badge and the "already alerted" check in notify().
CREATE INDEX notifications_unread_ix ON notifications (user_id) WHERE read_at IS NULL;
-- Exact prefixes of their tables' primary keys: they only slowed down every like and every view.
DROP INDEX IF EXISTS comment_likes_comment_ix;
DROP INDEX IF EXISTS post_views_post_ix;
DROP INDEX IF EXISTS story_views_story_ix;
