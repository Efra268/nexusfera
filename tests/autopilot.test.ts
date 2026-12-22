import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, one, q } from '@nexusfera/database/client';
import { maintain } from '@nexusfera/modules/autopilot/autopilot';
import type { Collected } from '@nexusfera/modules/news/collect';
import { storeArticles } from '@nexusfera/modules/news/news';
import { minorBirthdate, person, type Client } from './helpers';

let a: Client, b: Client, kid: Client;
const tag = Math.random().toString(36).slice(2, 8);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
beforeAll(async () => { [a, b, kid] = [await person({ name: `José Núñez ${tag}`, interests: ['science'] }), await person(), await person({ birthdate: minorBirthdate(), interests: ['science'] })]; });
afterAll(closeDb);

describe('finding people', () => {
  const find = async (c: Client, query: string) => (await c.ok('GET', `/people?${query}`)).map((p: any) => p.id);
  it('ignores accents and word order, accepts @username, and hides who blocked you', async () => {
    for (const s of [`jose nunez ${tag}`, `${tag} JOSÉ`, `@${a.handle}`, a.handle.slice(0, 7)]) expect(await find(b, `q=${encodeURIComponent(s)}`), s).toContain(a.id);
    expect(await find(b, `q=${encodeURIComponent(`${tag} zzz`)}`)).toEqual([]);
    expect(await find(b, 'q=%25')).toEqual([]); // a wildcard is just a character
    await a.ok('PUT', `/users/${b.id}/block`, { on: true }); expect(await find(b, `q=${a.handle}`)).toEqual([]);
    await a.ok('PUT', `/users/${b.id}/block`, { on: false });
  });
  it('filters by badge and topic; browsing and suggestions keep adults and minors apart', async () => {
    await q('UPDATE profiles SET verified=$2 WHERE user_id=$1', [a.id, JSON.stringify({ kind: 'media', topic: null, title: `Diario ${tag}`, since: '' })]);
    expect(await find(b, `q=diario ${tag}&kind=media`)).toEqual([a.id]); expect(await find(b, `q=diario ${tag}&kind=official`)).toEqual([]);
    expect(await find(b, `q=${tag}&topic=science`)).toEqual([a.id]);
    expect(await find(a, 'topic=science')).not.toContain(kid.id); expect(await find(kid, '')).not.toContain(a.id);
    expect((await a.ok('GET', '/sidebar')).people.map((p: any) => p.id)).not.toContain(kid.id);
  });
});
describe('pins', () => {
  it('messages: both sides see them, at most three, and only members can pin', async () => {
    const { id } = await a.ok('POST', '/conversations', { kind: 'direct', members: [b.id] }), m: string[] = [];
    for (let i = 0; i < 4; i++) m.push((await a.ok('POST', `/conversations/${id}/messages`, { body: `m${i}` })).id);
    for (const x of m.slice(0, 3)) await b.ok('PUT', `/messages/${x}/pin`, { on: true });
    expect((await a.call('PUT', `/messages/${m[3]}/pin`, { on: true })).data.error).toBe('pin_limit');
    await a.ok('PUT', `/messages/${m[0]}/pin`, { on: false }); await a.ok('PUT', `/messages/${m[3]}/pin`, { on: true });
    expect((await b.ok('GET', `/conversations/${id}`)).pinned.map((x: any) => x.body).sort()).toEqual(['m1', 'm2', 'm3']);
    expect((await kid.call('PUT', `/messages/${m[1]}/pin`, { on: false })).status).toBe(404);
    const ch = (await a.ok('POST', '/conversations', { kind: 'channel', title: 'Canal' })).id; await b.ok('POST', `/channels/${ch}/join`);
    const c = (await a.ok('POST', `/conversations/${ch}/messages`, { body: 'aviso' })).id;
    expect((await b.call('PUT', `/messages/${c}/pin`, { on: true })).data.error).toBe('read_only');
  });
  it('a post stays first on its own profile only', async () => {
    const old = await a.ok('POST', '/posts', { body: 'El importante' }); await a.ok('POST', '/posts', { body: 'Otro' });
    expect((await b.call('PUT', `/posts/${old.id}/pin`, { on: true })).status).toBe(404);
    await a.ok('PUT', `/posts/${old.id}/pin`, { on: true });
    expect((await b.ok('GET', `/users/${a.handle}`)).posts[0]).toMatchObject({ id: old.id, pinned: true, reason: { code: 'pinned' } });
    await a.ok('DELETE', `/posts/${old.id}`); expect((await b.ok('GET', `/users/${a.handle}`)).posts[0].body).toBe('Otro');
  });
});
describe('autopilot', () => {
  const art = (n: number, days = 0): Collected => ({ url: `https://e.x/${tag}/${n}`, title: `Titular ${n}`, summary: 'Resumen', published: new Date(Date.now() - days * 86400_000).toISOString(), opinion: n === 1, source: 'Prueba', lang: 'fr', category: 'sports' });
  it('stores only what is new, and the list says when it was updated', async () => {
    await q(`INSERT INTO settings(key,value) VALUES ('news.refreshed','true') ON CONFLICT (key) DO UPDATE SET updated_at=now()`); // as if just refreshed: no network here
    expect(await storeArticles([art(1), art(2)])).toBe(2); expect(await storeArticles([art(1), art(2), art(3)])).toBe(1);
    const r = await a.ok('GET', '/news?lang=fr&category=sports');
    expect(r.articles.filter((x: any) => x.url.includes(tag))).toHaveLength(3); expect(Date.parse(r.updated_at)).toBeGreaterThan(Date.now() - 60_000);
  });
  it('cleans what expired once a day and keeps what is in use', async () => {
    await storeArticles([art(9, 60)]);
    const used = await a.ok('POST', '/media', PNG), lost = await a.ok('POST', '/media', PNG); await a.ok('POST', '/posts', { media: [used.id] });
    await q(`UPDATE media SET created_at=now()-interval '3 days' WHERE id=ANY($1::uuid[])`, [[used.id, lost.id]]);
    await q(`UPDATE settings SET updated_at=now()-interval '2 days' WHERE key='autopilot.cleaned'`);
    expect(await maintain()).toBe(true); expect(await maintain()).toBe(false);
    expect((await q('SELECT id FROM media WHERE id=ANY($1::uuid[])', [[used.id, lost.id]])).map((x) => x.id)).toEqual([used.id]);
    expect(await one('SELECT 1 FROM news_articles WHERE url=$1', [art(9).url])).toBeUndefined(); expect(await one('SELECT 1 FROM news_articles WHERE url=$1', [art(1).url])).toBeDefined();
    expect((await a.ok('GET', '/me')).me.id).toBe(a.id);
  });
});
