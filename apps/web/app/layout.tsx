import './globals.css';
import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Pwa } from '@/components/Pwa';
import { visitorLocale } from '@/lib/session';
import { dirOf } from '@/lib/i18n';
// Public base URL, for absolute metadata (Open Graph, canonical, sitemap). Override with NEXT_PUBLIC_SITE_URL.
export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nexusfera.onrender.com';
const DESC = 'Una red social donde puedes preguntar sobre cualquier publicación, estudiar con un tutor, traducir lo que otros escriben y decidir tú qué se te recomienda.';
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'NEXUSFERA · Conecta. Aprende. Crea. Descubre.', template: '%s · NEXUSFERA' },
  description: DESC,
  applicationName: 'NEXUSFERA',
  keywords: ['red social', 'estudiar', 'tutor IA', 'aprender', 'flashcards', 'horario', 'citas APA', 'traducir', 'social network', 'study', 'AI tutor'],
  manifest: '/manifest.webmanifest',
  alternates: { canonical: '/' },
  appleWebApp: { capable: true, title: 'NEXUSFERA', statusBarStyle: 'black-translucent' },
  openGraph: { type: 'website', siteName: 'NEXUSFERA', title: 'NEXUSFERA · Conecta. Aprende. Crea. Descubre.', description: DESC, url: SITE, locale: 'es_ES', images: [{ url: '/brand/og.png', width: 1200, height: 630, alt: 'NEXUSFERA' }] },
  twitter: { card: 'summary_large_image', title: 'NEXUSFERA · Conecta. Aprende. Crea. Descubre.', description: DESC, images: ['/brand/og.png'] },
};
export const viewport: Viewport = { viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#130c28' }, { media: '(prefers-color-scheme: light)', color: '#ffffff' }] };
export default async function Root({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get('nx_theme')?.value, nonce = (await headers()).get('x-nonce') ?? undefined;
  const fixed = theme === 'dark' || theme === 'light' ? theme : undefined;
  const loc = await visitorLocale();
  return <html lang={loc} dir={dirOf(loc)} data-theme={fixed} suppressHydrationWarning><body>
    {!fixed && <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'` }} />}
    <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebApplication', name: 'NEXUSFERA', url: SITE,
      applicationCategory: 'SocialNetworkingApplication', operatingSystem: 'Web', description: metadata.description,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, inLanguage: ['es', 'en', 'fr', 'pt', 'it', 'de', 'ru', 'ar'],
    }) }} />
    {children}<Pwa /></body></html>;
}
