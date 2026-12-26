-- Q&A in communities. A question is a post with kind='question'; its answers are its top-level
-- comments, so blocks, moderation, translation and private communities apply to them unchanged,
-- and the votes are the existing comment_likes. solution_id is the answer verified by the asker
-- or by community staff. Written by modules/communities/qa.ts, read by posts.hydrate.
ALTER TABLE posts ADD COLUMN kind text NOT NULL DEFAULT 'post' CHECK (kind IN ('post','question'));
ALTER TABLE posts ADD COLUMN solution_id uuid REFERENCES comments ON DELETE SET NULL;
ALTER TABLE posts ADD COLUMN solved_by uuid REFERENCES users ON DELETE SET NULL;
CREATE INDEX posts_questions_ix ON posts (community_id, created_at DESC) WHERE kind = 'question';
-- Serves "is this comment a solution?" (Aporte Intelectual) and the foreign key when a comment is deleted.
CREATE INDEX posts_solution_ix ON posts (solution_id) WHERE solution_id IS NOT NULL;
CREATE INDEX posts_solved_by_ix ON posts (solved_by) WHERE solved_by IS NOT NULL;
