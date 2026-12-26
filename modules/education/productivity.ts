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
const CLASS_COLS = 'id, subject, title, weekday, start_min, end_min, location, modality, teacher, start_date, end_date';
export const listClasses = (me: Me) =>
  q(`SELECT ${CLASS_COLS} FROM class_slots WHERE user_id=$1 ORDER BY weekday, start_min`, [me.id]);

const MODALITY = new Set(['virtual', 'presential']);
type ClassIn = {
  subject?: string; title?: string; weekday: number; startMin: number; endMin: number;
  location?: string; modality?: string; teacher?: string; startDate?: string | null; endDate?: string | null;
};
/** hora_fin > hora_inicio and, when both are set, fecha_fin >= fecha_inicio (mirrors the DB CHECKs). */
function assertRange(startMin: number, endMin: number, startDate?: string | null, endDate?: string | null) {
  if (endMin <= startMin) throw new AppError(422, 'bad_time_range');
  if (startDate && endDate && endDate < startDate) throw new AppError(422, 'bad_date_range');
}
const mod = (m?: string) => (m && MODALITY.has(m) ? m : 'presential');
export async function createClass(me: Me, i: ClassIn) {
  assertRange(i.startMin, i.endMin, i.startDate, i.endDate);
  const [c] = await q(
    `INSERT INTO class_slots(user_id,subject,title,weekday,start_min,end_min,location,modality,teacher,start_date,end_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${CLASS_COLS}`,
    [me.id, (i.subject ?? 'general').slice(0, 40), (i.title ?? '').slice(0, 120), i.weekday, i.startMin, i.endMin,
      (i.location ?? '').slice(0, 120), mod(i.modality), (i.teacher ?? '').slice(0, 120), i.startDate ?? null, i.endDate ?? null]);
  return c;
}
export async function updateClass(me: Me, id: string, i: Partial<ClassIn>) {
  const [cur] = await q<{ start_min: number; end_min: number; start_date: string | null; end_date: string | null }>(
    'SELECT start_min, end_min, start_date, end_date FROM class_slots WHERE id=$1 AND user_id=$2', [id, me.id]);
  if (!cur) throw new AppError(404, 'not_found');
  assertRange(
    i.startMin ?? cur.start_min, i.endMin ?? cur.end_min,
    i.startDate === undefined ? cur.start_date : i.startDate,
    i.endDate === undefined ? cur.end_date : i.endDate);
  const [c] = await q(
    `UPDATE class_slots SET
       subject = COALESCE($3, subject), title = COALESCE($4, title), weekday = COALESCE($5, weekday),
       start_min = COALESCE($6, start_min), end_min = COALESCE($7, end_min), location = COALESCE($8, location),
       modality = COALESCE($9, modality), teacher = COALESCE($10, teacher),
       start_date = CASE WHEN $11::boolean THEN $12::date ELSE start_date END,
       end_date   = CASE WHEN $13::boolean THEN $14::date ELSE end_date END
     WHERE id=$1 AND user_id=$2 RETURNING ${CLASS_COLS}`,
    [id, me.id, i.subject?.slice(0, 40) ?? null, i.title?.slice(0, 120) ?? null, i.weekday ?? null,
      i.startMin ?? null, i.endMin ?? null, i.location?.slice(0, 120) ?? null,
      i.modality ? mod(i.modality) : null, i.teacher?.slice(0, 120) ?? null,
      i.startDate !== undefined, i.startDate ?? null, i.endDate !== undefined, i.endDate ?? null]);
  return c;
}
export async function deleteClass(me: Me, id: string) {
  const [c] = await q('DELETE FROM class_slots WHERE id=$1 AND user_id=$2 RETURNING id', [id, me.id]);
  if (!c) throw new AppError(404, 'not_found');
  return { ok: true };
}
/** Classes on the same weekday whose time range AND validity window overlap the given one — to WARN,
 *  never to block (two classes may legitimately share a slot across different cycles). */
export async function classOverlaps(me: Me, i: { weekday: number; startMin: number; endMin: number; startDate?: string | null; endDate?: string | null; excludeId?: string }) {
  const rows = await q(
    `SELECT ${CLASS_COLS} FROM class_slots
     WHERE user_id=$1 AND weekday=$2 AND ($3::uuid IS NULL OR id <> $3)
       AND start_min < $5 AND end_min > $4
       AND (start_date IS NULL OR $7::date IS NULL OR start_date <= $7)
       AND (end_date   IS NULL OR $6::date IS NULL OR end_date   >= $6)
     ORDER BY start_min`,
    [me.id, i.weekday, i.excludeId ?? null, i.startMin, i.endMin, i.startDate ?? null, i.endDate ?? null]);
  return { overlaps: rows };
}

// ── Exams (dates tied to a class, with early reminders) ─────────────────────────
const EXAM_COLS = 'id, class_id, title, subject, at, location, note, remind, offsets, reminded';
const OFFSETS_MAX = 6, OFFSET_MIN = 5, OFFSET_MAX = 60 * 24 * 60; // 5 min … 60 days ahead
const cleanOffsets = (o?: number[]) => {
  const set = [...new Set((o ?? [10080, 4320, 1440]).map((n) => Math.round(n)).filter((n) => n >= OFFSET_MIN && n <= OFFSET_MAX))];
  return (set.length ? set : [1440]).sort((a, b) => b - a).slice(0, OFFSETS_MAX);
};
export const listExams = (me: Me) =>
  q(`SELECT ${EXAM_COLS} FROM exams WHERE user_id=$1 ORDER BY at`, [me.id]);
type ExamIn = { title: string; subject?: string; classId?: string | null; at: string; location?: string; note?: string; remind?: boolean; offsets?: number[] };
export async function createExam(me: Me, i: ExamIn) {
  // Keep class_id to one of the student's own classes, so an exam never links to a stranger's slot.
  const classId = i.classId
    ? ((await q('SELECT id FROM class_slots WHERE id=$1 AND user_id=$2', [i.classId, me.id]))[0]?.id ?? null)
    : null;
  const [e] = await q(
    `INSERT INTO exams(user_id,class_id,title,subject,at,location,note,remind,offsets)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${EXAM_COLS}`,
    [me.id, classId, i.title.slice(0, 200), (i.subject ?? 'general').slice(0, 40), i.at,
      (i.location ?? '').slice(0, 120), (i.note ?? '').slice(0, 500), i.remind ?? true, cleanOffsets(i.offsets)]);
  return e;
}
export async function updateExam(me: Me, id: string, i: Partial<ExamIn>) {
  const classId = i.classId === undefined ? undefined
    : (i.classId ? ((await q('SELECT id FROM class_slots WHERE id=$1 AND user_id=$2', [i.classId, me.id]))[0]?.id ?? null) : null);
  // Editing the date or the offsets re-opens the reminder window: clear which offsets were already sent.
  const resetReminded = i.at !== undefined || i.offsets !== undefined;
  const [e] = await q(
    `UPDATE exams SET
       class_id = CASE WHEN $3::boolean THEN $4::uuid ELSE class_id END,
       title = COALESCE($5, title), subject = COALESCE($6, subject), at = COALESCE($7, at),
       location = COALESCE($8, location), note = COALESCE($9, note), remind = COALESCE($10, remind),
       offsets = COALESCE($11, offsets),
       reminded = CASE WHEN $12::boolean THEN '{}'::int[] ELSE reminded END
     WHERE id=$1 AND user_id=$2 RETURNING ${EXAM_COLS}`,
    [id, me.id, classId !== undefined, classId ?? null, i.title?.slice(0, 200) ?? null,
      i.subject?.slice(0, 40) ?? null, i.at ?? null, i.location?.slice(0, 120) ?? null,
      i.note?.slice(0, 500) ?? null, i.remind ?? null, i.offsets ? cleanOffsets(i.offsets) : null, resetReminded]);
  if (!e) throw new AppError(404, 'not_found');
  return e;
}
export async function deleteExam(me: Me, id: string) {
  const [e] = await q('DELETE FROM exams WHERE id=$1 AND user_id=$2 RETURNING id', [id, me.id]);
  if (!e) throw new AppError(404, 'not_found');
  return { ok: true };
}

/** The weekly grid of classes, the next exams, and upcoming deadlines (study_tasks with a due date).
 *  examsSoon are exams within the next 3 days, for the in-app banner. */
export async function scheduleView(me: Me) {
  const classes = await listClasses(me);
  const exams = await q(
    `SELECT ${EXAM_COLS} FROM exams WHERE user_id=$1 AND at >= now() - interval '1 day' ORDER BY at LIMIT 100`, [me.id]);
  const examsSoon = await q(
    `SELECT id, title, at FROM exams WHERE user_id=$1 AND at >= now() AND at <= now() + interval '3 days' ORDER BY at`, [me.id]);
  const upcoming = await q(
    `SELECT id, title, subject, priority, kind, due_at, remind FROM study_tasks
     WHERE user_id=$1 AND NOT done AND due_at IS NOT NULL AND due_at >= now() - interval '1 day'
     ORDER BY due_at LIMIT 50`, [me.id]);
  return { classes, exams, examsSoon, upcoming };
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

/** Exams with a lead-time offset that has been reached but not yet delivered (7d/3d/24h by default).
 *  Only future exams; the handler picks the most urgent pending offset per exam. */
export const pendingExamReminders = () =>
  q<{ id: string; user_id: string; title: string; at: string; offsets: number[]; reminded: number[]; locale: string }>(
    `SELECT e.id, e.user_id, e.title, e.at, e.offsets, e.reminded, pr.locale
     FROM exams e JOIN profiles pr ON pr.user_id = e.user_id
     WHERE e.remind AND e.at >= now()
       AND EXISTS (SELECT 1 FROM unnest(e.offsets) o
                   WHERE o <> ALL(e.reminded) AND now() >= e.at - make_interval(mins => o))
     LIMIT 200`);
/** Record which lead-time offsets of an exam have now been delivered, so they never fire again. */
export async function markExamReminded(id: string, offsets: number[]) {
  if (offsets.length) await q('UPDATE exams SET reminded = reminded || $2::int[] WHERE id = $1', [id, offsets]);
}

// ── Unified personal search ────────────────────────────────────────────────────
/** Case-insensitive text search across EVERYTHING the user owns — notes, classes, exams, tasks,
 *  flashcard decks/cards and uploaded materials — scoped to their own rows only. Plain ILIKE (no AI,
 *  no embeddings, no quota); each group is capped so the response stays small. */
export async function searchPersonal(me: Me, raw: string) {
  const term = raw.trim().slice(0, 100);
  if (term.length < 2) return { notes: [], classes: [], exams: [], tasks: [], decks: [], cards: [], materials: [] };
  const like = `%${term.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
  const [notes, classes, exams, tasks, decks, cards, materials] = await Promise.all([
    q(`SELECT id, title, updated_at FROM notes WHERE user_id=$1 AND (title ILIKE $2 OR body ILIKE $2) ORDER BY updated_at DESC LIMIT 10`, [me.id, like]),
    q(`SELECT id, subject, title, weekday, start_min, end_min FROM class_slots WHERE user_id=$1 AND (title ILIKE $2 OR subject ILIKE $2 OR teacher ILIKE $2 OR location ILIKE $2) ORDER BY weekday, start_min LIMIT 10`, [me.id, like]),
    q(`SELECT id, title, subject, at FROM exams WHERE user_id=$1 AND (title ILIKE $2 OR subject ILIKE $2 OR location ILIKE $2 OR note ILIKE $2) ORDER BY at LIMIT 10`, [me.id, like]),
    q(`SELECT id, title, subject, kind, due_at, done FROM study_tasks WHERE user_id=$1 AND (title ILIKE $2 OR subject ILIKE $2) ORDER BY done, due_at NULLS LAST LIMIT 10`, [me.id, like]),
    q(`SELECT id, title FROM decks WHERE owner_id=$1 AND title ILIKE $2 ORDER BY created_at DESC LIMIT 10`, [me.id, like]),
    q(`SELECT f.id, f.deck_id, f.front FROM flashcards f JOIN decks d ON d.id=f.deck_id WHERE d.owner_id=$1 AND (f.front ILIKE $2 OR f.back ILIKE $2) LIMIT 10`, [me.id, like]),
    q(`SELECT id, title, subject FROM materials WHERE user_id=$1 AND (title ILIKE $2 OR subject ILIKE $2) ORDER BY created_at DESC LIMIT 10`, [me.id, like]),
  ]);
  return { notes, classes, exams, tasks, decks, cards, materials };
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
