import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';
const root = path.resolve(import.meta.dirname, '../..');
// One .env for the app and the commands. Variables already set in the system win.
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const config: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ['core', 'agents', 'integrations', 'database', 'modules', 'security'].map((p) => `@nexusfera/${p}`),
  serverExternalPackages: ['pg', '@electric-sql/pglite', '@electric-sql/pglite-pgvector'],
  turbopack: { root },
  outputFileTracingRoot: root,
  outputFileTracingIncludes: { '/**': ['../../database/migrations/*.sql'] },
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
    ] }];
  },
};
export default config;
