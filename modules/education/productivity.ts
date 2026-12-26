import { one, q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { bumpStreak, deckFromText } from './flashcards';
import { summarizeText } from './education';

/**
 * Productividad Estudiantil (Fase A): a private study notebook and to-do list.
 * Notes are Markdown, may link to an uploaded material, and can be turned into flashcards or a
 * summary by NexusIA (which spends the Learn AI pool). Tasks carry a priority, subject and due date.
 * Everything here belongs to one user and is never exposed to anyone else.
 */

// ── Notes ────────────────────────────────────────────────────────────────────
export const listNotes = (me: Me) =>
  q(`SELECT id, title, body, material_id, created_at, updated_at FROM notes WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 300`, [me.id]);

/** Confirm a material belongs to this user, so a note can only link to the owner's own material. */
async function ownMaterial(me: Me, materialId: string | null | undefined): Promise<string | null> {
  if (!materialId) return null;
  const m = await one('SELECT 1 FROM materials WHERE id=$1 AND user_id=$2', [materialId, me.id]);
  if (!m) throw new AppError(404, 'not_found');
  return materialId;
}

export async function createNote(me: Me, i: { title: string; body: string; materialId?: string }) {
  const material = await ownMaterial(me, i.materialId);
  const [n] = await q('INSERT INTO notes(user_id,title,body,material_id) VALUES ($1,$2,$3,$4) RETURNING id, title, body, material_id, created_at, updated_at',
    [me.id, i.title.slice(0, 200), i.body.slice(0, 20000), material]);
  return n;
}

export async function updateNote(me: Me, id: string, i: { title?: string; body?: string; materialId?: string | null }) {
  const material = i.materialId === undefined ? undefined : await ownMaterial(me, i.materialId);
  const [n] = await q(
    `UPDATE notes SET
       title = COALESCE($3, title),
       body = COALESCE($4, body),
       material_id = CASE WHEN $5 THEN $6 ELSE material_id END,
       updated_at = now()
     WHERE id=$1 AND user_id=$2
     RETURNING id, title, body, material_id, created_at, updated_at`,
    [id, me.id, i.title?.slice(0, 200) ?? null, i.body?.slice(0, 20000) ?? null, i.materialId !== undefined, material]);
  if (!n) throw new AppError(404, 'not_found');
  return n;
}

export async function deleteNote(me: Me, id: string) {
  const [n] = await q('DELETE FROM notes WHERE id=$1 AND user_id=$2 RETURNING id', [id, me.id]);
  if (!n) throw new AppError(404, 'not_found');
  return { ok: true };
}

async function noteOf(me: Me, id: string): Promise<{ title: string; body: string }> {
  const n = await one<{ title: string; body: string }>('SELECT title, body FROM notes WHERE id=$1 AND user_id=$2', [id, me.id]);
  if (!n) throw new AppError(404, 'not_found');
  if (!n.body.trim()) throw new AppError(422, 'empty_material');
  return n;
}
/** An untitled note is called by its first line, whatever language it is in. */
const nameOf = (n: { title: string; body: string }) => n.title.trim() || n.body.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 80);
/** Turn a note into a flashcard deck with NexusIA (spends the Learn pool). */
export async function noteToFlashcards(me: Me, id: string) {
  const n = await noteOf(me, id);
  return deckFromText(me, { title: nameOf(n).slice(0, 120), text: `${n.title}\n\n${n.body}` });
}
/** Turn a note into a key-points summary with NexusIA (spends the Learn pool). */
export async function noteToSummary(me: Me, id: string) {
  const n = await noteOf(me, id);
  return summarizeText(me, { title: nameOf(n), subject: 'general', text: n.body, mode: 'points' });
}

// ── Tasks ────────────────────────────────────────────────────────────────────
const PRIORITY = new Set(['low', 'med', 'high']);
const KIND = new Set(['task', 'exam']);
export const listTasks = (me: Me) =>
  q(`SELECT id, title, subject, priority, kind, due_at, done, remind FROM study_tasks
     WHERE user_id=$1 ORDER BY done, due_at NULLS LAST, created_at DESC LIMIT 400`, [me.id]);

export async function createTask(me: Me, i: { title: string; subject?: string; priority?: string; kind?: string; dueAt?: string | null; remind?: boolean }) {
  const priority = PRIORITY.has(i.priority ?? '') ? i.priority! : 'med';
  const kind = KIND.has(i.kind ?? '') ? i.kind! : 'task';
  const [t] = await q(
    `INSERT INTO study_tasks(user_id,title,subject,priority,kind,due_at,remind)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, title, subject, priority, kind, due_at, done, remind`,
    [me.id, i.title.slice(0, 300), (i.subject ?? 'general').slice(0, 40), priority, kind, i.dueAt ?? null, !!i.remind && !!i.dueAt]);
  return t;
}

export async function updateTask(me: Me, id: string, i: { title?: string; subject?: string; priority?: string; kind?: string; dueAt?: string | null; done?: boolean; remind?: boolean }) {
  const priority = i.priority !== undefined && PRIORITY.has(i.priority) ? i.priority : null;
  const kind = i.kind !== undefined && KIND.has(i.kind) ? i.kind : null;
  const [t] = await q(
    `UPDATE study_tasks SET
       title = COALESCE($3, title),
       subject = COALESCE($4, subject),
       priority = COALESCE($5, priority),
       kind = COALESCE($6, kind),
       due_at = CASE WHEN $7 THEN $8 ELSE due_at END,
       done = COALESCE($9, done),
       remind = COALESCE($10, remind)
     WHERE id=$1 AND user_id=$2
     RETURNING id, title, subject, priority, kind, due_at, done, remind`,
    [id, me.id, i.title?.slice(0, 300) ?? null, i.subject?.slice(0, 40) ?? null, priority, kind,
      i.dueAt !== undefined, i.dueAt ?? null, i.done ?? null, i.remind ?? null]);
  if (!t) throw new AppError(404, 'not_found');
  return t;
}

export async function deleteTask(me: Me, id: string) {
  const [t] = await q('DELETE FROM study_tasks WHERE id=$1 AND user_id=$2 RETURNING id', [id, me.id]);
  if (!t) throw new AppError(404, 'not_found');
  return { ok: true };
}

// ── Weekly schedule (classes) ─────────────────────────────────────────────────
export const listClasses = (me: Me) =>
  q(`SELECT id, subject, title, weekday, start_min, end_min, location FROM class_slots
     WHERE user_id=$1 ORDER BY weekday, start_min`, [me.id]);

type ClassIn = { subject?: string; title?: string; weekday: number; startMin: number; endMin: number; location?: string };
export async function createClass(me: Me, i: ClassIn) {
  const [c] = await q(
    `INSERT INTO class_slots(user_id,subject,title,weekday,start_min,end_min,location)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, subject, title, weekday, start_min, end_min, location`,
    [me.id, (i.subject ?? 'general').slice(0, 40), (i.title ?? '').slice(0, 120), i.weekday, i.startMin, Math.max(i.endMin, i.startMin), (i.location ?? '').slice(0, 120)]);
  return c;
}
export async function updateClass(me: Me, id: string, i: Partial<ClassIn>) {
  const [c] = await q(
    `UPDATE class_slots SET
       subject = COALESCE($3, subject),
       title = COALESCE($4, title),
       weekday = COALESCE($5, weekday),
       start_min = COALESCE($6, start_min),
       end_min = COALESCE($7, end_min),
       location = COALESCE($8, location)
     WHERE id=$1 AND user_id=$2
     RETURNING id, subject, title, weekday, start_min, end_min, location`,
    [id, me.id, i.subject?.slice(0, 40) ?? null, i.title?.slice(0, 120) ?? null,
      i.weekday ?? null, i.startMin ?? null, i.endMin ?? null, i.location?.slice(0, 120) ?? null]);
  if (!c) throw new AppError(404, 'not_found');
  return c;
}
export async function deleteClass(me: Me, id: string) {
  const [c] = await q('DELETE FROM class_slots WHERE id=$1 AND user_id=$2 RETURNING id', [id, me.id]);
  if (!c) throw new AppError(404, 'not_found');
  return { ok: true };
}

/** The weekly grid of classes plus the next upcoming exams and deliverables (study_tasks with a due date). */
export async function scheduleView(me: Me) {
  const classes = await listClasses(me);
  const upcoming = await q(
    `SELECT id, title, subject, priority, kind, due_at, remind FROM study_tasks
     WHERE user_id=$1 AND NOT done AND due_at IS NOT NULL AND due_at >= now() - interval '1 day'
     ORDER BY due_at LIMIT 50`, [me.id]);
  return { classes, upcoming };
}

// ── Reminders (Postgres queue → Web Push) ─────────────────────────────────────
/** Pending reminders: tasks/exams with remind on, not yet reminded, within their lead window.
 *  Exams are reminded 24h ahead, other tasks 3h ahead. Returns the user's locale for the message. */
export const pendingReminders = () =>
  q<{ id: string; user_id: string; title: string; kind: string; locale: string }>(
    `SELECT t.id, t.user_id, t.title, t.kind, pr.locale
     FROM study_tasks t JOIN profiles pr ON pr.user_id = t.user_id
     WHERE t.remind AND NOT t.reminded AND NOT t.done AND t.due_at IS NOT NULL
       AND t.due_at <= now() + (CASE WHEN t.kind='exam' THEN interval '24 hours' ELSE interval '3 hours' END)
       AND t.due_at >= now() - interval '2 days'
     LIMIT 200`);
/** Mark reminders as delivered so the scan never sends them twice. */
export async function markReminded(ids: string[]) {
  if (ids.length) await q('UPDATE study_tasks SET reminded = true WHERE id = ANY($1)', [ids]);
}

// ── Pomodoro / focus log ──────────────────────────────────────────────────────
/** Today's focus minutes (the user's local day), all-time total and the daily study streak (shared with Aprender). */
export async function focusStats(me: Me) {
  const [row] = await q<{ today: number; total: number }>(
    `SELECT
       COALESCE(SUM(minutes) FILTER (WHERE (created_at AT TIME ZONE $2::text)::date = (now() AT TIME ZONE $2::text)::date), 0)::int AS today,
       COALESCE(SUM(minutes), 0)::int AS total
     FROM focus_sessions WHERE user_id = $1`, [me.id, me.timezone]);
  const s = await one<{ current: number; longest: number }>('SELECT current, longest FROM study_streaks WHERE user_id = $1', [me.id]);
  return { today: row.today, total: row.total, streak: { current: s?.current ?? 0, longest: s?.longest ?? 0 } };
}
/** Record a completed Pomodoro focus block; it bumps the daily study streak like a flashcard review. */
export async function recordFocus(me: Me, minutes: number) {
  const m = Math.max(1, Math.min(240, Math.round(minutes)));
  await q('INSERT INTO focus_sessions(user_id, minutes) VALUES ($1, $2)', [me.id, m]);
  await bumpStreak(me);
  return focusStats(me);
}
