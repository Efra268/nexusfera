import { getStore } from '@netlify/blobs';
import { collect, type Collected } from '../../../../modules/news/collect';

/** Every half hour, with nobody connected: gathers the headlines into a blob. The database is not touched, so it can sleep. */
export default async () => {
  const store = getStore({ name: 'news', consistency: 'strong' });
  const before = ((await store.get('latest', { type: 'json' }))?.articles ?? []) as Collected[];
  const { articles, failed } = await collect();
  if (!articles.length) { console.error('no feed answered'); return; }
  const limit = Date.now() - 14 * 86400_000;
  const all = [...new Map([...before.filter((a) => Date.parse(a.published) > limit), ...articles].map((a) => [a.url, a])).values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, 1500);
  await store.setJSON('latest', { at: new Date().toISOString(), articles: all });
  console.log(`${articles.length} headlines read, ${all.length} kept, ${failed} feeds failed`);
};
export const config = { schedule: '*/30 * * * *' };
