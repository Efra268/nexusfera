import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';
const root = path.resolve(import.meta.dirname, '../..');
// One .env for the app and the commands. Variables already set in the system win.
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
// On Render the public URL is known only after deploy; use it when APP_URL was left blank, so HTTPS cookies and HSTS turn on by themselves.
if (!process.env.APP_URL && process.env.RENDER_EXTERNAL_URL) process.env.APP_URL = process.env.RENDER_EXTERNAL_URL;
const config: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ['core', 'agents', 'integrations', 'database', 'modules', 'security'].map((p) => `@nexusfera/${p}`),
  serverExternalPackages: ['pg', '@electric-sql/pglite', '@electric-sql/pglite-pgvector'],
  turbopack: { root },
  outputFileTracingRoot: root,
  outputFileTracingIncludes: { '/**': ['../../database/migrations/*.sql'] },
  async headers() {
    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob:",
      "font-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self'",
      "worker-src 'self'",
      "manifest-src 'self'",
    ].join('; ');
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/:path*', headers: [
      { key: 'Content-Security-Policy', value: csp },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
      { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
      { key: 'X-DNS-Prefetch-Control', value: 'off' },
    ] }];
  },
};
export default config;
