import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { DEFAULT_PREFS, diversify, scoreCandidate } from '@nexusfera/modules/social-network/feed';
import { stripJpegMetadata } from '@nexusfera/modules/multimedia/media';
import { Client, minorBirthdate, PASSWORD, person } from './helpers';

afterAll(closeDb);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const NONE = '00000000-0000-4000-8000-000000000000';

describe('posts', () => {
  it('publishes, detects topic, language and tags, and handles reactions, polls, comments, saves and reposts', async () => {
    const [a, b] = [await person(), await person()];
    const p = await a.ok('POST', '/posts', { body: `Hoy he entendido la derivada y la integral en matemáticas #Cálculo @${b.handle}`, poll: ['Sí', 'No'] });
    expect(p).toMatchObject({ topic: 'math', lang: 'es', tags: ['cálculo'] });
    expect((await b.ok('GET', '/notifications')).map((n: any) => n.kind)).toContain('mention');
    expect((await b.ok('PUT', `/posts/${p.id}/reaction`, { kind: 'insight' })).reactions).toEqual({ insight: 1 });
    expect((await b.ok('PUT', `/posts/${p.id}/reaction`, { kind: 'like' })).reactions).toEqual({ like: 1 });
    await b.ok('POST', `/posts/${p.id}/vote`, { option: p.poll[0].id });
    expect((await b.ok('POST', `/posts/${p.id}/vote`, { option: p.poll[1].id })).poll.map((o: any) => o.votes)).toEqual([1, 0]); // one vote each
    expect((await b.call('POST', `/posts/${p.id}/vote`, { option: NONE })).status).toBeLessThan(500);
    await b.ok('POST', `/posts/${p.id}/comments`, { body: '¡Bien!' });
    const c = (await a.ok('GET', `/posts/${p.id}`)).comments[0];
    await a.ok('POST', `/posts/${p.id}/comments`, { body: 'Gracias', parentId: c.id });
    expect((await b.ok('GET', '/notifications')).map((n: any) => n.kind)).toContain('reply');
    // Like a comment (c is b's comment), and let its author edit it.
    await a.ok('PUT', `/comments/${c.id}/like`, { on: true });
    await b.ok('PATCH', `/comments/${c.id}`, { body: '¡Muy bien!' });
    const cc = (await a.ok('GET', `/posts/${p.id}`)).comments.find((x: any) => x.id === c.id);
    expect(cc).toMatchObject({ likes: 1, liked: true, body: '¡Muy bien!', edited: true });
    expect((await a.call('PATCH', `/comments/${c.id}`, { body: 'no' })).status).toBe(404); // not the author
    await b.ok('PUT', `/posts/${p.id}/saved`, { on: true });
    expect(await b.ok('GET', '/saved')).toHaveLength(1);
    // The author can edit their own post; it re-detects language/tags and is marked edited. Others cannot.
    const e = await a.ok('PATCH', `/posts/${p.id}`, { body: 'Now in English about history #Rome' });
    expect(e).toMatchObject({ body: 'Now in English about history #Rome', lang: 'en', tags: ['rome'], edited: true });
    expect((await b.call('PATCH', `/posts/${p.id}`, { body: 'hacked' })).status).toBe(404);
    const rp = await b.ok('POST', '/posts', { repostOf: p.id });
    expect(rp.repost.id).toBe(p.id);
    expect(await b.ok('POST', '/posts', { repostOf: p.id })).toEqual({ undone: true });
    expect((await b.call('DELETE', `/posts/${p.id}`)).status).toBe(404); // not the author
    await a.ok('DELETE', `/posts/${p.id}`);
    expect((await b.call('GET', `/posts/${p.id}`)).status).toBe(404);
  });
  it('blocking hides both ways, and SQL or HTML in text is just text', async () => {
    const [a, b] = [await person(), await person()];
    const evil = `'); DROP TABLE posts;-- <script>alert(1)</script>`;
    const p = await a.ok('POST', '/posts', { body: evil });
    expect(p.body).toBe(evil);
    await b.ok('PUT', `/users/${a.id}/block`, { on: true });
    for (const c of [b, a]) expect((await c.ok('GET', '/feed?mode=latest')).posts.some((x: any) => x.author.id === (c === b ? a.id : b.id))).toBe(false);
    expect((await b.call('GET', `/posts/${p.id}`)).status).toBe(404);
    expect((await a.call('PUT', `/users/${b.id}/follow`, { on: true })).status).toBe(403);
    expect((await b.ok('GET', `/search?q=${encodeURIComponent('%')}${encodeURIComponent('_')}`)).posts).toEqual([]);
  });
  it('accepts real images only, keeps them private to their audience, and removes GPS data', async () => {
    const [a, b] = [await person(), await person()];
    expect((await a.call('POST', '/media', Buffer.from('<svg onload="alert(1)"/>'))).status).toBe(415);
    const m = await a.ok('POST', '/media', PNG);
    expect((await b.raw('GET', `/media/${m.id}`)).status).toBe(404); // not shared yet
    expect((await b.call('POST', '/posts', { body: 'stolen', media: [m.id] })).status).toBe(400);
    const p = await a.ok('POST', '/posts', { media: [m.id] });
    // A large video in parts: in order, exact sizes, unusable until complete, served whole and by ranges across parts.
    const M4 = 4 * 1024 * 1024, big = Buffer.alloc(M4 + 1000, 7); Buffer.from('1a45dfa3', 'hex').copy(big); big[M4] = 99;
    expect((await a.call('POST', `/media?total=${500 * 1024 * 1024}`, big.subarray(0, M4))).data.error).toBe('file_too_big');
    const v = await a.ok('POST', `/media?total=${big.length}`, big.subarray(0, M4));
    expect((await a.call('POST', '/posts', { media: [v.id] })).data.error).toBe('bad_media');
    expect((await b.call('PUT', `/media/${v.id}/parts/1`, big.subarray(M4))).status).toBe(404);
    expect((await a.call('PUT', `/media/${v.id}/parts/1`, big.subarray(M4 + 1))).data.error).toBe('bad_part');
    await a.ok('PUT', `/media/${v.id}/parts/1`, big.subarray(M4));
    await a.ok('POST', '/posts', { media: [v.id] });
    expect(Buffer.from(await (await b.raw('GET', `/media/${v.id}`)).arrayBuffer()).equals(big)).toBe(true);
    const tail = await b.raw('GET', `/media/${v.id}`, undefined, { range: `bytes=${M4}-` });
    expect(tail.headers.get('content-range')).toBe(`bytes ${M4}-${big.length - 1}/${big.length}`); expect((await tail.arrayBuffer()).byteLength).toBe(1000);
    const r = await b.raw('GET', `/media/${m.id}`, undefined, { range: 'bytes=0-7' });
    expect([r.status, r.headers.get('content-type'), (await r.arrayBuffer()).byteLength]).toEqual([206, 'image/png', 8]);
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 6, 71, 80, 83, 33, 0xff, 0xdb, 0, 3, 9, 0xff, 0xda, 1, 2]);
    expect([...stripJpegMetadata(jpeg)]).toEqual([0xff, 0xd8, 0xff, 0xdb, 0, 3, 9, 0xff, 0xda, 1, 2]);
    // Stickers: a built-in on a comment, and saving/sending one of your own images.
    await a.ok('POST', `/posts/${p.id}/comments`, { sticker: 'p:fire' });
    const sv = await a.ok('POST', '/stickers', { media_id: m.id });
    expect((await a.ok('GET', '/stickers')).mine.map((x: any) => x.id)).toContain(sv.id);
    await a.ok('POST', `/posts/${p.id}/comments`, { sticker: `m:${m.id}` });
    expect((await a.call('POST', `/posts/${p.id}/comments`, { sticker: 'p:nope' })).data.error).toBe('bad_sticker');
    expect((await a.call('POST', `/posts/${p.id}/comments`, {})).status).toBe(400); // neither text nor sticker
    expect((await a.ok('GET', `/posts/${p.id}`)).comments.some((x: any) => x.sticker === 'p:fire')).toBe(true);
  });
});

describe('comment photos and @-mentions', () => {
  it('attaches a photo to a comment and rejects media that is not yours', async () => {
    const a = await person(), b = await person();
    const p = await a.ok('POST', '/posts', { body: 'hilo' });
    const m = await a.ok('POST', '/media', PNG);
    await a.ok('POST', `/posts/${p.id}/comments`, { body: 'mira', mediaId: m.id });
    expect((await a.ok('GET', `/posts/${p.id}`)).comments.some((x: any) => x.media_id === m.id)).toBe(true);
    expect((await b.raw('GET', `/media/${m.id}`)).status).toBe(200); // others can see a comment's photo (public post)
    await a.ok('POST', `/posts/${p.id}/comments`, { mediaId: m.id }); // photo-only comment is allowed
    expect((await b.call('POST', `/posts/${p.id}/comments`, { body: 'x', mediaId: m.id })).data.error).toBe('bad_media'); // not b's media
    expect((await a.call('POST', `/posts/${p.id}/comments`, { mediaId: NONE })).data.error).toBe('bad_media');
  });
  it('suggests people to @-mention by handle prefix, excluding self', async () => {
    const a = await person(), b = await person();
    const list = await a.ok('GET', `/people/mention?q=${b.handle}`);
    expect(list.map((x: any) => x.handle)).toContain(b.handle);
    expect((await a.ok('GET', `/people/mention?q=${a.handle}`)).map((x: any) => x.handle)).not.toContain(a.handle);
    expect(await a.ok('GET', '/people/mention?q=')).toEqual([]);
  });
});

describe('recommendations', () => {
  it('ranks by taste, explains why, and obeys the person', async () => {
    const reader = await person({ interests: ['math'] }), author = await person(), friend = await person();
    const mk = async (c: Client, body: string) => (await c.ok('POST', '/posts', { body })).id as string;
    const sport = await mk(author, 'El equipo de fútbol ganó la final olímpica');
    const math = await mk(author, 'Un teorema precioso de geometría y álgebra');
    const chat = await mk(friend, 'Buenos días a todo el mundo');
    await reader.ok('PUT', `/users/${friend.id}/follow`, { on: true });
    const general = async (query = '') => (await reader.ok('GET', `/feed?mode=latest${query}`)).posts.map((p: any) => p.id).filter((x: string) => [sport, math, chat].includes(x));
    expect((await general()).sort()).toEqual([sport, math, chat].sort()); expect(await general('&topic=math')).toEqual([math]); expect((await general('&topic=nope')).length).toBe(3);
    const mine = async (mode = 'for-you') => (await reader.ok('GET', `/feed?mode=${mode}`)).posts.filter((p: any) => [sport, math, chat].includes(p.id));
    let f = await mine();
    expect(f.at(-1).id).toBe(sport);
    expect(Object.fromEntries(f.map((p: any) => [p.id, p.reason.code]))).toMatchObject({ [math]: 'interest', [chat]: 'following' });
    expect((await mine('following')).map((p: any) => p.id)).toEqual([chat]);
    expect((await mine('latest')).map((p: any) => p.id)).toEqual([chat, math, sport]);
    expect((await mine('discover')).map((p: any) => p.id)).toEqual([sport, math]); // outside the usual bubble first
    await reader.ok('POST', `/posts/${sport}/not-interested`);
    expect((await mine()).map((p: any) => p.id)).not.toContain(sport);
    await reader.ok('PUT', '/feed/preferences', { ...DEFAULT_PREFS, muted_topics: ['math'] });
    expect((await mine()).map((p: any) => p.id)).not.toContain(math);
  });
  it('learns from what the person saves, through pgvector similarity', async () => {
    const reader = await person(), author = await person();
    const seed = await author.ok('POST', '/posts', { body: 'volcanes submarinos y corales tropicales' });
    const near = await author.ok('POST', '/posts', { body: 'más volcanes submarinos con corales' });
    const far = await author.ok('POST', '/posts', { body: 'receta casera para preparar croquetas' });
    await reader.ok('PUT', `/posts/${seed.id}/saved`, { on: true });
    const f = (await reader.ok('GET', '/feed')).posts, at = (id: string) => f.findIndex((p: any) => p.id === id);
    expect(at(near.id)).toBeLessThan(at(far.id));
    expect(f[at(near.id)].reason.code).toBe('similar');
  });
  it('diversity breaks up one loud author; popularity is capped', () => {
    const c = (id: string, author_id: string, engagement: number) => scoreCandidate({ id, author_id, topic: 'arts', similarity: 0, age_h: 1, engagement, followed: false, interest: false, seen: 0, mine: false, staff: false, has_video: false }, DEFAULT_PREFS, 'for-you');
    expect(c('a', 'x', 1e6).score).toBeCloseTo(c('b', 'x', 39).score, 5);
    expect(c('v', 'x', 5).score).toBeGreaterThan(c('z', 'x', 0).score); // engagement (now fed by unique views) lifts popularity, within the cap
    const vid = (e: number) => scoreCandidate({ id: 'vi', author_id: 'x', topic: 'arts', similarity: 0, age_h: 1, engagement: e, followed: false, interest: false, seen: 0, mine: false, staff: false, has_video: true }, DEFAULT_PREFS, 'for-you');
    expect(vid(10).score).toBeGreaterThan(c('t', 'x', 10).score); // a watched video outranks a text post with the same engagement
    const items = [c('1', 'x', 30), c('2', 'x', 30), c('3', 'x', 30), c('4', 'y', 8)];
    expect(diversify(items, 100, 4).map((i) => i.id).indexOf('4')).toBe(1);
  });
  it('home focus lifts a kind of content without touching the default blend', () => {
    const base = { similarity: 0, age_h: 1, engagement: 5, followed: false, interest: false, seen: 0, mine: false, staff: false, has_video: false };
    const sci = (focus: any) => scoreCandidate({ ...base, id: 's', author_id: 'x', topic: 'science' }, DEFAULT_PREFS, 'for-you', focus);
    const debate = (focus: any) => scoreCandidate({ ...base, id: 'd', author_id: 'y', topic: 'politics' }, DEFAULT_PREFS, 'for-you', focus);
    const arts = (focus: any) => scoreCandidate({ ...base, id: 'a', author_id: 'z', topic: 'arts' }, DEFAULT_PREFS, 'for-you', focus);
    // 'all' (the default, and the same as omitting the arg) changes nothing.
    expect(sci('all').score).toBeCloseTo(scoreCandidate({ ...base, id: 's', author_id: 'x', topic: 'science' }, DEFAULT_PREFS, 'for-you').score, 5);
    // Aprender lifts learning topics; Debates lifts argument topics; neither pushes down an off-topic post below its own baseline.
    expect(sci('learn').score).toBeGreaterThan(sci('all').score);
    expect(debate('debate').score).toBeGreaterThan(debate('all').score);
    expect(arts('learn').score).toBeCloseTo(arts('all').score, 5);
    expect(sci('debate').score).toBeCloseTo(sci('all').score, 5);
  });
  it('your own fresh post and staff posts rank higher in For you', () => {
    const base = { topic: 'arts', similarity: 0, age_h: 0, engagement: 0, followed: false, interest: false, seen: 0, mine: false, staff: false, has_video: false };
    const mine = scoreCandidate({ ...base, id: 'm', author_id: 'me', mine: true }, DEFAULT_PREFS, 'for-you');
    const plain = scoreCandidate({ ...base, id: 'p', author_id: 'x' }, DEFAULT_PREFS, 'for-you');
    const staff = scoreCandidate({ ...base, id: 's', author_id: 'y', staff: true }, DEFAULT_PREFS, 'for-you');
    expect(mine.reason!.code).toBe('yours'); expect(mine.score).toBeGreaterThan(plain.score);
    expect(staff.reason!.code).toBe('staff'); expect(staff.score).toBeGreaterThan(plain.score);
  });
  it('splits the feed: videos go to the video feed, everything else to posts', async () => {
    const u = await person();
    const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(32)]);
    const vm = await u.ok('POST', '/media', WEBM);
    const vpost = await u.ok('POST', '/posts', { body: 'mi video', media: [vm.id] });
    const tpost = await u.ok('POST', '/posts', { body: 'solo texto, sin video' });
    const latest = async (kind: string) => (await u.ok('GET', `/feed?mode=latest&kind=${kind}`)).posts.map((p: any) => p.id);
    const vids = await latest('video'), texts = await latest('text');
    expect(vids).toContain(vpost.id); expect(vids).not.toContain(tpost.id);
    expect(texts).toContain(tpost.id); expect(texts).not.toContain(vpost.id);
    const reel = (await u.ok('GET', '/videos')).posts.map((p: any) => p.id);
    expect(reel).toContain(vpost.id); expect(reel).not.toContain(tpost.id);
  });
  it('shows your own post in For you right after publishing', async () => {
    const self = await person();
    const p = await self.ok('POST', '/posts', { body: 'mi propia publicación recién hecha' });
    const feed = (await self.ok('GET', '/feed')).posts;
    const found = feed.find((x: any) => x.id === p.id);
    expect(found, 'own post missing from For you').toBeTruthy();
    expect(found.reason.code).toBe('yours');
  });
});

describe('scheduled posts', () => {
  it('hides a future post from others until its time and rejects a past time', async () => {
    const [a, b] = [await person(), await person()];
    const future = new Date(Date.now() + 3600e3).toISOString();
    const p = await a.ok('POST', '/posts', { body: 'Desde el futuro', scheduledAt: future });
    expect(p.scheduled).toBeTruthy();
    expect((await b.call('GET', `/posts/${p.id}`)).status).toBe(404); // not public yet
    expect((await a.ok('GET', `/posts/${p.id}`)).post.scheduled).toBeTruthy(); // the author sees their own
    expect((await a.call('POST', '/posts', { body: 'tarde', scheduledAt: new Date(Date.now() - 1000).toISOString() })).data.error).toBe('bad_schedule');
  });
});
describe('discover people', () => {
  it('browses people by shared interests and hides those already followed', async () => {
    const me = await person({ interests: ['math', 'science'] });
    const b = await person({ interests: ['math', 'arts'] });
    await person({ interests: ['sports'] });
    const browse = await me.ok('GET', '/people');
    const hit = browse.find((p: any) => p.id === b.id);
    expect(hit).toBeTruthy();
    expect(hit.shared).toBe(1); // math in common
    await me.ok('PUT', `/users/${b.id}/follow`, { on: true });
    expect((await me.ok('GET', '/people')).some((p: any) => p.id === b.id)).toBe(false); // followed drops out of discovery
  });
});
describe('account privacy, list visibility and best friends', () => {
  it('saves any of the eight interface languages', async () => {
    const a = await person();
    for (const l of ['ru', 'ar', 'de', 'pt', 'it', 'en', 'es'] as const) await a.ok('PATCH', '/me', { locale: l });
    expect((await a.ok('GET', '/me')).me.locale).toBe('es');
  });
  it('saves a region and a profile frame, and rejects invalid ones', async () => {
    const a = await person();
    await a.ok('PATCH', '/me', { timezone: 'America/El_Salvador', frame: 'christmas' });
    const me = (await a.ok('GET', '/me')).me;
    expect(me.timezone).toBe('America/El_Salvador');
    expect(me.frame).toBe('christmas');
    expect((await a.call('PATCH', '/me', { timezone: 'Not/AReal_Zone' })).status).toBe(400);
    expect((await a.call('PATCH', '/me', { frame: 'rainbow' })).status).toBe(400);
  });
  it('shows presence on a profile and rejects a cover that is not your media', async () => {
    const a = await person();
    const prof = (await a.ok('GET', `/users/${a.handle}`)).profile;
    expect(typeof prof.online).toBe('boolean');
    expect((await a.call('PATCH', '/me', { cover_id: 'not-your-media' })).status).toBe(400);
    expect((await a.call('PATCH', '/me', { cover_id: 'preset:bogus' })).status).toBe(400);
    await a.ok('PATCH', '/me', { cover_id: 'preset:xmas' });
    expect((await a.ok('GET', `/users/${a.handle}`)).profile.cover_id).toBe('preset:xmas');
  });
  it('claims the Christmas season gift and earns the badge', async () => {
    const a = await person();
    await a.ok('POST', '/season/claim', { season: 'xmas2026' });
    const me = (await a.ok('GET', '/me')).me;
    expect(me.seasons).toContain('xmas2026');
    expect(me.frame).toBe('christmas');
    expect(me.cover_id).toBe('preset:xmas');
    expect((await a.call('POST', '/season/claim', { season: 'nope' })).status).toBe(400);
  });
  it('stories: audiences, viewing and view counts', async () => {
    const a = await person(), b = await person(), c = await person();
    const media = async () => (await q<{ id: string }>(`INSERT INTO media(owner_id,kind,mime,bytes) VALUES ($1,'image','image/webp',10) RETURNING id`, [a.id]))[0].id;
    await a.ok('POST', '/stories', { media_id: await media(), audience: 'public' });
    // Everyone sees a public story and the author gets a tray.
    expect((await b.ok('GET', '/stories')).some((x: any) => x.id === a.id)).toBe(true);
    const us = await b.ok('GET', `/stories/user/${a.id}`);
    expect(us.stories).toHaveLength(1);
    const sid = us.stories[0].id;
    await b.ok('POST', `/stories/${sid}/view`);
    await b.ok('POST', `/stories/${sid}/view`); // idempotent
    expect((await a.ok('GET', `/stories/${sid}/viewers`)).count).toBe(1);
    expect((await b.call('GET', `/stories/${sid}/viewers`)).status).toBe(403); // only the owner
    // A 'select' story is visible only to the chosen people.
    await a.ok('POST', '/stories', { media_id: await media(), audience: 'select', allow: [b.id] });
    expect((await b.ok('GET', `/stories/user/${a.id}`)).stories).toHaveLength(2);
    expect((await c.ok('GET', `/stories/user/${a.id}`)).stories).toHaveLength(1);
    // Delete removes it.
    await a.ok('DELETE', `/stories/${sid}`);
    expect((await a.ok('GET', `/stories/user/${a.id}`)).stories.some((s: any) => s.id === sid)).toBe(false);
  });
  it('private accounts approve followers and hide posts until then', async () => {
    const [a, b] = [await person(), await person()];
    await a.ok('PATCH', '/me', { private: true });
    expect(await b.ok('PUT', `/users/${a.id}/follow`, { on: true })).toMatchObject({ pending: true });
    const post = await a.ok('POST', '/posts', { body: 'mi cuenta es privada' });
    expect((await b.call('GET', `/posts/${post.id}`)).status).toBe(404); // not yet approved
    expect((await b.ok('GET', `/users/${a.handle}`)).profile.requested).toBe(true);
    expect((await a.ok('GET', '/follow-requests')).map((x: any) => x.id)).toContain(b.id);
    await a.ok('POST', `/users/${b.id}/accept-follow`);
    expect((await b.ok('GET', `/posts/${post.id}`)).post.id).toBe(post.id); // visible after approval
    expect((await b.ok('GET', `/users/${a.handle}`)).profile.followers).toBe(1); // approved only
  });
  it('honours follower/following list visibility and close-friends audience', async () => {
    const [a, b, c] = [await person(), await person(), await person()];
    await a.ok('PATCH', '/me', { followers_public: false });
    await b.ok('PUT', `/users/${a.id}/follow`, { on: true });
    expect((await b.call('GET', `/users/${a.handle}/followers`)).status).toBe(403); // list hidden
    expect(await a.ok('GET', `/users/${a.handle}/followers`)).toHaveLength(1); // owner still sees
    await c.ok('PUT', `/users/${a.id}/follow`, { on: true });
    await a.ok('PUT', `/users/${c.id}/close`, { on: true }); // c is a best friend, b is not
    const cp = await a.ok('POST', '/posts', { body: 'solo para mejores amigos', audience: 'close' });
    expect((await c.ok('GET', `/posts/${cp.id}`)).post.id).toBe(cp.id); // best friend sees it
    expect((await b.call('GET', `/posts/${cp.id}`)).status).toBe(404); // follower but not a best friend
  });
});

describe('welcome post for new users', () => {
  it('pins the admin-chosen post to the top of a new user\'s feed, and clears', async () => {
    const admin = await person({ role: 'admin' });
    const author = await person();
    const p = await author.ok('POST', '/posts', { body: 'Bienvenidos a NEXUSFERA' });
    const fresh = await person(); // account created just now

    // Nothing pinned yet: no post is forced to the top with the welcome reason.
    let f = await fresh.ok('GET', '/feed?mode=latest');
    expect(f.posts[0]?.reason?.code).not.toBe('welcome');

    await admin.ok('PUT', '/admin/welcome', { postId: p.id });
    f = await fresh.ok('GET', '/feed?mode=latest');
    expect(f.posts[0].id).toBe(p.id);
    expect(f.posts[0].reason.code).toBe('welcome');
    expect(f.posts.filter((x: { id: string }) => x.id === p.id)).toHaveLength(1); // no duplicate

    // An account older than the welcome window does not get it pinned.
    const old = await person();
    await q(`UPDATE users SET created_at = now() - interval '40 days' WHERE id=$1`, [old.id]);
    expect((await old.ok('GET', '/feed?mode=latest')).posts[0]?.reason?.code).not.toBe('welcome');

    // Only an admin may set the welcome post.
    expect((await author.call('PUT', '/admin/welcome', { postId: p.id })).status).toBe(403);

    await admin.ok('PUT', '/admin/welcome', { postId: null });
    expect((await fresh.ok('GET', '/feed?mode=latest')).posts[0]?.reason?.code).not.toBe('welcome');
  });
});


describe('story and cover media', () => {
  it('shows a story to whoever may see the story, and to nobody else', async () => {
    const author = await person(), viewer = await person(), outsider = await person();
    const m = await author.ok('POST', '/media', PNG);
    expect((await viewer.raw('GET', `/media/${m.id}`)).status).toBe(404); // not shared yet
    const s = await author.ok('POST', '/stories', { media_id: m.id, audience: 'public' });
    expect((await viewer.raw('GET', `/media/${m.id}`)).status).toBe(200);
    await q(`UPDATE stories SET audience='close' WHERE id=$1`, [s.id]);
    expect((await outsider.raw('GET', `/media/${m.id}`)).status).toBe(404);
    await q(`UPDATE stories SET audience='public', expires_at=now()-interval '1 minute' WHERE id=$1`, [s.id]);
    expect((await viewer.raw('GET', `/media/${m.id}`)).status).toBe(404);
    expect((await author.raw('GET', `/media/${m.id}`)).status).toBe(200);
  });
  it('shows an uploaded profile cover to other people', async () => {
    const author = await person(), viewer = await person();
    const m = await author.ok('POST', '/media', PNG);
    await author.ok('PATCH', '/me', { cover_id: m.id });
    expect((await viewer.raw('GET', `/media/${m.id}`)).status).toBe(200);
  });
});
