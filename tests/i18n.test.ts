import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../apps/web/lib/elements';
import { ELEMENT_NAMES } from '../apps/web/lib/element-names';
import { errorText, LOCALES, translator, type Key, type Locale } from '../apps/web/lib/i18n';

// That every key exists in the eight languages is checked by the compiler (see OVERLAY); this covers what types cannot see.
const locales = Object.keys(LOCALES) as Locale[];
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
  f.name === 'node_modules' ? [] : f.isDirectory() ? sources(path.join(dir, f.name)) : f.name.endsWith('.ts') ? [readFileSync(path.join(dir, f.name), 'utf8')] : []);

describe('interface texts', () => {
  it('explains every error the server can send, in every language', () => {
    const code = ['modules', 'core', 'security', 'integrations'].flatMap(sources).join('\n');
    const thrown = [...code.matchAll(/new AppError\([^\n]*?\)/g)].flatMap((m) => [...m[0].matchAll(/'([a-z][a-z_]+)'/g)].map((x) => x[1]));
    expect(thrown.length).toBeGreaterThan(50);
    for (const l of locales) {
      const t = translator(l), generic = errorText(t, 'server');
      expect([...new Set(thrown)].filter((c) => c !== 'server' && errorText(t, c) === generic), l).toEqual([]);
    }
  });
  it('has a text for every notification', () => {
    const kinds = [...sources('modules').join('\n').matchAll(/notify\([^\n]*?\)/g)].flatMap((m) => [...m[0].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])).filter((k) => !['question', 'pending'].includes(k));
    expect(kinds).toContain('solution');
    for (const k of new Set(kinds)) expect(translator('es')(`n_${k}` as Key), k).toBeTruthy();
  });
  it('names the 118 elements in every language', () => {
    expect(ELEMENTS.map((e) => e.n)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
    for (const names of Object.values(ELEMENT_NAMES)) { expect(names).toHaveLength(118); expect(new Set(names).size).toBe(118); }
    expect([ELEMENT_NAMES.fr[78], ELEMENT_NAMES.de[25], ELEMENT_NAMES.pt[46], ELEMENT_NAMES.it[81], ELEMENT_NAMES.ru[91], ELEMENT_NAMES.ar[7]]).toEqual(['Or', 'Eisen', 'Prata', 'Piombo', 'Уран', 'أكسجين']);
  });
});
