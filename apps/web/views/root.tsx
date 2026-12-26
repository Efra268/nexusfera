'use client';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { Me } from '@nexusfera/modules/auth/auth';
import { NexusProvider } from '@/components/Nexus';
import { Shell } from '@/components/Shell';
import { Mark } from '@/components/ui';
import { AppProvider, api, useApp } from '@/lib/client';
import type { Latest } from '@/lib/news';
import { DeleteAccount, Standing } from './settings';

export function AppRoot({ initial, latest, children }: { latest: Latest; initial: { me: Me; ai: boolean; badges: { notifications: number; messages: number } }; children: ReactNode }) {
  return <AppProvider initial={initial} latest={latest}>{initial.me.status === 'active' ? <NexusProvider><Shell>{children}</Shell></NexusProvider> : <Closed />}</AppProvider>;
}
/** A suspended or closed account still sees the reason, can appeal, take its data and leave. */
function Closed() {
  const { me, t, locale } = useApp();
  const [del, setDel] = useState(false);
  return <main className="plain stack"><span className="brand"><Mark size={46} /><span>NEXUSFERA</span></span><h1>{t(me.status === 'banned' ? 'banned_title' : 'suspended_title')}</h1>{me.status === 'suspended' && me.suspended_until && <p>{t('until', { d: new Date(me.suspended_until).toLocaleDateString(locale) })}</p>}<Standing /><div className="row wrap"><a className="btn" href="/api/me/export" download>{t('download_data')}</a><button className="btn" onClick={async () => { await api('POST', '/auth/logout').catch(() => {}); location.href = '/'; }}>{t('sign_out')}</button><button className="btn risk" onClick={() => setDel(true)}>{t('delete_account')}</button></div>{del && <DeleteAccount onClose={() => setDel(false)} />}</main>;
}
