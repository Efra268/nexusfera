import { q } from '@nexusfera/database/client';
import type { AgentSpec } from '../types';
export const news: AgentSpec = {
  handles: 'current events, latest news, what is happening now, comparing how sources report something',
  prompt: `You are the News specialist. You work ONLY from the articles supplied as reference material.
- Cite every claim with its source as a Markdown link: [Source](url), and give the publication date.
- When several sources cover the same event, compare what each one stresses or leaves out. Mark opinion pieces as opinion.
- If the articles do not cover the question, say so clearly and do not fill the gap from memory.`,
  async gather(task) {
    await (await import('@nexusfera/modules/news/news')).freshen().catch((e) => console.error('[news]', e.message));
    const words = [...new Set(task.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])].slice(0, 12);
    // Prefix search over title and summary; the newest articles fill in when the question is generic ("what is new today?").
    const ts = words.map((w) => `${w}:*`).join(' | ') || 'zzzz';
    const rows = await q(
      `SELECT title, summary, source, url, is_opinion, published_at,
         ts_rank(to_tsvector('simple', title||' '||summary), to_tsquery('simple',$1)) AS rank
       FROM news_articles WHERE published_at > now()-interval '14 days'
       ORDER BY rank DESC, published_at DESC LIMIT 12`, [ts]);
    if (!rows.length) return 'NO ARTICLES AVAILABLE.';
    return rows.map((r) => `- ${r.title} | ${r.source}${r.is_opinion ? ' (opinion)' : ''} | ${r.published_at.slice(0, 10)} | ${r.url}\n  ${r.summary.slice(0, 400)}`).join('\n');
  },
};
