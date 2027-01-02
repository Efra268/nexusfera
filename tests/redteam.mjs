// Red-team battery against the local copy. Each check asserts the attack FAILS. http://localhost:3100
// Run against a running server: node tests/redteam.mjs (set the URL at the top). The same checks run in CI via tests/security.test.ts.
import assert from 'node:assert/strict';
const PW = `Pw-${crypto.randomUUID()}`;
const U = 'http://localhost:3100', H = 'origin: ' + U;
const run = Date.now().toString(36).slice(-5); let n = 0, pass = 0; const bad = [];
const req = async (m, p, body, cookie = '', extra = {}) => {
  const r = await fetch(U + '/api' + p, { method: m, redirect: 'manual', headers: { ...(m === 'GET' ? {} : { origin: U }), ...(cookie ? { cookie } : {}), ...extra }, body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body) });
  let d = null; try { d = await r.json(); } catch { /* not json */ }
  return { status: r.status, d, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '', raw: r };
};
async function person(o = {}) {
  const h = `atk${run}${++n}`;
  const r = await req('POST', '/auth/signup', { email: `${h}@e.test`, password: PW, name: o.name ?? h, handle: h, birthdate: o.birthdate ?? '1990-05-05', country: 'SV', locale: 'es', interests: [], terms: true });
  assert.equal(r.status, 200, 'signup ' + JSON.stringify(r.d));
  const me = await req('GET', '/me', undefined, r.cookie);
  return { h, cookie: r.cookie, id: me.d.me.id };
}
const check = async (name, fn) => { try { await fn(); pass++; console.log('  blocked:', name); } catch (e) { bad.push(name + ' -> ' + e.message.split('\n')[0]); console.log('  LEAK   :', name, '::', e.message.split('\n')[0]); } };

const a = await person(), b = await person(), kid = await person({ birthdate: `${new Date().getFullYear() - 14}-01-01` });
const post = (await req('POST', '/posts', { body: 'secreto de A' }, a.cookie)).d;
const dm = (await req('POST', '/conversations', { kind: 'direct', members: [b.id] }, a.cookie)).d;
await req('POST', `/conversations/${dm.id}/messages`, { body: 'mensaje privado A-B' }, a.cookie);

console.log('\n== Authentication and sessions');
await check('no session reaches /me', async () => assert.equal((await req('GET', '/me', undefined, '')).status, 401));
await check('forged session token', async () => assert.equal((await req('GET', '/me', undefined, 'nx_session=' + 'a'.repeat(43))).status, 401));
await check('admin route as plain user', async () => assert.equal((await req('GET', '/admin/overview', undefined, a.cookie)).status, 403));
await check('moderator route as plain user', async () => assert.equal((await req('GET', '/mod/reports', undefined, a.cookie)).status, 403));
await check('self-promote to admin', async () => { await req('PUT', `/admin/users/${a.id}/role`, { role: 'admin' }, a.cookie); assert.notEqual((await req('GET', '/me', undefined, a.cookie)).d.me.role, 'admin'); });

console.log('\n== Cross-account access');
await check('read a DM you are not in', async () => assert.equal((await req('GET', `/conversations/${dm.id}`, undefined, kid.cookie)).status, 404));
await check('post into someone else\'s DM', async () => assert.equal((await req('POST', `/conversations/${dm.id}/messages`, { body: 'intruso' }, kid.cookie)).status, 404));
await check('delete another user\'s post', async () => { await req('DELETE', `/posts/${post.id}`, undefined, b.cookie); assert.ok((await req('GET', `/posts/${post.id}`, undefined, a.cookie)).d.post); });
await check('edit another user\'s profile (no such route)', async () => assert.equal((await req('PATCH', `/users/${a.id}`, { name: 'hacked' }, b.cookie)).status, 404));
await check('grant yourself a verified badge', async () => { await req('PATCH', '/me', { verified: { kind: 'founder', title: 'x' } }, a.cookie); assert.equal((await req('GET', `/users/${a.h}`, undefined, b.cookie)).d.profile.verified, null); });
await check('pin a message in a foreign chat', async () => { const m = (await req('GET', `/conversations/${dm.id}`, undefined, a.cookie)).d.messages[0]; assert.equal((await req('PUT', `/messages/${m.id}/pin`, { on: true }, kid.cookie)).status, 404); });

console.log('\n== CSRF and origin');
await check('write with foreign Origin', async () => assert.equal((await req('POST', '/posts', { body: 'csrf' }, a.cookie, { origin: 'https://evil.test' })).status, 403));
await check('write with no Origin', async () => { const r = await fetch(U + '/api/posts', { method: 'POST', headers: { cookie: a.cookie }, body: '{"body":"x"}' }); assert.equal(r.status, 403); });

console.log('\n== Injection and input');
await check('SQL in handle lookup', async () => assert.equal((await req('GET', `/users/${encodeURIComponent("' OR '1'='1")}`, undefined, a.cookie)).status, 404));
await check('SQL in search', async () => { const r = await req('GET', `/people?q=${encodeURIComponent("'; DROP TABLE users;--")}`, undefined, a.cookie); assert.equal(r.status, 200); assert.ok((await req('GET', '/me', undefined, a.cookie)).d.me, 'users table gone'); });
await check('huge body rejected', async () => assert.ok([400, 413].includes((await req('POST', '/posts', { body: 'x'.repeat(200000) }, a.cookie)).status)));
await check('bad uuid in path', async () => assert.equal((await req('GET', '/posts/not-a-uuid', undefined, a.cookie)).status, 404));
await check('script/html upload refused', async () => assert.equal((await req('POST', '/media', new TextEncoder().encode('<svg onload=alert(1)>'), a.cookie, { 'content-type': 'image/svg+xml' })).status, 415));
await check('negative poll / malformed json', async () => assert.equal((await fetch(U + '/api/posts', { method: 'POST', headers: { origin: U, cookie: a.cookie }, body: '{bad json' })).status, 400));

console.log('\n== Minor protection');
await check('adult cannot DM a minor', async () => assert.equal((await req('POST', '/conversations', { kind: 'direct', members: [kid.id] }, a.cookie)).d.error, 'age_protection'));
await check('minor cannot open a channel', async () => assert.equal((await req('POST', '/conversations', { kind: 'channel', title: 'x' }, kid.cookie)).d.error, 'age_protection'));
await check('minor cannot request verification', async () => { const rr = await req('POST', '/me/verification', { kind: 'creator', topic: 'science', title: 'Mi canal', proof: 'x'.repeat(30) }, kid.cookie); assert.equal(rr.d?.error, 'verification_adults', 'status '+rr.status+' body '+JSON.stringify(rr.d)); });

console.log('\n== Media privacy');
const mid = (await req('POST', '/media', Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cff03f0003030201a8c2b2a80000000049454e44ae426082', 'hex'), a.cookie, { 'content-type': 'application/octet-stream' })).d;
await check('private media not served to strangers', async () => assert.equal((await req('GET', `/media/${mid.id}`, undefined, b.cookie)).status, 404));

console.log('\n== Rate limiting');
await check('login throttled after many tries', async () => { let got = false; for (let i = 0; i < 12; i++) if ((await req('POST', '/auth/login', { email: `${a.h}@e.test`, password: 'wrong' })).d?.error === 'rate_limited') { got = true; break; } assert.ok(got, 'never throttled'); });

console.log(`\n${pass}/${pass + bad.length} attacks blocked.`);
if (bad.length) { console.log('LEAKS:\n' + bad.map((x) => ' - ' + x).join('\n')); process.exit(1); }
