import { z } from 'zod';
import { one, q } from '@nexusfera/database/client';
import { askAi, extractJson } from '@nexusfera/core/model-router/router';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';
import { spendAi } from '../ai/quota';
import { materialText } from './materials';

export const Quiz = z.object({ questions: z.array(z.object({
  question: z.string().min(1).max(1000), options: z.array(z.string().min(1).max(400)).length(4), answer: z.number().int().min(0).max(3), explanation: z.string().min(1).max(1500),
})).min(3).max(10) });
const NAMES: Record<string, string> = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', it: 'Italian', de: 'German', ru: 'Russian', ar: 'Arabic' };

export async function createQuiz(me: Me, i: { subject: string; topic: string; level: string; materialId?: string }) {
  const mat = i.materialId ? await materialText(me, i.materialId) : null; // validates ownership before spending AI
  const source = mat ? `\n\nStudy material to base the exercises on — use ONLY the facts in it, do not add outside knowledge:\n"""\n${mat.text.slice(0, 12000)}\n"""` : '';
  await spendAi(me, 'learn');
  let last: unknown;
  for (let n = 0; n < 2; n++) {
    try {
      const { text } = await askAi({
        tier: 'deep', purpose: 'quiz', userId: me.id,
        system: `You write accurate multiple-choice exercises. Exactly 5 questions, 4 options each, one correct. Solve each question yourself before fixing the answer, and vary the position of the correct option. Use $...$ for maths. ${me.age < 18 ? 'The student is a minor: age-appropriate content only.' : ''}
Reply with JSON only: {"questions":[{"question":"","options":["","","",""],"answer":0,"explanation":""}]}. "answer" is the index 0-3. In JSON strings, write each LaTeX backslash as a double backslash.`,
        messages: [{ role: 'user', content: `Subject: ${i.subject}\nTopic: ${i.topic}\nLevel: ${i.level}\nLanguage: ${NAMES[me.locale]}${source}` }],
      });
      const quiz = Quiz.parse(extractJson(text));
      const row = await one('INSERT INTO quizzes(user_id,subject,topic,level,questions) VALUES ($1,$2,$3,$4,$5) RETURNING id', [me.id, i.subject, i.topic, i.level, JSON.stringify(quiz.questions)]);
      return getQuiz(me, row!.id);
    } catch (e: any) {
      if (e?.name === 'Error' && e.reason) throw e; // no provider answered: asking again will not help
      last = e;
    }
  }
  console.error('[quiz]', last);
  throw new AppError(502, 'bad_quiz');
}

export const Summary = z.object({ points: z.array(z.object({
  point: z.string().min(1).max(400), detail: z.string().max(2000).optional(),
})).min(1).max(40) });
/** Pulls the key points out of an uploaded material: just the points ('points'), or each point with an explanation ('detailed'). */
export async function summarize(me: Me, i: { materialId: string; mode: 'points' | 'detailed' }) {
  const mat = await materialText(me, i.materialId); // validates ownership before spending AI
  return summarizeText(me, { title: mat.title, subject: mat.subject, text: mat.text, mode: i.mode });
}
/** Summarise arbitrary study text (an uploaded material or a Productividad note) into key points. */
export async function summarizeText(me: Me, i: { title: string; subject: string; text: string; mode: 'points' | 'detailed' }) {
  const mat = { title: i.title, subject: i.subject, text: i.text };
  if (!mat.text.trim()) throw new AppError(422, 'empty_material');
  await spendAi(me, 'learn');
  const detailed = i.mode === 'detailed';
  let last: unknown;
  for (let n = 0; n < 2; n++) {
    try {
      const { text } = await askAi({
        tier: 'deep', purpose: 'summary', userId: me.id,
        system: `You pull out the most important points of a study material, using ONLY the facts in it — never add outside knowledge. Order the points as a student would study them. Use $...$ for maths. ${me.age < 18 ? 'The student is a minor: age-appropriate content only.' : ''}
${detailed ? 'For each key point give a clear, self-contained explanation a student can learn from in "detail".' : 'Give only the key points, each a short, complete idea; leave "detail" out.'}
Write in ${NAMES[me.locale] ?? 'English'}. Reply with JSON only: {"points":[{"point":""${detailed ? ',"detail":""' : ''}}]}. In JSON strings, write each LaTeX backslash as a double backslash.`,
        messages: [{ role: 'user', content: `Title: ${mat.title}\nSubject: ${mat.subject}\n\nMaterial:\n"""\n${mat.text.slice(0, 12000)}\n"""` }],
      });
      const s = Summary.parse(extractJson(text));
      return { title: mat.title, subject: mat.subject, mode: i.mode, points: detailed ? s.points : s.points.map((p) => ({ point: p.point })) };
    } catch (e: any) {
      if (e?.name === 'Error' && e.reason) throw e; // no provider answered: asking again will not help
      last = e;
    }
  }
  console.error('[summary]', last);
  throw new AppError(502, 'bad_quiz');
}
export const Guide = z.object({
  overview: z.string().min(1).max(1400),
  points: z.array(z.object({
    point: z.string().min(1).max(400),
    detail: z.string().min(1).max(2200),
    extra: z.string().max(1600).optional(),
  })).min(1).max(30),
});
/** A faithful study guide from an uploaded material: an overview and ordered points explained strictly from the notes,
 *  each optionally expanded by NexusIA as a clearly-separated complement that must stay true to the material. */
export async function studyGuide(me: Me, i: { materialId: string }) {
  const mat = await materialText(me, i.materialId); // validates ownership before spending AI
  if (!mat.text.trim()) throw new AppError(422, 'empty_material');
  await spendAi(me, 'learn');
  let last: unknown;
  for (let n = 0; n < 2; n++) {
    try {
      const { text } = await askAi({
        tier: 'deep', purpose: 'guide', userId: me.id,
        system: `You build a faithful study guide from a student's OWN material, so they can learn it better.
Truthfulness rules — follow them strictly:
- "overview" and every "detail" must rest ONLY on the facts in the material. Never add outside facts there, never contradict the material, and if the material does not cover something, do not invent it.
- "detail" explains the point clearly enough to study from, drawn from the material, in your own words.
- "extra" is OPTIONAL help from NexusIA to study better: a plain-language reframing, a short worked example, a memory aid, or how the idea connects to the rest. It must stay consistent with the material and with well-established knowledge, must NOT contradict the material, and must NEVER present an invented fact as if it were in the notes. Leave "extra" out whenever you have nothing reliable and genuinely useful to add.
Order the points the way a student would study them. Use $...$ for maths. ${me.age < 18 ? 'The student is a minor: age-appropriate content only.' : ''}
Write in ${NAMES[me.locale] ?? 'English'}. Reply with JSON only: {"overview":"","points":[{"point":"","detail":"","extra":""}]}. In JSON strings, write each LaTeX backslash as a double backslash.`,
        messages: [{ role: 'user', content: `Title: ${mat.title}\nSubject: ${mat.subject}\n\nMaterial:\n"""\n${mat.text.slice(0, 12000)}\n"""` }],
      });
      const g = Guide.parse(extractJson(text));
      return { title: mat.title, subject: mat.subject, overview: g.overview, points: g.points };
    } catch (e: any) {
      if (e?.name === 'Error' && e.reason) throw e; // no provider answered: asking again will not help
      last = e;
    }
  }
  console.error('[guide]', last);
  throw new AppError(502, 'bad_quiz');
}
export async function getQuiz(me: Me, id: string) {
  const z = await one('SELECT id,subject,topic,level,questions,answers,score,created_at FROM quizzes WHERE id=$1 AND user_id=$2', [id, me.id]);
  if (!z) throw new AppError(404, 'not_found');
  // The solutions leave the server only after the answers are in.
  return z.answers ? z : { ...z, questions: z.questions.map(({ question, options }: any) => ({ question, options })) };
}
export async function submitQuiz(me: Me, id: string, answers: number[]) {
  const z = await one('SELECT questions FROM quizzes WHERE id=$1 AND user_id=$2 AND answers IS NULL', [id, me.id]);
  if (!z) throw new AppError(404, 'not_found');
  if (answers.length !== z.questions.length) throw new AppError(400, 'answer_all');
  const score = Math.round((100 * z.questions.filter((x: any, n: number) => x.answer === answers[n]).length) / z.questions.length);
  await q('UPDATE quizzes SET answers=$3,score=$4,finished_at=now() WHERE id=$1 AND user_id=$2 AND answers IS NULL', [id, me.id, answers, score]);
  return getQuiz(me, id);
}
export async function progress(me: Me) {
  const [subjects, recent, days] = await Promise.all([
    q('SELECT subject,count(*)::int AS quizzes,round(avg(score))::int AS average,max(score) AS best FROM quizzes WHERE user_id=$1 AND score IS NOT NULL GROUP BY subject ORDER BY quizzes DESC', [me.id]),
    q('SELECT id,subject,topic,level,score,created_at FROM quizzes WHERE user_id=$1 ORDER BY created_at DESC LIMIT 12', [me.id]),
    q(`SELECT DISTINCT ((now() AT TIME ZONE $2::text)::date-(finished_at AT TIME ZONE $2::text)::date) AS ago FROM quizzes WHERE user_id=$1 AND finished_at IS NOT NULL ORDER BY ago`, [me.id, me.timezone]),
  ]);
  let streak = 0;
  const first = days[0]?.ago;
  if (first === 0 || first === 1) for (const [n, d] of days.entries()) { if (d.ago !== first + n) break; streak++; }
  return { subjects, recent, streak };
}
