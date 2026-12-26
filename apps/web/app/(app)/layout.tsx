import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { aiAvailable } from '@nexusfera/core/model-router/config';
import { badges } from '@nexusfera/modules/social-network/notifications';
import { CHANGELOG } from '@/lib/changelog';
import { currentUser } from '@/lib/session';
import { AppRoot } from '@/views/root';
export default async function Layout({ children }: { children: ReactNode }) {
  const me = await currentUser();
  if (!me) redirect('/');
  return <AppRoot latest={{ at: CHANGELOG[0].at, title: CHANGELOG[0].title }} initial={{ me, ai: await aiAvailable(), badges: (await badges(me.id)) as { notifications: number; messages: number } }}>{children}</AppRoot>;
}
