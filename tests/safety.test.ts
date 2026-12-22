import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { DEFAULT_PREFS, diversify, scoreCandidate } from '@nexusfera/modules/social-network/feed';
import { stripJpegMetadata } from '@nexusfera/modules/multimedia/media';
import { Client, minorBirthdate, PASSWORD, person } from './helpers';

afterAll(closeDb);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const NONE = '00000000-0000-4000-8000-000000000000';

describe('messaging and child protection', () => {
  it('delivers, counts unread, shows receipts only if both allow them, and keeps outsiders out', async () => {
    const [a, b, x] = [await person(), await person(), await person()];
    const { id } = await a.ok('POST', '/conversations', { kind: 'direct', members: [b.id] });
    expect((await b.ok('POST', '/conversations', { kind: 'direct', members: [a.id] })).id).toBe(id);
    const m = await a.ok('POST', `/conversations/${id}/messages`, { body: 'Hola' });
    expect((await b.ok('GET', '/me')).badges.messages).toBe(1);
    expect((await b.ok('GET', `/conversations/${id}`)).messages[0].body).toBe('Hola');
    expect((await b.ok('GET', '/me')).badges.messages).toBe(0);
    expect((await a.ok('GET', `/conversations/${id}?after=${m.created_at}`)).messages).toEqual([]);
    expect((await a.ok('GET', `/conversations/${id}`)).members[0].read_at > m.created_at).toBe(true);
    await a.ok('PATCH', '/me', { read_receipts: false });
    expect((await a.ok('GET', `/conversations/${id}`)).members[0].read_at).toBeNull();
    expect((await x.call('GET', `/conversations/${id}`)).status).toBe(404);
    expect((await x.call('POST', `/conversations/${id}/messages`, { body: 'hey' })).status).toBe(404);
    await b.ok('PUT', `/users/${a.id}/block`, { on: true });
    expect((await a.call('POST', `/conversations/${id}/messages`, { body: 'again' })).status).toBe(403);
  });
  it('adults and minors cannot share private conversations or groups; minors cannot send media', async () => {
    const [adult, kid, kid2] = [await person(), await person({ birthdate: minorBirthdate() }), await person({ birthdate: minorBirthdate() })];
    expect((await adult.call('POST', '/conversations', { kind: 'direct', members: [kid.id] })).data.error).toBe('age_protection');
    expect((await kid.call('POST', '/conversations', { kind: 'direct', members: [adult.id] })).data.error).toBe('age_protection');
    expect((await adult.call('POST', '/conversations', { kind: 'group', title: 'g', members: [kid.id, kid2.id] })).data.error).toBe('age_protection');
    const { id } = await kid.ok('POST', '/conversations', { kind: 'direct', members: [kid2.id] });
    const pic = await kid.ok('POST', '/media', PNG);
    expect((await kid.call('POST', `/conversations/${id}/messages`, { mediaId: pic.id })).data.error).toBe('media_restricted');
    await kid.ok('POST', `/conversations/${id}/messages`, { body: '¿cuántos años tienes?' });
    expect(await q('SELECT 1 FROM reports WHERE target_user_id=$1', [kid.id])).toHaveLength(0); // one signal is not a pattern
    await kid.ok('POST', `/conversations/${id}/messages`, { body: 'mándame una foto y no se lo digas a nadie' });
    const [r] = await q('SELECT * FROM reports WHERE target_user_id=$1', [kid.id]);
    expect(r).toMatchObject({ priority: 100, reason: 'safety_rule' });
    expect(r.evidence).toContain('cuántos años');
  });
  it('channels: only the owner writes', async () => {
    const [a, b] = [await person(), await person()];
    const { id } = await a.ok('POST', '/conversations', { kind: 'channel', title: 'Avisos' });
    await b.ok('POST', `/channels/${id}/join`);
    expect((await b.call('POST', `/conversations/${id}/messages`, { body: 'x' })).data.error).toBe('read_only');
    await a.ok('POST', `/conversations/${id}/messages`, { body: 'Bienvenidos' });
    const seen = await b.ok('GET', `/conversations/${id}`);
    expect([seen.messages.length, seen.members, seen.can_write]).toEqual([1, [], false]);
  });
});

describe('communities', () => {
  it('private communities need approval and hide their posts and files', async () => {
    const [o, m, x] = [await person(), await person(), await person()];
    const { slug } = await o.ok('POST', '/communities', { name: 'Física Teórica', description: '', topic: 'science', isPrivate: true });
    expect(slug).toMatch(/^fisica-teorica/);
    const p = await o.ok('POST', '/posts', { body: 'secreto interno', communitySlug: slug });
    expect(await m.ok('POST', `/communities/${slug}/join`)).toEqual({ role: 'pending' });
    expect((await m.call('GET', `/posts/${p.id}`)).status).toBe(404);
    expect((await m.call('PUT', `/communities/${slug}/members/${m.id}`, { role: 'moderator' })).status).toBe(403);
    await o.ok('PUT', `/communities/${slug}/members/${m.id}`, { role: 'member' });
    expect((await m.ok('GET', `/communities/${slug}`)).posts).toHaveLength(1);
    expect((await m.call('POST', '/posts', { repostOf: p.id })).data.error).toBe('private_community');
    expect((await x.ok('GET', `/search?q=secreto`)).posts).toEqual([]);
    expect((await x.call('POST', '/posts', { body: 'x', communitySlug: slug })).status).toBe(403);
  });
});

describe('moderation', () => {
  let mod: Client, admin: Client;
  beforeAll(async () => { mod = await person({ role: 'moderator' }); admin = await person({ role: 'admin' }); });
  it('does not flag political, religious or scientific debate', async () => {
    const a = await person();
    for (const body of ['El gobierno es un desastre y la oposición peor', 'Dios no existe, y puedo argumentarlo', 'La educación sexual reduce los embarazos adolescentes', 'The war crimes of the regime must be judged']) await a.ok('POST', '/posts', { body });
    expect(await q('SELECT 1 FROM reports WHERE target_user_id=$1', [a.id])).toHaveLength(0);
  });
  it('report, evidence, suspension, appeal and reinstatement', async () => {
    const [bad, victim] = [await person(), await person()];
    const p = await bad.ok('POST', '/posts', { body: 'insulto personal' });
    await victim.ok('POST', '/reports', { kind: 'post', id: p.id, reason: 'harassment' });
    await bad.ok('DELETE', `/posts/${p.id}`); // deleting does not erase the evidence
    const r = (await mod.ok('GET', '/mod/reports')).find((r: any) => r.target_id === p.id);
    expect(r.evidence).toBe('insulto personal');
    expect((await mod.call('POST', `/mod/reports/${r.id}`, { action: 'suspend' })).data.error).toBe('note_required');
    await mod.ok('POST', `/mod/reports/${r.id}`, { action: 'suspend', note: 'Acoso', days: 3 });
    expect((await bad.call('GET', '/feed')).data.error).toBe('suspended');
    expect((await bad.ok('GET', '/me/standing')).actions[0].note).toBe('Acoso');
    await bad.ok('POST', '/me/appeals', { body: 'Fue un malentendido, lo siento.' });
    const ap = (await mod.ok('GET', '/mod/appeals')).find((x: any) => x.handle === bad.handle);
    await mod.ok('POST', `/mod/appeals/${ap.id}`, { accept: true });
    expect((await bad.call('GET', '/feed')).status).toBe(200);
  });
  it('moderators cannot sanction staff or reach administration', async () => {
    const [v] = [await person()];
    await v.ok('POST', '/reports', { kind: 'user', id: admin.id, reason: 'other' });
    const r = (await mod.ok('GET', '/mod/reports')).find((r: any) => r.target_id === admin.id);
    expect((await mod.call('POST', `/mod/reports/${r.id}`, { action: 'ban', note: 'x' })).status).toBe(403);
    expect((await mod.call('GET', '/admin/overview')).status).toBe(403);
    expect((await admin.ok('GET', '/admin/overview')).totals.users).toBeGreaterThan(3);
    expect((await admin.call('PUT', `/admin/users/${admin.id}/role`, { role: 'user' })).status).toBe(400);
  });
});
