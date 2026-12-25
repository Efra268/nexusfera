import Link from 'next/link';
import { translator } from '@/lib/i18n';
import { visitorLocale } from '@/lib/session';
export default async function NotFound() { const t = translator(await visitorLocale()); return <main className="empty lost"><img src="/brand/emblem.webp" width={670} height={500} alt="" loading="lazy" /><h1>{t('not_found_t')}</h1><p>{t('e_not_found')}</p><Link className="btn main" href="/home">{t('go_home')}</Link></main>; }
