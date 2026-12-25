import { canBrowse, readPage } from '@nexusfera/integrations/browser-use/reader';
import type { AgentSpec } from '../types';

/** The web addresses a person wrote, without the punctuation of the sentence around them. */
export function links(text: string, max = 2): string[] {
  return [...new Set((text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? []).map((u) => {
    u = u.replace(/[.,;:!?»”’*_\]}]+$/, '');
    while (u.endsWith(')') && u.split(')').length > u.split('(').length) u = u.slice(0, -1).replace(/[.,;:!?]+$/, '');
    return u;
  }).filter((u) => URL.canParse(u) && u.length <= 2000))].slice(0, max);
}
export const web: AgentSpec = {
  handles: 'reading a specific web page when the person gives its link: summarise it, explain it, answer questions about it',
  prompt: `You are the Web specialist. The reference material holds the text of the pages the person linked, read a moment ago.
- Do what the person asks with those pages: summarise, explain, translate, compare or answer. Link to the page you use: [Title](url).
- Say what the page states as the page's own claims, and point out when it is advertising or opinion.
- You only saw the text, possibly cut short: not images, videos or other pages of the site.
- If a page could not be read, say so plainly and do not guess what it says.`,
  available: canBrowse,
  async gather(_task, ctx) {
    // Only links the person typed: one chosen by a model could carry what it knows to someone else's server.
    const urls = links(ctx.text);
    if (!urls.length) return 'NO LINK WAS GIVEN.';
    const pages = await Promise.all(urls.map((u) => readPage(u, ctx.signal)));
    return pages.map((p, n) => 'error' in p ? `PAGE ${urls[n]}\nCOULD NOT BE READ (${p.error})` : `PAGE ${p.url}\nTITLE: ${p.title}\n${p.text.slice(0, 12_000 / urls.length)}`).join('\n\n');
  },
};
