import { afterAll, describe, expect, it } from 'vitest';
import { closeDb, one } from '@nexusfera/database/client';
import { CHANGELOG, latestUpdate, localAt, publishedAt } from '../apps/web/lib/changelog';
import { isUnseen } from '../apps/web/lib/news';
import { Client, PASSWORD } from './helpers';

afterAll(closeDb);

describe('Novedades', () => {
  it('shows each update at the moment it was published, on the reader\'s clock', () => {
    const at = '2026-12-26T02:26:16Z';
    expect(localAt(at, 'America/El_Salvador')).toBe('2026-12-25T20:26:16');
    expect(localAt(at, 'Europe/Madrid')).toBe('2026-12-26T03:26:16');
    expect(publishedAt(at, 'es', 'America/El_Salvador')).toMatch(/^25 de diciembre de 2026.*20:26/);
    expect(publishedAt(at, 'es', 'Europe/Madrid')).toMatch(/^26 de diciembre de 2026.*3:26/);
    expect(localAt('2026-12-25T00:00:00', 'Asia/Tokyo')).toBe('2026-12-25T00:00:00'); // opens at local midnight everywhere
  });
  it('dates every entry with a valid moment that is not in the future, newest on top', () => {
    for (const u of CHANGELOG) {
      expect(u.at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ?$/);
      expect(Date.parse(u.at), u.title[0]).toBeLessThanOrEqual(Date.now());
      expect(u.at <= latestUpdate, u.title[0]).toBe(true);
    }
  });
  it('does not announce again what a device already saw', () => {
    expect(isUnseen(null, latestUpdate)).toBe(true);
    expect(isUnseen('2026-12-24', latestUpdate)).toBe(true);
    expect(isUnseen(latestUpdate, latestUpdate)).toBe(false);
  });
  it('keeps the time zone the browser reports at sign-up, and ignores an invalid one', async () => {
    const zone = async (handle: string, timezone: string) => {
      const r = await new Client().raw('POST', '/auth/signup', { email: `${handle}@example.test`, password: PASSWORD, name: handle, handle, birthdate: '1990-05-05', country: 'ES', locale: 'es', interests: [], terms: true, timezone });
      expect(r.status).toBe(200);
      return (await one<{ timezone: string }>('SELECT timezone FROM profiles WHERE handle=$1', [handle]))!.timezone;
    };
    const run = Date.now().toString(36);
    expect(await zone(`tz1${run}`, 'Europe/Madrid')).toBe('Europe/Madrid');
    expect(await zone(`tz2${run}`, 'Nope/Nowhere')).toBe('America/El_Salvador');
  });
});
