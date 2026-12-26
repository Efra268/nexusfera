import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { notify } from '../social-network/notifications';
import { ids } from '../social-network/feed';
import { hydrate, mustSee } from '../social-network/posts';

export type QuestionFilter = 'open' | 'solved';
/** A community's questions, newest first: all of them, only those without a verified solution, or only the solved ones. */
export async function listQuestions(viewer: string, communityId: string, filter?: QuestionFilter) {
  const solved = `EXISTS (SELECT 1 FROM comments s WHERE s.id=p.solution_id AND s.hidden_at IS NULL)`;
  return ids(viewer, `p.community_id=$2 AND p.kind='question' ${filter === 'solved' ? `AND ${solved}` : filter === 'open' ? `AND NOT ${solved}` : ''}`, [communityId]);
}

/**
 * Verify an answer as the solution of a question, or clear it (null). Only the person who asked and the
 * community's staff may do it. Staff cannot verify their own answer to someone else's question, and an AI
 * answer can never carry the "verified" seal.
 */
export async function setSolution(me: Me, postId: string, commentId: string | null) {
  await mustSee(me.id, postId);
  const p = await one<{ asker: boolean; staff: boolean }>(
    `SELECT p.author_id=$2 AS asker, EXISTS (SELECT 1 FROM community_members m WHERE m.community_id=p.community_id AND m.user_id=$2 AND m.role IN ('owner','moderator')) AS staff
     FROM posts p WHERE p.id=$1 AND p.kind='question'`, [postId, me.id]);
  if (!p) throw new AppError(404, 'not_found');
  if (!p.asker && !p.staff) throw new AppError(403, 'forbidden');
  if (!commentId) await q('UPDATE posts SET solution_id=NULL, solved_by=NULL WHERE id=$1', [postId]);
  else {
    const c = await one<{ author_id: string }>('SELECT author_id FROM comments WHERE id=$1 AND post_id=$2 AND parent_id IS NULL AND hidden_at IS NULL AND NOT ai', [commentId, postId]);
    if (!c) throw new AppError(404, 'not_found');
    if (c.author_id === me.id && !p.asker) throw new AppError(403, 'own_answer');
    await q('UPDATE posts SET solution_id=$2, solved_by=$3 WHERE id=$1', [postId, commentId, me.id]);
    await notify(c.author_id, me.id, 'solution', `/p/${postId}`);
  }
  return (await hydrate(me.id, [postId]))[0];
}
