import { q } from '@nexusfera/database/client';
import { deleteFiles } from '../multimedia/media';
import { refreshIfStale } from '../news/news';

/** Once a day, across all servers: removes what has expired. It never touches posts, messages, reports or the audit log. */
export async function maintain() {
  const won = await q(`INSERT INTO settings(key,value) VALUES ('autopilot.cleaned','true') ON CONFLICT (key) DO UPDATE SET updated_at=now() WHERE settings.updated_at < now()-interval '1 day' RETURNING key`);
  if (!won.length) return false;
  await q('DELETE FROM sessions WHERE expires_at<now()');
  await q('DELETE FROM rate_limits WHERE resets_at<now()');
  await q(`DELETE FROM news_articles WHERE published_at<now()-interval '45 days'`);
  await q(`DELETE FROM notifications WHERE read_at<now()-interval '180 days'`);
  // Files uploaded and never used anywhere, such as a photo removed before publishing.
  const lost = await q(`DELETE FROM media m WHERE created_at<now()-interval '2 days' AND NOT EXISTS (SELECT 1 FROM post_media WHERE media_id=m.id)
    AND NOT EXISTS (SELECT 1 FROM messages WHERE media_id=m.id) AND NOT EXISTS (SELECT 1 FROM profiles WHERE avatar_id=m.id) RETURNING id,parts`);
  await deleteFiles(lost as { id: string; parts: number }[]);
  return true;
}
const HOUR = 3_600_000;
let last = 0;
/** For hosts without permanent processes: called on ordinary requests, it looks at most once an hour. */
export async function maintainSometimes() {
  if (Date.now() - last < HOUR) return;
  last = Date.now();
  await maintain().catch((e) => console.error('[autopilot]', e.message));
}
export function startAutopilot() {
  const tick = () => Promise.all([refreshIfStale(14), maintainSometimes()]).catch((e) => console.error('[autopilot]', e.message));
  setTimeout(tick, 5_000).unref();
  setInterval(tick, 15 * 60_000).unref();
}
