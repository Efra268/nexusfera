'use client';
import { useEffect, useState } from 'react';
import { LOCALES, translator, type Locale } from '@/lib/i18n';

/** What people see when a page breaks. It stands alone: the app around it may be what failed. */
export function Failure({ retry }: { retry(): void }) {
  const [l, setL] = useState<Locale>('es');
  useEffect(() => { const x = document.cookie.match(/nx_lang=(\w+)/)?.[1] || document.documentElement.lang || navigator.language.slice(0, 2); if (x in LOCALES) setL(x as Locale); }, []);
  const t = translator(l);
  return <main className="empty lost"><img src="/brand/emblem.webp" width={670} height={500} alt="" loading="lazy" /><h1 role="alert">{t('e_server')}</h1><div className="row wrap"><button className="btn main" onClick={retry}>{t('retry')}</button><a className="btn" href="/home">{t('go_home')}</a></div></main>;
}
