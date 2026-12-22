import { cookies, headers } from 'next/headers';
import { userByToken } from '@nexusfera/modules/auth/auth';
import { COOKIE } from '@nexusfera/modules/api/routes';
import type { Locale } from './i18n';
export const currentUser = async () => userByToken((await cookies()).get(COOKIE)?.value);
/** Visitor language: their choice, else the browser's, else Spanish. */
export async function visitorLocale(): Promise<Locale> {
  const pick = (await cookies()).get('nx_lang')?.value ?? (await headers()).get('accept-language')?.slice(0, 2).toLowerCase();
  return pick === 'en' || pick === 'fr' ? pick : 'es';
}
