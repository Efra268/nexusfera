import type { MetadataRoute } from 'next';

// Served by Next at /sitemap.xml and referenced from robots.txt. Lists the public, crawlable pages.
// Per-account pages (home, study, messages…) are private and omitted. Reads only NEXT_PUBLIC_SITE_URL.
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nexusfera.onrender.com';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const page = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly') =>
    ({ url: `${SITE}${path}`, lastModified: now, changeFrequency, priority });
  return [
    page('/', 1, 'daily'),
    page('/novedades', 0.7, 'weekly'),
    page('/terms', 0.3, 'monthly'),
    page('/privacidad', 0.3, 'monthly'),
  ];
}
