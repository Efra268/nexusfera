import { askAi } from '@nexusfera/core/model-router/router';
import { q } from '@nexusfera/database/client';
import { AppError } from '@nexusfera/security/guard';
import type { Me } from '../auth/auth';

/** Season gifts a user can claim; each records a commemorative badge on the profile. */
export const SEASONS = ['xmas2026'];
const LANG: Record<string, string> = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', it: 'Italian', de: 'German', ru: 'Russian', ar: 'Arabic' };

/** A short, warm, personalised Christmas greeting. A gift, so it never spends the user's AI quota; failure is silent. */
export async function greeting(me: Me): Promise<{ text: string | null }> {
  try {
    const first = (me.name || '').trim().split(/\s+/)[0] || '';
    const { text } = await askAi({
      tier: 'fast', purpose: 'xmas-greeting', userId: me.id,
      system: `Write ONE warm, short Christmas greeting (at most two sentences, under 220 characters), addressed to the person by their first name. Honour the birth of our Lord Jesus Christ with reverence and wish them a joyful time together with their family.${me.interests?.length ? ` You may gently nod to one of their interests: ${me.interests.join(', ')}.` : ''} Write in ${LANG[me.locale] ?? 'English'}. Reply with only the greeting text, no quotation marks.`,
      messages: [{ role: 'user', content: `First name: ${first}` }],
    });
    const clean = text.trim().replace(/^["'“”]|["'“”]$/g, '').slice(0, 400);
    return { text: clean || null };
  } catch { return { text: null }; }
}

/** Apply a season gift: record the badge and set the festive frame and cover. */
export async function claim(me: Me, season: string): Promise<{ ok: true }> {
  if (!SEASONS.includes(season)) throw new AppError(400, 'bad_request');
  await q(`UPDATE profiles SET seasons = CASE WHEN $2 = ANY(seasons) THEN seasons ELSE array_append(seasons,$2) END, frame='christmas', cover_id='preset:xmas' WHERE user_id=$1`, [me.id, season]);
  return { ok: true };
}
