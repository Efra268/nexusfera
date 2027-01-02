import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { minorBirthdate, person } from './helpers';

afterAll(closeDb);

describe('adding people to a group', () => {
  it('lets the owner add, and the newcomer only sees what comes after', async () => {
    const [owner, a, late, other] = [await person(), await person(), await person(), await person()];
    const id = (await owner.ok('POST', '/conversations', { kind: 'group', title: 'Equipo', members: [a.id] })).id;
    await owner.ok('POST', `/conversations/${id}/messages`, { body: 'antes de que llegaras' });
    expect((await a.call('POST', `/conversations/${id}/members`, { members: [late.id] })).status).toBe(403);
    expect((await other.call('POST', `/conversations/${id}/members`, { members: [late.id] })).status).toBe(404);
    expect((await owner.ok('POST', `/conversations/${id}/members`, { members: [late.id] })).added).toBe(1);
    expect((await owner.call('POST', `/conversations/${id}/members`, { members: [late.id] })).data.error).toBe('pick_people');
    await owner.ok('POST', `/conversations/${id}/messages`, { body: 'bienvenida' });
    expect((await late.ok('GET', `/conversations/${id}`)).messages.map((m: any) => m.body)).toEqual(['bienvenida']);
    expect((await a.ok('GET', `/conversations/${id}`)).messages).toHaveLength(2);
    expect((await late.ok('GET', '/conversations'))[0].unread).toBe(0); // opened above
    // Once the owner leaves, any member can add.
    await owner.ok('DELETE', `/conversations/${id}`);
    expect((await a.ok('POST', `/conversations/${id}/members`, { members: [other.id] })).added).toBe(1);
  });
  it('never mixes minors and adults, and respects blocks', async () => {
    const [owner, adult, minor, blocked] = [await person(), await person(), await person({ birthdate: minorBirthdate() }), await person()];
    const id = (await owner.ok('POST', '/conversations', { kind: 'group', title: 'Equipo', members: [adult.id] })).id;
    expect((await owner.call('POST', `/conversations/${id}/members`, { members: [minor.id] })).data.error).toBe('age_protection');
    await adult.ok('PUT', `/users/${blocked.id}/block`, { on: true });
    expect((await owner.call('POST', `/conversations/${id}/members`, { members: [blocked.id] })).data.error).toBe('cannot_message');
  });
  it('is only for groups', async () => {
    const [a, b, c] = [await person(), await person(), await person()];
    const direct = (await a.ok('POST', '/conversations', { kind: 'direct', members: [b.id] })).id;
    expect((await a.call('POST', `/conversations/${direct}/members`, { members: [c.id] })).status).toBe(404);
  });
});
