import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { minorBirthdate, person, type Client } from './helpers';

let boss: Client, a: Client, b: Client;
beforeAll(async () => { [boss, a, b] = [await person({ role: 'admin' }), await person(), await person()]; });
afterAll(closeDb);
const ask = { kind: 'official', title: 'Embajada de Prueba', proof: 'https://example.org/embajada, sección de equipo' };
const seen = async (c: Client) => (await b.ok('GET', `/users/${c.handle}`)).profile.verified;

describe('verification', () => {
  it('only an administrator can give a badge, and nobody can write their own', async () => {
    for (const [m, p, body] of [['PUT', `/admin/users/${a.id}/verified`, { verified: { kind: 'founder', title: 'Yo' } }], ['GET', '/admin/verifications', undefined]] as const) expect((await a.call(m, p, body)).status).toBe(403);
    await a.ok('PATCH', '/me', { verified: { kind: 'founder', title: 'Yo' }, bio: 'hola' });
    expect(await seen(a)).toBeNull();
  });
  it('request, single queue, review with a corrected title, and badge next to the name everywhere', async () => {
    await a.ok('POST', '/me/verification', ask);
    expect((await a.call('POST', '/me/verification', ask)).data.error).toBe('verification_open');
    const [r] = (await boss.ok('GET', '/admin/verifications')).filter((x: any) => x.handle === a.handle);
    expect(r.proof).toBe(ask.proof); expect((await boss.ok('GET', '/notifications')).some((n: any) => n.kind === 'verification_request')).toBe(true);
    await boss.ok('POST', `/admin/verifications/${r.id}`, { approve: true, title: 'Embajada de Prueba en Francia' });
    expect((await boss.call('POST', `/admin/verifications/${r.id}`, { approve: true })).status).toBe(404); // decided once
    expect(await seen(a)).toMatchObject({ kind: 'official', topic: null, title: 'Embajada de Prueba en Francia' });
    expect(JSON.stringify(await b.ok('GET', `/users/${a.handle}`))).not.toContain('example.org'); // the evidence stays private
    const p = await a.ok('POST', '/posts', { body: 'Comunicado' });
    expect((await b.ok('GET', `/posts/${p.id}`)).post.author.verified.kind).toBe('official');
    await a.ok('POST', `/posts/${p.id}/comments`, { body: 'Nota' });
    expect((await b.ok('GET', `/posts/${p.id}`)).comments[0].verified.kind).toBe('official');
  });
  it('a new name loses the badge; other changes keep it; it can be withdrawn', async () => {
    await a.ok('PATCH', '/me', { bio: 'Otra' }); expect(await seen(a)).not.toBeNull();
    await a.ok('PATCH', '/me', { name: 'Presidente Real' }); expect(await seen(a)).toBeNull();
    expect((await boss.call('PUT', `/admin/users/${a.id}/verified`, { verified: { kind: 'expert', title: 'Biología' } })).data.error).toBe('topic_required');
    await boss.ok('PUT', `/admin/users/${a.id}/verified`, { verified: { kind: 'expert', topic: 'science', title: 'Biología' } });
    expect(await seen(a)).toMatchObject({ kind: 'expert', topic: 'science' });
    await boss.ok('PUT', `/admin/users/${a.id}/verified`, { verified: null }); expect(await seen(a)).toBeNull();
  });
  it('a rejection needs a reason, which the person can read; minors cannot ask', async () => {
    await b.ok('POST', '/me/verification', { kind: 'creator', topic: 'entertainment', title: 'Canal', proof: 'https://example.org/mi-canal-de-video' });
    const [r] = (await boss.ok('GET', '/admin/verifications')).filter((x: any) => x.handle === b.handle);
    expect((await boss.call('POST', `/admin/verifications/${r.id}`, { approve: false })).data.error).toBe('note_required');
    await boss.ok('POST', `/admin/verifications/${r.id}`, { approve: false, note: 'El enlace no te menciona' });
    expect((await b.ok('GET', '/me/verification')).request).toMatchObject({ status: 'rejected', note: 'El enlace no te menciona' });
    const kid = await person({ birthdate: minorBirthdate() });
    expect((await kid.call('POST', '/me/verification', ask)).data.error).toBe('verification_adults');
  });
});
