import type { MetadataRoute } from 'next';

// Served by Next at /robots.txt. Lets search engines crawl the public pages, keeps them out of the
// API and the private, per-account areas (which only redirect to the landing for a crawler anyway).
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nexusfera.onrender.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/settings', '/saved', '/messages', '/search'] }],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
