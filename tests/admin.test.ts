import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { overview } from '@nexusfera/modules/admin/admin';
import { person } from './helpers';

afterAll(closeDb);

describe('admin overview', () => {
  it('buckets the new-accounts chart by the admin\'s timezone, not UTC', async () => {
    await person(); // a fresh account created "now"
    const zone = 'America/El_Salvador'; // UTC-6: late evening here is already the next day in UTC
    const o = await overview(zone);
    expect(o.signups).toHaveLength(14);
    const localToday = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date()); // YYYY-MM-DD
    expect((o.signups.at(-1) as { day: string }).day).toBe(localToday);
    // An invalid zone must not crash the dashboard; it falls back to a valid run.
    expect((await overview('Not/AZone')).signups).toHaveLength(14);
  });
});
