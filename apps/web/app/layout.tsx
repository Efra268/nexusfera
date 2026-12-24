import './globals.css';
import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Pwa } from '@/components/Pwa';
import { visitorLocale } from '@/lib/session';
import { dirOf } from '@/lib/i18n';
export const metadata: Metadata = { title: 'NEXUSFERA', description: 'Conecta. Aprende. Crea. Descubre.', manifest: '/manifest.webmanifest', appleWebApp: { capable: true, title: 'NEXUSFERA', statusBarStyle: 'black-translucent' } };
export const viewport: Viewport = { viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#130c28' }, { media: '(prefers-color-scheme: light)', color: '#ffffff' }] };
export default async function Root({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get('nx_theme')?.value, nonce = (await headers()).get('x-nonce') ?? undefined;
  const fixed = theme === 'dark' || theme === 'light' ? theme : undefined;
  const loc = await visitorLocale();
  return <html lang={loc} dir={dirOf(loc)} data-theme={fixed} suppressHydrationWarning><body>
    {!fixed && <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'` }} />}
    {children}<Pwa /></body></html>;
}
