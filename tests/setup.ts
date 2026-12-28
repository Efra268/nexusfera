import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
// TEST_DATABASE_URL runs the same suite on a real PostgreSQL server.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else { delete process.env.DATABASE_URL; process.env.PGLITE_DIR = 'memory://'; }
process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'nx-uploads-'));
for (const k of ['OPENAI_API_KEY', 'XAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'GROQ_API_KEY', 'CLOUDFLARE_AI_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'OPEN_MODELS_BASE_URL', 'APP_URL', 'TRUST_PROXY']) delete process.env[k];
