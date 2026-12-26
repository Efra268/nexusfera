import { one, q } from '@nexusfera/database/client';
import { enqueue, onJob } from '@nexusfera/core/jobs/queue';
import { badges, notify } from '../social-network/notifications';
import { getPrefs, pushToUser, summaryFor } from '../notifications/push';
import { pendingReminders, markReminded, pendingExamReminders, markExamReminded } from '../education/productivity';
import { transcribeMedia } from '../multimedia/media';
import { ageOn } from '../auth/auth';
import { getPost, listComments, addAiComment } from '../social-network/posts';
import { addAiMessage, conversationContext } from '../messaging/messaging';
import { nexusAnswer } from '../ai/assistant';
import { NEXUSIA_ID } from '../ai/nexusia';

/**
 * Background-job handlers. Importing this module registers them; it has no other effect.
 * Keep handlers idempotent: a job can be retried, and drains can overlap across servers.
 */

/**
 * A scheduled post has reached its publish time. Its repost/mention notifications were held
 * back at creation (they must not fire before the post is public), so send them now.
 * Visibility itself is already time-gated in SQL, so this job only delivers notifications.
 */
// Generate subtitles for a freshly uploaded voice note (Groq Whisper, best-effort).
onJob('audio.transcribe', async (p) => {
  const mediaId = String(p.mediaId ?? '');
  if (mediaId) await transcribeMedia(mediaId);
});

onJob('post.activate', async (p) => {
  const postId = String(p.postId ?? '');
  const actorId = String(p.actorId ?? '');
  if (!postId || !actorId) return;
  const live = await q(`SELECT 1 FROM posts WHERE id = $1`, [postId]);
  if (!live.length) return; // deleted before it went live

  if (p.repostAuthorId) await notify(String(p.repostAuthorId), actorId, 'repost', `/p/${postId}`);

  // Same handle rule as posts.ts mentions().
  const body = String(p.body ?? '');
  const handles = [...new Set([...body.matchAll(/(?<![\w@])@([a-z0-9_]{3,24})/gi)].map((m) => m[1].toLowerCase()))].slice(0, 10);
  if (handles.length) {
    for (const u of await q<{ user_id: string }>(`SELECT user_id FROM profiles WHERE handle = ANY($1)`, [handles])) {
      await notify(u.user_id, actorId, 'mention', `/p/${postId}`);
    }
  }
});

/**
 * Delete stories past their 24h expiry. Expired stories are already hidden by the visibility
 * query, so this is storage hygiene. Re-queues itself hourly so it keeps running even on a
 * free host with no always-on worker.
 */
onJob('stories.cleanup', async () => {
  await q(`DELETE FROM stories WHERE expires_at < now()`);
  await enqueue('stories.cleanup', {}, { runAt: Date.now() + 60 * 60_000, dedupe: 'stories.cleanup' });
});

/**
 * Deliver a grouped Web Push to a user. Debounced at the enqueue site (dedupe + delay) so a burst
 * of activity becomes one push. Carries only counts — never message/post text or sender identity.
 */
onJob('push.flush', async (p) => {
  const userId = String(p.userId ?? '');
  if (!userId) return;
  const b = await badges(userId);
  const summary = await summaryFor(userId, { notifications: b.notifications, messages: b.messages });
  if (summary) await pushToUser(userId, summary);
});

/**
 * Post an @NexusIA answer in a thread. The invoker's 6h quota was already spent at the call site,
 * so this job never re-charges it. The thread is read with the INVOKER's own permissions and only
 * for non-encrypted comments / groups / channels — encrypted (E2EE) chats never reach here.
 */
onJob('nexusia.reply', async (p) => {
  const invokerId = String(p.invokerId ?? '');
  const ask = String(p.text ?? '').replace(/(?<![\w@])@nexusia\b/gi, '').trim();
  if (!invokerId) return;
  const u = await one<{ locale: string; birthdate: string }>(`SELECT pr.locale, u.birthdate FROM users u JOIN profiles pr ON pr.user_id=u.id WHERE u.id=$1`, [invokerId]);
  if (!u) return;
  const invoker = { id: invokerId, locale: u.locale, age: ageOn(u.birthdate) };
  if (p.kind === 'comment') {
    const postId = String(p.postId ?? '');
    if (!postId) return;
    let reference: string;
    try {
      const post = await getPost(invokerId, postId); // enforces that the invoker may still see it
      const cs = (await listComments(invokerId, postId)).slice(0, 40);
      reference = `POST by @${post.author.handle}: ${post.body}${cs.length ? `\n\nCOMMENTS\n${cs.map((c: any) => `@${c.handle}: ${c.body}`).join('\n')}` : ''}`;
    } catch { return; } // deleted or no longer visible to the invoker
    const answer = await nexusAnswer(invoker, ask, reference);
    const id = await addAiComment(postId, answer, (String(p.parentCommentId ?? '') || null));
    if (id) await notify(invokerId, NEXUSIA_ID, 'reply', `/p/${postId}`);
  } else if (p.kind === 'conversation') {
    const conversationId = String(p.conversationId ?? '');
    if (!conversationId) return;
    const reference = await conversationContext(conversationId);
    const answer = await nexusAnswer(invoker, ask, reference);
    await addAiMessage(conversationId, answer);
  }
});

/**
 * Study reminders: scan tasks/exams whose due date is within their lead window and send the owner a
 * Web Push (24h ahead for exams, 3h for other tasks), honouring their push preferences. The body
 * carries only the student's OWN task title — never anyone else's content. Re-arms itself every 10
 * minutes. Each reminder is marked delivered so it never fires twice, even if the push is skipped.
 */
const REMIND: Record<string, { title: string; exam: string; task: string }> = {
  es: { title: 'Recordatorio de estudio', exam: 'Examen', task: 'Tarea' },
  en: { title: 'Study reminder', exam: 'Exam', task: 'Task' },
  fr: { title: 'Rappel d’étude', exam: 'Examen', task: 'Tâche' },
  pt: { title: 'Lembrete de estudo', exam: 'Exame', task: 'Tarefa' },
  it: { title: 'Promemoria di studio', exam: 'Esame', task: 'Attività' },
  de: { title: 'Lern-Erinnerung', exam: 'Prüfung', task: 'Aufgabe' },
  ru: { title: 'Напоминание об учёбе', exam: 'Экзамен', task: 'Задача' },
  ar: { title: 'تذكير بالدراسة', exam: 'امتحان', task: 'مهمة' },
};
onJob('study.reminders', async () => {
  const due = await pendingReminders();
  for (const t of due) {
    const prefs = await getPrefs(t.user_id);
    if (!prefs.enabled || !prefs.study) continue;
    const L = REMIND[t.locale] ?? REMIND.en;
    await pushToUser(t.user_id, { title: L.title, body: `${t.kind === 'exam' ? L.exam : L.task}: ${t.title}`, url: '/study' });
  }
  await markReminded(due.map((t) => t.id)); // mark all scanned so opted-out users are not rescanned forever
  await enqueue('study.reminders', {}, { runAt: Date.now() + 10 * 60_000, dedupe: 'study.reminders' });
});

/**
 * Exam reminders: send a Web Push ahead of each exam at its configured lead times (7 days, 3 days and
 * 24h by default, plus any the student set). Per exam we fire ONE push for the most urgent lead time
 * whose moment has arrived but was not yet sent, and mark every reached lead time delivered — so a
 * freshly added exam does not re-announce lead times that are already in the past, and each distinct
 * lead time fires at most once. The body carries only the student's OWN exam title. Re-arms every 10 min.
 */
const EXAM_LEAD: Record<string, (o: number) => string> = {
  es: (o) => o >= 10080 ? 'en 7 días' : o >= 4320 ? 'en 3 días' : o >= 1440 ? 'mañana' : 'pronto',
  en: (o) => o >= 10080 ? 'in 7 days' : o >= 4320 ? 'in 3 days' : o >= 1440 ? 'tomorrow' : 'soon',
  fr: (o) => o >= 10080 ? 'dans 7 jours' : o >= 4320 ? 'dans 3 jours' : o >= 1440 ? 'demain' : 'bientôt',
  pt: (o) => o >= 10080 ? 'em 7 dias' : o >= 4320 ? 'em 3 dias' : o >= 1440 ? 'amanhã' : 'em breve',
  it: (o) => o >= 10080 ? 'tra 7 giorni' : o >= 4320 ? 'tra 3 giorni' : o >= 1440 ? 'domani' : 'presto',
  de: (o) => o >= 10080 ? 'in 7 Tagen' : o >= 4320 ? 'in 3 Tagen' : o >= 1440 ? 'morgen' : 'bald',
  ru: (o) => o >= 10080 ? 'через 7 дней' : o >= 4320 ? 'через 3 дня' : o >= 1440 ? 'завтра' : 'скоро',
  ar: (o) => o >= 10080 ? 'خلال 7 أيام' : o >= 4320 ? 'خلال 3 أيام' : o >= 1440 ? 'غدًا' : 'قريبًا',
};
const EXAM_TITLE: Record<string, string> = {
  es: 'Examen', en: 'Exam', fr: 'Examen', pt: 'Exame', it: 'Esame', de: 'Prüfung', ru: 'Экзамен', ar: 'امتحان',
};
onJob('exam.reminders', async () => {
  const now = Date.now();
  for (const e of await pendingExamReminders()) {
    const at = new Date(e.at).getTime();
    const reached = e.offsets.filter((o) => o > 0 && !e.reminded.includes(o) && now >= at - o * 60_000);
    if (!reached.length) continue;
    const soonest = Math.min(...reached); // most urgent lead time drives the single push
    const prefs = await getPrefs(e.user_id);
    if (prefs.enabled && prefs.study) {
      const lead = EXAM_LEAD[e.locale] ?? EXAM_LEAD.en, tl = EXAM_TITLE[e.locale] ?? EXAM_TITLE.en;
      await pushToUser(e.user_id, { title: tl, body: `${e.title} · ${lead(soonest)}`, url: '/study' });
    }
    await markExamReminded(e.id, reached); // mark every reached lead time, sent or skipped by prefs
  }
  await enqueue('exam.reminders', {}, { runAt: Date.now() + 10 * 60_000, dedupe: 'exam.reminders' });
});

/** Make sure the recurring jobs exist. Called from the cron endpoint; dedupe keeps it to one each. */
export async function seedRecurringJobs(): Promise<void> {
  await enqueue('stories.cleanup', {}, { dedupe: 'stories.cleanup' });
  await enqueue('study.reminders', {}, { dedupe: 'study.reminders' });
  await enqueue('exam.reminders', {}, { dedupe: 'exam.reminders' });
}
