import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Patterns are assembled from pieces so this file never matches itself.
const SHAPES: [string, RegExp][] = [
  ['Stripe key', new RegExp('\\b[sr]k_(live|test)_' + '[0-9A-Za-z]{20,}')],
  ['Stripe webhook secret', new RegExp('\\bwhsec_' + '[0-9A-Za-z]{24,}')],
  ['Google API key', new RegExp('\\bAIza' + '[0-9A-Za-z_-]{35}')],
  ['Groq key', new RegExp('\\bgsk_' + '[0-9A-Za-z]{30,}')],
  ['OpenAI-style key', new RegExp('\\bsk-(proj-|or-v1-|ant-)?' + '[0-9A-Za-z_-]{32,}')],
  ['Neon password', new RegExp('\\bnpg_' + '[0-9A-Za-z]{8,}')],
  ['private key', new RegExp('-----BEGIN [A-Z ]*PRIVATE ' + 'KEY-----\\n[A-Za-z0-9+/]{40}')],
  ['database URL with a password', /postgres(ql)?:\/\/[^:\s'"]+:(?!password@|\*\*\*|\$\{|<)[^@\s'"]{8,}@(?!localhost|127\.0\.0\.1|db[:/]|host)[a-z0-9.-]+\./],
  ['password written in code', /\b(PASSWORD|password)["']?\s*[:=]\s*['"](?!(current|new)-password['"])[^'"$\s{}]*(\s[^'"$\s{}]+)*[0-9A-Za-z!@#%^&*_-]{6,}['"]/],
];
// Not secrets: translated interface texts, vendored agent skills and the lockfile.
const SKIP = /^(\.agents|\.claude)\/|package-lock\.json$|skills-lock\.json$|apps\/web\/lib\/i18n\.ts$|\.(png|jpe?g|ico|webp|mp4|woff2?|zip)$/;

describe('repository', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter((f) => f && !SKIP.test(f) && existsSync(f));
  it('has no hardcoded secret or password', () => {
    const found: string[] = [];
    for (const f of files) {
      const lines = readFileSync(f, 'utf8').split('\n');
      for (const [what, re] of SHAPES) lines.forEach((l, i) => { if (re.test(l)) found.push(`${f}:${i + 1} ${what}`); }); // never prints the value
    }
    expect(found).toEqual([]);
  });
  it('would catch one', () => {
    const line = `const password = '${'correct-' + 'horse-9'}';`;
    expect(SHAPES.some(([, re]) => re.test(line))).toBe(true);
    expect(files.length).toBeGreaterThan(100);
  });
  it('keeps .env out of git', () => expect(files).not.toContain('.env'));
});
