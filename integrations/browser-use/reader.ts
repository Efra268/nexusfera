import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from '@nexusfera/database/client';

export type Page = { url: string; title: string; text: string };
export type PageError = 'bad_url' | 'unreachable' | 'empty' | 'timeout' | 'busy' | 'failed';
/** Each page opens a whole browser: a few at once is all a small server can take. */
const MAX_BROWSERS = 2, TIMEOUT_MS = 50_000;
/** The browser visits pages nobody has checked, so it gets what it needs to start and none of the server's keys. */
const PASS = ['PATH', 'HOME', 'USERPROFILE', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'PATHEXT', 'LOCALAPPDATA', 'APPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMDATA'];
let open = 0;

/** Set by nexusfera.py once `python nexusfera.py navegador` has installed browser-use. */
export const canBrowse = () => Boolean(process.env.NEXUS_WEB_PYTHON);

/** Opens one public page in a throwaway browser and returns its text. Never throws. */
export async function readPage(url: string, signal?: AbortSignal): Promise<Page | { error: PageError }> {
  const python = process.env.NEXUS_WEB_PYTHON;
  const script = path.join(/* turbopackIgnore: true */ projectRoot(), 'integrations/browser-use/reader.py');
  if (!python || !existsSync(script)) return { error: 'failed' };
  if (open >= MAX_BROWSERS) return { error: 'busy' };
  open++;
  try {
    return await new Promise((resolve) => {
      const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => PASS.includes(k.toUpperCase()))) as NodeJS.ProcessEnv;
      const p = spawn(python, ['-I', script, url], { env, windowsHide: true, signal, timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
      let out = '', err = '';
      p.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
      p.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-500); });
      p.on('error', (e) => { if (!signal?.aborted) console.error('[web]', e.message); });
      p.on('close', (_, killed) => {
        try {
          const r = JSON.parse(out);
          if (r.error === 'failed') console.error('[web]', err.trim());
          resolve(r);
        } catch {
          if (!signal?.aborted) console.error('[web]', killed ?? err.trim());
          resolve({ error: killed ? 'timeout' : 'failed' });
        }
      });
    });
  } finally { open--; }
}
