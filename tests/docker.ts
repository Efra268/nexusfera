/**
 * The server installation, as documentation/DESPLIEGUE.md describes it: builds and starts the containers, fills them,
 * makes a backup, destroys everything and restores it. Needs Docker, port 3000 free, and a .env with APP_URL=http://localhost:3000.
 * It uses its own Compose project, so it never touches the containers or volumes of a real installation.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const U = 'http://localhost:3000', PART = 4 * 1024 * 1024, PASSWORD = 'correct horse battery';
const env = { ...process.env, POSTGRES_PASSWORD: 'onlyForThisTest1', BACKUP_KEEP: '2', BACKUP_DIR: process.env.TEST_BACKUP_DIR ?? mkdtempSync(path.join(tmpdir(), 'nx-backups-')) };
const project = ['compose', '-p', 'nexusfera-test', '--env-file', '.env', '-f', 'infrastructure/docker-compose.yml'];
const compose = (...args: string[]) => execFileSync('docker', [...project, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 });
const fails = (...args: string[]) => { try { compose(...args); } catch (e: any) { return `${e.stdout}${e.stderr}`; } throw new Error(`Should have failed: ${args.join(' ')}`); };
const sql = (text: string, db = 'nexusfera') => compose('exec', '-T', 'db', 'psql', '-U', 'nexusfera', '-d', db, '-Atc', text).trim();
const backups = () => compose('run', '--rm', 'backup', 'list').trim().split('\n').filter(Boolean);
const step = async (name: string, f: () => unknown) => { const t = Date.now(); await f(); console.log(`ok   ${name} (${Date.now() - t} ms)`); };
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

let cookie = '';
async function call(method: string, url: string, body?: unknown) {
  const bin = body instanceof Uint8Array;
  const r = await fetch(`${U}/api${url}`, { method, headers: { cookie, connection: 'close', ...(method === 'GET' ? {} : { origin: U }), ...(body && !bin ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : bin ? (body as any) : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${url} -> ${r.status} ${await r.text()}`);
  return r;
}
const enter = async (url: string, body: unknown) => { cookie = ''; cookie = (await call('POST', url, body)).headers.get('set-cookie')!.split(';')[0]; };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const video = randomBytes(9 * 1024 * 1024); Buffer.from([0x1a, 0x45, 0xdf, 0xa3]).copy(video);
let photoId = '', videoId = '', postId = '';
const everythingIsThere = async () => {
  await enter('/auth/login', { email: 'ada@example.test', password: PASSWORD });
  for (const [id, bytes] of [[photoId, png], [videoId, video]] as const) assert.equal(sha(Buffer.from(await (await call('GET', `/media/${id}`)).arrayBuffer())), sha(bytes));
  assert.match(await (await call('GET', `/posts/${postId}`)).text(), /Una copia con ñ y 日本/);
};
/** Sends a photo slowly, so that the server is told to stop halfway. */
const slowUpload = () => new Promise<number>((done, fail) => {
  const r = request(`${U}/api/media`, { method: 'POST', headers: { cookie, origin: U, 'content-length': png.length } }, (res) => { res.resume(); done(res.statusCode!); });
  r.on('error', fail); r.write(png.subarray(0, 40)); setTimeout(() => r.end(png.subarray(40)), 3000);
});

let failed = false;
try {
  compose('down', '-v');
  await step('build and start', () => compose('up', '-d', '--wait', '--wait-timeout', '180'));
  await step('sign up, photo, 9 MiB video and post', async () => {
    await enter('/auth/signup', { email: 'ada@example.test', password: PASSWORD, name: 'Ada', handle: 'ada', birthdate: '1990-05-05', locale: 'es', interests: [], terms: true });
    photoId = ((await (await call('POST', '/media', png)).json()) as any).id;
    videoId = ((await (await call('POST', `/media?total=${video.length}`, video.subarray(0, PART))).json()) as any).id;
    for (let n = 1; n * PART < video.length; n++) await call('PUT', `/media/${videoId}/parts/${n}`, video.subarray(n * PART, (n + 1) * PART));
    postId = ((await (await call('POST', '/posts', { body: 'Una copia con ñ y 日本', media: [photoId, videoId] })).json()) as any).id;
    await everythingIsThere();
  });
  await step('make-admin', async () => { compose('exec', '-T', 'web', 'npm', 'run', 'make-admin', '--', 'ada@example.test'); assert.equal(((await (await call('GET', '/me')).json()) as any).me.role, 'admin'); });
  await step('stopping lets an upload finish', async () => {
    const upload = slowUpload(); upload.catch(() => {});
    await new Promise((r) => setTimeout(r, 1000));
    await once(spawn('docker', [...project, 'stop', 'web'], { env, stdio: 'ignore' }), 'exit'); // not blocking: the upload runs in this process
    assert.equal(await upload, 200);
    compose('up', '-d', '--wait', 'web');
  });
  await step('the first backup is made without asking, and checks out', () => {
    for (let i = 0; !backups().length; i++) { assert.ok(i < 30, compose('logs', 'backup')); execFileSync('sleep', ['1']); }
    compose('run', '--rm', 'backup', 'now');
    assert.match(compose('run', '--rm', 'backup', 'check'), /4 of 4 files|5 of 5 files/);
    assert.equal(sql(`SELECT count(*) FROM pg_database WHERE datname LIKE '%check%'`), '0');
  });
  await step('unchanged files take no extra space, and old backups go away', () => {
    compose('run', '--rm', 'backup', 'now'); compose('run', '--rm', 'backup', 'now');
    const names = backups(); assert.equal(names.length, 2);
    const inode = (n: string) => compose('run', '--rm', '--entrypoint', 'stat', 'backup', '-c', '%i', `/backups/${n}/uploads/${photoId}`).trim();
    assert.equal(inode(names[0]), inode(names[1]));
  });
  await step('a backup that fails leaves the good ones alone', () => {
    const before = backups();
    fails('run', '--rm', '-e', 'PGPASSWORD=wrong', 'backup', 'now');
    assert.deepEqual(backups(), before);
  });
  await step('restoring refuses while the application is running', async () => { assert.match(fails('run', '--rm', 'restore'), /Stop the application/); await everythingIsThere(); });
  await step('everything is lost, and comes back from the backup', async () => {
    const [name] = backups().slice(-1);
    compose('down', '-v');
    compose('run', '--rm', 'restore', name);
    compose('up', '-d', '--wait');
    await everythingIsThere();
    assert.equal(((await (await call('GET', '/me')).json()) as any).me.role, 'admin');
    await call('POST', '/media', png); // the application can still write to the folder
  });
  await step('going back in time keeps the replaced database', async () => {
    const [name] = backups().slice(-1);
    await call('POST', '/posts', { body: 'Escrito después de la copia', media: [] });
    compose('stop', 'web');
    compose('run', '--rm', 'restore', name);
    compose('up', '-d', '--wait');
    await everythingIsThere();
    assert.equal(sql(`SELECT count(*) FROM posts WHERE body LIKE 'Escrito después%'`), '0');
    const old = sql(`SELECT max(datname) FROM pg_database WHERE datname LIKE 'nexusfera_before_%'`);
    assert.equal(sql(`SELECT count(*) FROM posts WHERE body LIKE 'Escrito después%'`, old), '1');
  });
  console.log('Everything passed.');
} catch (e: any) {
  failed = true; console.error(e.stderr || '', e);
  try { console.error(compose('logs', '--tail', '40')); } catch { /* nothing started */ }
} finally { if (!process.env.KEEP) compose('down', '-v'); }
process.exitCode = failed ? 1 : 0;
