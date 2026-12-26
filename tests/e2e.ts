/**
 * Drives the production build in a real browser: three people, every screen, scripted AI answers.
 * Needs `npm run build` first, and Playwright with Chromium available. Screenshots go to tests/shots/.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.E2E_PORT ?? 3199), U = `http://localhost:${PORT}`, root = process.cwd(), dir = mkdtempSync(path.join(tmpdir(), 'nx-e2e-'));
const shots = path.join(root, 'tests/shots'); mkdirSync(shots, { recursive: true });
Object.assign(process.env, { NEXUSFERA_ROOT: root, PGLITE_DIR: path.join(dir, 'db'), UPLOAD_DIR: path.join(dir, 'up'), ALLOW_EMBEDDED_DB: '1', APP_URL: U });
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; else process.env.DATABASE_URL = '';
for (const k of ['OPENAI_API_KEY', 'XAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY']) process.env[k] = ''; // empty, so a local .env cannot fill them
const require = createRequire(import.meta.url);
const { chromium } = require('playwright') as any;
const { fakeAi, PASSWORD } = await import('./helpers');
const { signup, userByToken } = await import('@nexusfera/modules/auth/auth');
const { closeDb, q } = await import('@nexusfera/database/client');
const { NEXUSIA_ID } = await import('@nexusfera/modules/ai/nexusia');
const run = Date.now().toString(36).slice(-6);

const quiz = JSON.stringify({ questions: Array.from({ length: 5 }, (_, i) => ({ question: `Pregunta ${i + 1}: ¿cuánto es $${i}+1$?`, options: [`${i + 1}`, '90', '91', '92'], answer: 0, explanation: `Se suma: $${i}+1=${i + 1}$.` })) });
const ai = await fakeAi((b) => {
  const s = JSON.stringify(b.messages);
  if (s.includes('multiple-choice')) return { text: quiz };
  if (s.includes('Provoca un fallo')) return { status: 500 };
  if (s.includes('You find citation data')) return { text: JSON.stringify({ quote: 'La memoria se construye cada día', page: '42', type: 'book', authors: ['García, María José'], year: '2019', title: 'El tiempo interior', publisher: 'Planeta' }) };
  if (/ranslat/.test(b.messages[0].content) && s.includes('Sunlight')) return { text: 'La luz del Sol tarda ocho minutos.' };
  return { text: 'Respuesta de prueba con **negrita** y la fórmula \\(x^2\\).' };
});
// The administrator exists before the server starts, as `npm run make-admin` would leave it.
assert.equal((await q('SELECT count(*)::int AS n FROM users WHERE id<>$1', [NEXUSIA_ID]))[0].n, 0, 'This test needs an empty database'); // the NexusIA system account comes with the migrations
const boss = await signup({ email: `boss${run}@example.test`, password: PASSWORD, name: 'Olga Admin', handle: `olga${run}`, birthdate: '1980-01-01', country: 'SV', locale: 'es', interests: [] }, 'e2e', '');
await q(`UPDATE users SET role='admin' WHERE id=$1`, [(await userByToken(boss))!.id]);
// The scripted model is not one of the built-in routes, so it is chosen here as an administrator would.
const scripted = [{ provider: 'open', model: 'scripted' }];
await q(`INSERT INTO settings(key,value) VALUES ('ai.routes',$1)`, [JSON.stringify({ fast: scripted, deep: scripted })]);
await closeDb();
const server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start'], { cwd: path.join(root, 'apps/web'), env: { ...process.env, PORT: String(PORT), OPEN_MODELS_BASE_URL: `${ai.url}/v1`, OPEN_MODELS_MODEL: 'scripted' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', (d) => (log += d)); server.stderr.on('data', (d) => (log += d));
const browser = await chromium.launch();
const problems: string[] = [], expected = /status of (400|401|403|404|409|503)/;
let passed = 0;
const open = async (name: string, opts = {}) => {
  const c = await browser.newContext({ locale: 'es-ES', viewport: { width: 1380, height: 860 }, permissions: ['clipboard-write', 'clipboard-read'], ...opts });
  // The Christmas greeting covers the screen from 25 December to 7 January: these people have already closed it.
  await c.addInitScript(() => { try { localStorage.setItem('nx-xmas-2026', '1'); } catch { /* no storage on this page */ } });
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  p.on('console', (m: any) => { if (['error', 'warning'].includes(m.type()) && !expected.test(m.text())) problems.push(`${name}: ${m.text().slice(0, 300)}`); });
  p.on('pageerror', (e: any) => problems.push(`${name}: ${e.message}`));
  return p;
};
const step = async (name: string, f: () => Promise<unknown>) => { const t = Date.now(); await f(); passed++; console.log(`ok   ${name} (${Date.now() - t} ms)`); };
const see = (p: any, text: string | RegExp) => p.getByText(text).first().waitFor();
const btn = (p: any, name: string | RegExp, exact = true) => p.getByRole('button', { name, exact }).first();
const join = async (p: any, name: string, handle: string, birthdate: string) => {
  await p.goto(U);
  for (const [l, v] of [['Nombre', name], ['Usuario', handle], ['Correo electrónico', `${handle}@example.test`], ['Contraseña', PASSWORD], ['Fecha de nacimiento', birthdate]]) await p.getByLabel(l).fill(v);
  await p.getByLabel('País').selectOption('SV'); // required field: without it the browser blocks submit
  await p.getByRole('checkbox').check(); await btn(p, 'Crear cuenta').click();
};
const login = async (p: any, email: string, pw = PASSWORD) => { await p.goto(U); await btn(p, 'Entrar').click(); await p.getByLabel('Correo electrónico').fill(email); await p.getByLabel('Contraseña').fill(pw); await p.locator('form .btn.main').click(); };
const post = (p: any, text: string) => p.locator('article.post', { hasText: text }).first();
const H = { ada: `ada${run}`, sam: `sam${run}`, kid: `kid${run}` };

try {
  for (let i = 0; ; i++) { try { if ((await fetch(`${U}/healthz`)).ok) break; } catch { /* starting */ } if (i > 60) throw new Error(`Server did not start:\n${log}`); await new Promise((r) => setTimeout(r, 300)); }
  const [ada, sam, kid, olga] = await Promise.all(['ada', 'sam', 'kid', 'olga'].map((n) => open(n, n === 'sam' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {})));

  await step('under-13 sign-up is refused with an explanation', async () => { await join(kid, 'Peque', `peque${run}`, `${new Date().getUTCFullYear() - 9}-01-01`); await see(kid, /al menos 13 años/); });
  await step('three people create accounts', () => Promise.all([[ada, 'Ada Ríos', H.ada, '1990-05-05'], [sam, 'Sam Okoro', H.sam, '1992-02-02'], [kid, 'Kim Menor', H.kid, `${new Date().getUTCFullYear() - 15}-01-01`]].map(async ([p, n, h, b]: any) => { await join(p, n, h, b); await p.waitForURL('**/home'); })));
  await step('publish text, and the composer empties', async () => { const c = ada.getByLabel('¿Qué quieres compartir?'); await c.fill('Sunlight takes eight minutes to reach us and that is why we see the past #ciencia'); await btn(ada, 'Publicar').click(); await post(ada, 'Sunlight takes').waitFor(); assert.equal(await c.inputValue(), ''); });
  await step('AI improves a draft and it can be undone', async () => { const c = ada.getByLabel('¿Qué quieres compartir?'); await c.fill('borador'); await ada.getByLabel('Ayuda de Nexus').click(); await btn(ada, 'Mejorar redacción').click(); await ada.waitForFunction(() => (document.querySelector('.composer textarea') as any).value.startsWith('Respuesta')); await btn(ada, 'Deshacer').click(); assert.equal(await c.inputValue(), 'borador'); await c.fill(''); });
  await step('poll: publish and vote', async () => { await ada.getByLabel('¿Qué quieres compartir?').fill('¿Mañana o noche?'); await ada.getByLabel('Añadir encuesta').click(); await ada.getByLabel('Opción 1').fill('Mañana'); await ada.getByLabel('Opción 2').fill('Noche'); await btn(ada, 'Publicar').click(); const x = post(ada, '¿Mañana o noche?'); await x.getByRole('button', { name: 'Noche' }).click(); await x.getByText('100%').waitFor(); });
  await step('photo: upload, publish and display', async () => {
    const png = await ada.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d')!; const l = g.createLinearGradient(0, 0, 640, 360); l.addColorStop(0, '#00b8dc'); l.addColorStop(1, '#dd1f8c'); g.fillStyle = l; g.fillRect(0, 0, 640, 360); return c.toDataURL('image/png').split(',')[1]; });
    await ada.locator('.composer input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await ada.locator('.composer img[src*="/api/media/"]').waitFor();
    await ada.getByLabel('¿Qué quieres compartir?').fill('Una foto'); await btn(ada, 'Publicar').click(); const img = post(ada, 'Una foto').locator('.pics img'); await img.waitFor(); await ada.waitForFunction(() => [...document.querySelectorAll('.pics img')].some((i: any) => i.naturalWidth === 640)); });
  await step('video: upload, publish and play in Videos', async () => {
    const webm = await ada.evaluate(async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d')!; let n = 0; const i = setInterval(() => { g.fillStyle = `hsl(${n++ * 9} 80% 50%)`; g.fillRect(0, 0, 320, 240); }, 40); const r = new MediaRecorder(c.captureStream(25), { mimeType: 'video/webm' }); const parts: Blob[] = []; r.ondataavailable = (e) => parts.push(e.data); r.start(); await new Promise((x) => setTimeout(x, 900)); await new Promise((x) => { r.onstop = x; r.stop(); }); clearInterval(i); const b = new Uint8Array(await new Blob(parts).arrayBuffer()); return btoa(String.fromCharCode(...b)); });
    await ada.locator('.composer input[type=file]').setInputFiles({ name: 'a.webm', mimeType: 'video/webm', buffer: Buffer.from(webm, 'base64') }); await ada.locator('.composer video').waitFor(); await ada.getByLabel('¿Qué quieres compartir?').fill('Un vídeo corto'); await btn(ada, 'Publicar').click(); await post(ada, 'Un vídeo corto').locator('video').waitFor();
    await ada.goto(`${U}/videos`); await ada.waitForFunction(() => { const v = document.querySelector('.reel video') as any; return v && v.currentTime > 0.1; }); });
  await step('videos work like a short-video feed: like, save, comment and create', async () => {
    const reel = ada.locator('.reel > li').first();
    await reel.getByRole('button', { name: 'Me gusta' }).click(); await reel.locator('.vbtn.on').first().waitFor();
    await reel.getByRole('button', { name: 'Guardar' }).click(); await ada.waitForTimeout(200);
    await reel.getByRole('button', { name: 'Comentarios' }).click(); const sheet = ada.getByRole('dialog'); await sheet.getByPlaceholder('Comentar').fill('¡Gran vídeo!'); await sheet.getByRole('button', { name: 'Comentar' }).click(); await sheet.getByText('¡Gran vídeo!').waitFor(); await ada.keyboard.press('Escape');
    await ada.screenshot({ path: `${shots}/videos-reel.png` });
    await ada.getByRole('button', { name: 'Crear vídeo' }).click(); await ada.getByRole('dialog').getByText(/Solo se admiten vídeos/).waitFor(); await ada.keyboard.press('Escape');
  });
  await step('latest feed, react, save, quote and repost (phone)', async () => {
    await sam.goto(`${U}/home`); await sam.getByRole('tab', { name: 'General' }).click(); const x = post(sam, 'Sunlight takes'); await x.waitFor();
    await x.getByLabel(/^Reaccionar/).click(); await x.getByRole('button', { name: /Me enseña/ }).click(); await x.getByText('💡').first().waitFor();
    await x.getByLabel('Guardar').click(); await x.getByLabel('Quitar de guardado').waitFor(); await x.getByLabel(/^Compartir/).click(); await btn(x, 'Citar').click(); const d = sam.getByRole('dialog'); await d.getByLabel('¿Qué quieres compartir?').fill('Buen dato para clase'); await d.getByRole('button', { name: 'Publicar' }).click(); await d.waitFor({ state: 'detached' });
    await x.getByLabel(/^Compartir/).click(); await btn(x, 'Compartir').click(); await see(sam, 'Publicado').catch(() => {}); await sam.goto(`${U}/saved`); await post(sam, 'Sunlight takes').waitFor(); });
  await step('translate a post and return to the original', async () => { const x = post(sam, 'Sunlight takes'); await x.getByRole('button', { name: 'Traducir' }).click(); await see(sam, 'La luz del Sol tarda ocho minutos.'); await btn(sam, /Ver original/).click(); await x.getByText(/Sunlight takes/).waitFor(); });
  await step('General gathers every topic, and each topic can be opened alone', async () => { await sam.goto(`${U}/home`); await sam.getByRole('tab', { name: 'General' }).click(); const g = sam.getByRole('group', { name: 'Tema' }); await post(sam, '¿Mañana o noche?').waitFor(); await post(sam, 'Sunlight takes').waitFor(); await g.getByRole('button', { name: 'Ciencia' }).click(); await post(sam, '¿Mañana o noche?').waitFor({ state: 'detached' }); await post(sam, 'Sunlight takes').waitFor(); assert.equal(await sam.locator('.composer').getByLabel('Tema').inputValue(), 'science'); await sam.screenshot({ path: `${shots}/topics-phone.png` }); await g.getByRole('button', { name: 'Deportes' }).click(); await see(sam, /Aún no hay publicaciones de este tema/); await g.getByRole('button', { name: 'General' }).click(); await post(sam, '¿Mañana o noche?').waitFor(); });
  await step('comment and threaded reply', async () => { const href = await post(sam, 'Sunlight takes').locator('a[href^="/p/"]').first().getAttribute('href'); await sam.goto(U + href); await sam.locator('#comment').fill(`¿Y la Luna, @${H.ada}?`); await btn(sam, 'Comentar').click(); await sam.locator('.thread').getByText('¿Y la Luna').waitFor(); await ada.goto(U + href); await ada.locator('.thread').getByRole('button', { name: 'Responder' }).click(); await ada.locator('#comment').fill('Poco más de un segundo.'); await btn(ada, 'Comentar').click(); await ada.locator('.thread li li').getByText('Poco más de un segundo.').waitFor(); await ada.screenshot({ path: `${shots}/post.png` }); });
  await step('follow, profile and notifications', async () => { await sam.goto(`${U}/u/${H.ada}`); await btn(sam, 'Seguir').click(); await btn(sam, 'Dejar de seguir').waitFor(); await ada.goto(`${U}/notifications`); await see(ada, /empezó a seguirte/); await see(ada, /reaccionó a tu publicación/); await ada.reload(); });
  await step('ask Nexus about a post, with rendered maths', async () => { await ada.goto(`${U}/home`); await ada.getByRole('tab', { name: 'General' }).click(); await post(ada, 'Sunlight takes').getByLabel('Preguntar a Nexus').click(); const d = ada.getByRole('dialog'); await d.getByRole('button', { name: 'Explícame esto con claridad' }).click(); await d.locator('.md strong', { hasText: 'negrita' }).waitFor(); await d.locator('.katex').first().waitFor(); assert(ai.calls.some((c) => JSON.stringify(c.messages).includes('Sunlight takes'))); await d.getByLabel('Cerrar').click(); });
  await step('Nexus page: ask, history, failure message, delete', async () => { await ada.goto(`${U}/nexus`); const box = ada.getByLabel('Escribe tu pregunta'); await box.fill('Calcula la derivada de x^2'); await box.press('Enter'); await ada.locator('article .md strong').waitFor(); await ada.locator('.items li').nth(1).waitFor(); await ada.screenshot({ path: `${shots}/nexus.png` }); await box.fill('Provoca un fallo'); await box.press('Enter'); await see(ada, /Ningún modelo ha podido responder/); const n = await ada.locator('.items li').count(); await ada.locator('.items li').first().getByLabel(/^Eliminar conversación/).click(); await ada.waitForFunction((k: number) => document.querySelectorAll('.items li').length === k - 1, n); });
  await step('exercises: generate, correct, progress', async () => { await new Promise((r) => setTimeout(r, 100)); await ada.goto(`${U}/learn`); await ada.getByLabel('Tema concreto').fill('Sumas'); await btn(ada, 'Crear ejercicios').click(); await ada.waitForURL('**/learn?quiz=*'); for (let i = 0; i < 5; i++) await ada.locator('fieldset').nth(i).locator('label').nth(i === 4 ? 1 : 0).click(); await btn(ada, 'Corregir').click(); await see(ada, '80%'); await ada.screenshot({ path: `${shots}/quiz.png` }); await btn(ada, 'Volver').click(); await see(ada, 'Media 80%'); });
  await step('direct chat both ways, with read receipt', async () => { await ada.goto(`${U}/messages`); await btn(ada, 'Nuevo').click(); await ada.getByLabel('Personas').fill(H.sam); await ada.getByRole('dialog').getByRole('button', { name: /Sam Okoro/ }).click(); await ada.waitForURL('**/messages?c=*'); await ada.getByLabel('Escribe un mensaje').fill('Hola Sam'); await ada.getByLabel('Enviar').click(); await sam.goto(`${U}/messages`); await sam.getByRole('button', { name: /Ada Ríos/ }).click(); await sam.locator('.msg').getByText('Hola Sam').waitFor(); await sam.getByLabel('Escribe un mensaje').fill('¡Hola Ada!'); await sam.getByLabel('Enviar').click(); await ada.locator('.msg').getByText('¡Hola Ada!').waitFor(); await ada.getByText('Leído', { exact: true }).waitFor(); await sam.screenshot({ path: `${shots}/chat-phone.png` }); });
  await step('pin a message: the other person sees it and can unpin it', async () => { await ada.locator('.msg', { hasText: '¡Hola Ada!' }).getByRole('button', { name: 'Fijar' }).click(); await ada.locator('.pins').getByText('¡Hola Ada!').waitFor(); await sam.locator('.pins').getByText('¡Hola Ada!').waitFor(); await ada.screenshot({ path: `${shots}/pins.png` }); await sam.locator('.pins').getByRole('button', { name: /^Quitar fijado/ }).click(); await ada.locator('.pins').waitFor({ state: 'detached' }); });
  await step('pin a post to the profile', async () => { await ada.goto(`${U}/u/${H.ada}`); const x = post(ada, 'Sunlight takes'); await x.locator('.menu > summary[aria-label="Más"]').click(); await btn(x, 'Fijar en mi perfil').click(); await ada.locator('.toast').getByText('Fijado').waitFor(); await ada.reload(); await see(ada, 'Fijado en su perfil'); assert.match(await ada.locator('article.post').first().innerText(), /Sunlight takes/); });
  await step('end-to-end encryption between two adults: server stores only ciphertext', async () => {
    await ada.goto(`${U}/messages?c=${await ada.evaluate(async () => (await (await fetch('/api/conversations')).json())[0].id)}`).catch(() => {});
    // open the existing Ada-Sam direct chat on both sides so each publishes a key, then wait for E2E to switch on
    const openDm = async (p: any, who: string) => { await p.goto(`${U}/messages`); await p.getByRole('button', { name: new RegExp(who) }).click(); await p.waitForURL('**/messages?c=*'); };
    await openDm(ada, 'Sam Okoro'); await openDm(sam, 'Ada R');
    await ada.getByText(/Cifrado de extremo a extremo/).waitFor({ timeout: 20000 });
    await ada.getByLabel('Escribe un mensaje').fill('secreto cifrado 4242'); await ada.getByLabel('Enviar').click();
    await sam.locator('.msg').getByText('secreto cifrado 4242').waitFor({ timeout: 15000 });
    const cid = new URL(ada.url()).searchParams.get('c');
    const stored = await ada.evaluate(async (id: string) => (await (await fetch(`/api/conversations/${id}`)).json()).messages.at(-1), cid);
    assert.equal(stored.encrypted, true, 'message not marked encrypted');
    assert.ok(stored.body.startsWith('e1:'), 'server body is not ciphertext: ' + stored.body.slice(0, 20));
    assert.doesNotMatch(stored.body, /secreto cifrado 4242/, 'plaintext reached the server');
    await ada.screenshot({ path: `${shots}/e2e.png` });
  });
  await step('key verification shows the same security code to both people', async () => {
    const codeOf = async (p: any) => { await p.getByRole('button', { name: 'Verificar cifrado' }).click(); const d = p.getByRole('dialog'); const code = await d.locator('p').nth(1).innerText(); await d.getByRole('button', { name: 'Cerrar' }).click(); return code; };
    const ca = await codeOf(ada), cs = await codeOf(sam);
    assert.equal(ca, cs, 'security codes differ between the two sides');
    assert.match(ca, /^(\d{5} ){11}\d{5}$/, 'unexpected code format: ' + ca);
    await ada.getByRole('button', { name: 'Verificar cifrado' }).click(); await ada.screenshot({ path: `${shots}/verify.png` }); await ada.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  });
  await step('an adult cannot open a private chat with a minor', async () => { await ada.goto(`${U}/u/${H.kid}`); await btn(ada, 'Mensaje').click(); await see(ada, /Para proteger a los menores/); });
  await step('group and public channel', async () => { await ada.goto(`${U}/messages`); await btn(ada, 'Nuevo').click(); const d = ada.getByRole('dialog'); await d.getByRole('button', { name: 'Grupo' }).click(); await d.getByLabel('Título').fill('Club'); await d.getByLabel('Personas').fill(H.sam); await d.getByRole('button', { name: /Sam Okoro/ }).click(); await d.getByRole('button', { name: 'Empezar' }).click(); await ada.locator('.talk header').getByText('Club').waitFor(); await btn(ada, 'Nuevo').click(); await d.getByRole('button', { name: 'Canal público' }).click(); await d.getByLabel('Título').fill(`Avisos ${run}`); await d.getByRole('button', { name: 'Empezar' }).click(); await ada.locator('.talk header').getByText(`Avisos ${run}`).waitFor(); await sam.goto(`${U}/messages`); await btn(sam, 'Nuevo').click(); await sam.getByRole('dialog').getByRole('button', { name: 'Canales públicos' }).click(); await sam.getByRole('dialog').getByText(`Avisos ${run}`).click(); await see(sam, /Solo escribe quien creó el canal/); });
  await step('private community: request, accept, publish inside', async () => { await ada.goto(`${U}/communities`); await btn(ada, 'Crear comunidad').click(); const d = ada.getByRole('dialog'); await d.getByLabel('Nombre').fill(`Astro ${run}`); await d.getByRole('checkbox').check(); await d.getByRole('button', { name: 'Crear comunidad' }).click(); await ada.waitForURL('**/c/*'); const url = ada.url(); await ada.getByLabel('¿Qué quieres compartir?').fill('Solo para miembros'); await btn(ada, 'Publicar').click(); await post(ada, 'Solo para miembros').waitFor(); await sam.goto(url); await see(sam, /Es una comunidad privada/); await btn(sam, 'Pedir acceso').click(); await see(sam, 'Solicitud enviada'); await ada.reload(); await ada.getByRole('tab', { name: 'Miembros' }).click(); await btn(ada, 'Aceptar').click(); await btn(ada, 'Hacer moderador').waitFor(); await sam.reload(); await post(sam, 'Solo para miembros').waitFor(); });
  await step('questions: ask on a phone, answer, vote, verify, and the contribution grows', async () => {
    const slug = await ada.evaluate(async (n: string) => (await (await fetch('/api/communities')).json()).find((c: any) => c.name === n).slug, `Astro ${run}`);
    await sam.goto(`${U}/c/${slug}`); await sam.getByRole('tab', { name: 'Preguntas' }).click(); await see(sam, /Haz la primera pregunta/);
    await sam.getByLabel('¿Qué quieres preguntar a la comunidad?').fill('¿Por qué titilan las estrellas?'); await btn(sam, 'Publicar pregunta').click();
    const x = post(sam, '¿Por qué titilan'); await x.getByText('Sin resolver').waitFor(); await sam.screenshot({ path: `${shots}/questions.png` });
    const href = await x.locator('a[href^="/p/"]').first().getAttribute('href');
    await ada.goto(`${U}/notifications`); await ada.goto(U + href); await see(ada, /Aún no hay respuestas/); await ada.locator('#comment').fill('Por la turbulencia del aire'); await btn(ada, 'Responder').click(); await ada.locator('.thread').getByText('Por la turbulencia').waitFor();
    assert.equal(await ada.getByRole('button', { name: /^Votar como útil/ }).isDisabled(), true, 'nobody votes for their own answer');
    await sam.goto(U + href); await sam.getByRole('button', { name: /^Votar como útil/ }).click(); await sam.getByRole('button', { name: 'Votar como útil: 1' }).waitFor();
    await btn(sam, 'Marcar como solución').click(); await sam.locator('.thread .solved').getByText('Solución verificada').waitFor(); await sam.locator('article.post').getByText('Resuelta').waitFor(); await sam.screenshot({ path: `${shots}/solution.png` });
    await sam.goto(`${U}/c/${slug}`); await sam.getByRole('tab', { name: 'Preguntas' }).click(); await btn(sam, 'Sin resolver').click(); await see(sam, 'No hay preguntas con este filtro.'); await btn(sam, 'Resuelta').click(); await post(sam, '¿Por qué titilan').waitFor();
    await ada.goto(`${U}/notifications`); await see(ada, /marcó tu respuesta como solución verificada/); await ada.goto(`${U}/u/${H.ada}`); await ada.getByRole('tab', { name: 'Académico' }).click(); await ada.locator('.aporte-break li', { hasText: 'verificadas como solución' }).getByText('1', { exact: true }).waitFor(); await ada.screenshot({ path: `${shots}/academic.png` });
  });
  await step('a pasted text becomes a citation, and pastes with its format', async () => {
    await ada.goto(`${U}/tools`); await ada.getByRole('tab', { name: 'Citas' }).click();
    await ada.getByLabel('Convertir un texto en cita').fill('“La memoria se construye cada día”, escribe María José García en El tiempo interior (Planeta, 2019), página 42.'); await btn(ada, 'Convertir en cita').click();
    await see(ada, '“La memoria se construye cada día” (García, 2019, p. 42).'); await see(ada, 'Según García (2019), “La memoria se construye cada día” (p. 42).');
    const ref = ada.locator('.cite-hanging').first(); assert.equal(await ref.innerText(), 'García, M. J. (2019). El tiempo interior. Planeta.'); assert.equal(await ref.locator('em').innerText(), 'El tiempo interior');
    await ref.locator('xpath=..').getByRole('button', { name: 'Copiar' }).click(); await see(ada, 'Copiado');
    const html = await ada.evaluate(async () => (await (await navigator.clipboard.read())[0].getType('text/html')).text()); assert.match(html, /<(i|em)[^>]*>El tiempo interior/); assert.match(html, /text-indent: ?-36pt/);
    await btn(ada, 'MLA 9').click(); await see(ada, '“La memoria se construye cada día” (García 42).'); await btn(ada, 'APA 7').click();
    await ada.getByLabel('Formato de la cita textual').selectOption('block'); await ada.locator('.cite-block').first().getByText('La memoria se construye cada día. (García, 2019, p. 42)').waitFor();
    await ada.screenshot({ path: `${shots}/citation.png`, fullPage: true });
  });
  await step('a paused Pomodoro keeps its time', async () => { await sam.goto(`${U}/study`); await sam.getByRole('tab', { name: 'Enfoque' }).click(); await btn(sam, 'Empezar').click(); await see(sam, '24:58'); await btn(sam, 'Pausar').click(); await sam.waitForTimeout(300); assert.equal(await sam.getByText('25:00').count(), 0); await sam.getByText(/^24:5\d$/).waitFor(); });
  await step('offline copies belong to one account, and a change made offline survives', async () => {
    const p = await open('shared'), users = [`uno${run}`, `dos${run}`], texts = (q: any) => q.locator('#content').innerText();
    const call = (m: string, path: string, body?: unknown) => p.evaluate(async ([m, path, body]: any) => (await fetch(`/api${path}`, { method: m, body: body && JSON.stringify(body) })).json(), [m, path, body]);
    const pending = () => p.getByText('Cambios por sincronizar').count();
    const show = async (path: string) => { await p.goto(`${U}/${path}`); await p.waitForTimeout(600); };
    await join(p, 'Uno', users[0], '1990-05-05'); await p.waitForURL('**/home');
    const note = await call('POST', '/study/notes', { title: 'Nota de Uno', body: 'privado' });
    // What the first version left behind: one database for everybody, with a note of each.
    await p.evaluate((id: string) => new Promise<void>((ok) => { localStorage.removeItem('nx-offline-split'); const r = indexedDB.open('nexusfera-offline', 1); r.onupgradeneeded = () => { r.result.createObjectStore('saved', { keyPath: 'key' }); r.result.createObjectStore('queue', { keyPath: 'id', autoIncrement: true }); }; r.onsuccess = () => { const t = r.result.transaction('saved', 'readwrite'); for (const [i, title] of [[id, 'Nota de Uno'], ['ajena', 'Nota ajena']]) t.objectStore('saved').put({ key: `note:${i}`, kind: 'note', id: i, title, data: { title, body: 'x' }, at: 1 }); t.oncomplete = () => { r.result.close(); ok(); }; }; }), note.id);
    await show('offline'); await see(p, 'Nota de Uno'); assert.doesNotMatch(await texts(p), /Nota ajena/);
    // Edit without a connection: the change waits on the device.
    await show('study'); await p.context().setOffline(true); await p.getByRole('button', { name: 'Editar', exact: true }).first().click(); await p.getByRole('dialog').locator('textarea').fill('editado sin conexión'); await p.getByRole('dialog').locator('.btn.main').click(); await p.getByRole('dialog').waitFor({ state: 'detached' });
    // Someone else signs in on the same browser: they see nothing of it and send nothing of it.
    await p.route('**/api/study/notes/*', (r: any) => r.abort()); await p.context().setOffline(false); await p.waitForTimeout(400); await p.unroute('**/api/study/notes/*');
    await call('POST', '/auth/logout'); await join(p, 'Dos', users[1], '1990-05-05'); await p.waitForURL('**/home'); await show('offline');
    assert.doesNotMatch(await texts(p), /Nota (de Uno|ajena)/); await see(p, 'Aún no guardaste nada para usar sin conexión.');
    // The owner comes back, and only then the edit reaches the server.
    await call('POST', '/auth/logout'); await login(p, `${users[0]}@example.test`); await p.waitForURL('**/home'); await show('offline'); await see(p, 'Nota de Uno');
    assert.equal((await call('GET', '/study/notes'))[0].body, 'editado sin conexión'); assert.equal(await pending(), 0);
    problems.splice(0, problems.length, ...problems.filter((x) => !/^shared: .*(ERR_INTERNET_DISCONNECTED|ERR_FAILED)/.test(x))); await p.context().close();
  });
  await step('search, hashtag and recommendation settings', async () => { await sam.goto(`${U}/search`); await sam.getByLabel('Buscar').last().fill('ada rios'); await sam.waitForFunction(() => document.querySelectorAll('.items li').length === 1); const hit = sam.locator('.items li', { hasText: H.ada }); await hit.waitFor(); assert((await hit.locator('strong').boundingBox())!.width > 60, 'the name must be visible'); assert((await hit.getByRole('button').boundingBox())!.width < 170, 'the button must not cover it'); await hit.getByRole('button', { name: 'Dejar de seguir' }).waitFor(); await sam.getByLabel('Insignia').selectOption('media'); await see(sam, 'Sin resultados. Prueba con otras palabras.'); await sam.getByLabel('Insignia').selectOption(''); await hit.waitFor(); assert.equal(await sam.locator('.items li').count(), 1); await sam.screenshot({ path: `${shots}/people-phone.png` }); await sam.getByRole('tab', { name: 'Publicaciones' }).click(); await sam.getByLabel('Buscar').last().fill('Sunlight'); await post(sam, 'Sunlight takes').waitFor(); await sam.goto(`${U}/tag/ciencia`); await post(sam, 'Sunlight takes').waitFor(); await sam.goto(`${U}/home`); await sam.getByRole('tab', { name: 'Para ti' }).click(); await sam.locator('.why').first().waitFor(); await sam.getByLabel('Ajustar recomendaciones').click(); const d = sam.getByRole('dialog'); await d.getByRole('button', { name: 'Deportes' }).click(); await d.getByRole('button', { name: 'Guardar cambios' }).click(); await see(sam, 'Cambios guardados'); });
  await step('news: headlines or an honest empty state, and comparison', async () => { await ada.goto(`${U}/news`); await ada.locator('.story, .empty').first().waitFor({ timeout: 20000 }); if (await ada.locator('.story').count()) { await see(ada, /Se actualiza sola/); await ada.getByRole('tab', { name: 'Ciencia' }).click(); await ada.locator('.story').first().waitFor(); await ada.getByRole('tab', { name: 'Deportes' }).click(); await ada.locator('.story').first().waitFor(); await btn(ada, 'Comparar fuentes').click(); await ada.getByRole('dialog').locator('li').first().waitFor(); await ada.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click(); } else console.log('     (feeds not reachable from here)'); });
  await step('settings: profile, language and theme persist', async () => { await kid.goto(`${U}/settings`); await kid.getByLabel('Sobre ti').fill('Me gusta la astronomía'); await kid.getByLabel('Idioma').selectOption('en'); await btn(kid, 'Guardar cambios').click(); await kid.getByRole('heading', { name: 'Settings' }).waitFor(); await kid.getByText('Dark', { exact: true }).click(); await kid.reload(); assert.equal(await kid.evaluate(() => document.documentElement.dataset.theme), 'dark'); await kid.getByText('Me gusta la astronomía').waitFor(); await kid.screenshot({ path: `${shots}/settings-dark-en.png` }); });
  await step('report, moderator decision, suspension screen and appeal', async () => {
    await sam.goto(`${U}/home`); await sam.getByRole('tab', { name: 'General' }).click(); const x = post(sam, 'Una foto'); await x.locator('.menu > summary[aria-label="Más"]').click(); await btn(x, 'Denunciar').click(); const d = sam.getByRole('dialog'); await d.getByLabel('Spam o engaño').check(); await d.getByRole('button', { name: 'Denunciar' }).click(); await see(sam, /La revisará una persona/);
    await login(olga, `boss${run}@example.test`); await olga.waitForURL('**/home'); await olga.goto(`${U}/moderation`); const c = olga.locator('.case', { hasText: H.ada }); await c.getByRole('button', { name: 'Suspender' }).click(); await olga.getByLabel(/^Motivo/).fill('Prueba de suspensión'); await olga.getByRole('dialog').getByRole('button', { name: 'Suspender' }).click(); await see(olga, 'No hay casos pendientes.');
    await ada.goto(`${U}/home`); await see(ada, 'Tu cuenta está suspendida'); await see(ada, 'Prueba de suspensión'); await ada.getByLabel('Apelar').fill('Era una foto mía, no era spam.'); await btn(ada, 'Apelar').click(); await see(ada, 'Apelación enviada');
    await olga.getByRole('tab', { name: 'Apelaciones' }).click(); await btn(olga, 'Aceptar y restablecer').click(); await see(olga, 'No hay casos pendientes.'); await ada.goto(`${U}/home`); await see(ada, 'Para ti'); });
  await step('admin: totals, people, AI configuration', async () => { await olga.goto(`${U}/admin`); await see(olga, 'Cuentas nuevas, últimos 14 días'); await olga.screenshot({ path: `${shots}/admin.png` }); await olga.getByRole('tab', { name: 'Personas' }).click(); await olga.getByRole('searchbox').fill(H.kid); await olga.getByText(`@${H.kid}`).waitFor(); await olga.getByRole('tab', { name: 'IA y costes' }).click(); await see(olga, 'scripted'); await olga.getByLabel(/^Consultas de NexusIA por persona/).fill('70'); await btn(olga, 'Guardar cambios').click(); await see(olga, 'Cambios guardados'); await olga.screenshot({ path: `${shots}/admin-ai.png`, fullPage: true }); });
  await step('badges: founder, a request, its review and a candidate that is not an office', async () => {
    await olga.getByRole('tab', { name: 'Personas' }).click(); await olga.getByRole('searchbox').fill(`olga${run}`); await olga.locator('tr', { hasText: `@olga${run}` }).getByRole('button', { name: 'Insignia' }).click(); const d = olga.getByRole('dialog'); await d.getByLabel('Tipo de insignia').selectOption('founder'); await d.getByLabel(/^Organización/).fill('NEXUSFERA'); await d.getByRole('button', { name: 'Conceder insignia' }).click(); await d.waitFor({ state: 'detached' }); await olga.goto(`${U}/u/olga${run}`); await olga.locator('.note', { hasText: 'CEO o fundador/a' }).waitFor(); await olga.screenshot({ path: `${shots}/founder.png` });
    await sam.goto(`${U}/settings`); await btn(sam, 'Pedir verificación').click(); await sam.getByLabel('Tipo de insignia').selectOption('candidate'); await sam.getByLabel(/^Organización/).fill('Presidencia 2030'); await sam.getByLabel(/^Cómo podemos/).fill('https://example.org/candidatura con mi nombre'); await btn(sam, 'Pedir verificación').click(); await see(sam, 'Tu solicitud está en revisión.');
    await olga.goto(`${U}/admin`); await olga.getByRole('tab', { name: 'Verificación' }).click(); await olga.locator('.case', { hasText: H.sam }).screenshot({ path: `${shots}/verification.png` }); await btn(olga, 'Conceder insignia').click(); await see(olga, 'No hay casos pendientes.');
    await ada.goto(`${U}/u/${H.sam}`); await ada.locator('.note', { hasText: 'Candidatura a un cargo público' }).waitFor(); await ada.getByRole('img', { name: /^Cuenta verificada: Candidatura/ }).first().waitFor(); });
  await step('the full changelog is only downloaded on its own page', async () => { const heavy = async (path: string) => { const found: string[] = []; const on = async (r: any) => { if (r.url().endsWith('.js') && (await r.text().catch(() => '')).includes('Vídeos, verificación y feed')) found.push(r.url()); }; sam.on('response', on); await sam.goto(`${U}/${path}`, { waitUntil: 'networkidle' }); sam.off('response', on); return found.length; }; assert.equal(await heavy('communities'), 0); });
  await step('staff screens do not exist for others', async () => { assert.equal((await ada.goto(`${U}/admin`)).status(), 404); assert.equal((await ada.goto(`${U}/moderation`)).status(), 404); });
  await step('no horizontal scroll on a phone, on any screen', async () => { for (const s of ['home', 'nexus', 'learn', 'study', 'tools', 'offline', 'novedades', 'cards', 'videos', 'messages', 'communities', 'news', 'search', 'notifications', 'saved', 'settings', `u/${H.ada}`]) { await sam.goto(`${U}/${s}`); await sam.waitForTimeout(250); const o = await sam.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(o <= 0, `${s} overflows by ${o}px`); } });
  await step('injected scripts are inert', async () => { const c = ada.getByLabel('¿Qué quieres compartir?'); await ada.goto(`${U}/home`); await c.fill('<img src=x onerror="window.pwned=1"><script>window.pwned=1</script> javascript:alert(1)'); await btn(ada, 'Publicar').click(); await post(ada, 'onerror').waitFor(); assert.equal(await ada.evaluate(() => (window as any).pwned), undefined); const csp = (await ada.reload()).headers()['content-security-policy']; assert.match(csp, /script-src 'self' 'nonce-/); assert.doesNotMatch(csp, /script-src[^;]*unsafe/); });
  await step('download data, delete the account, and it is gone', async () => { await kid.goto(`${U}/settings`); const [dl] = await Promise.all([kid.waitForEvent('download'), kid.getByRole('link', { name: 'Download my data' }).click()]); assert.equal(dl.suggestedFilename(), 'nexusfera-data.json'); await btn(kid, 'Delete my account').click(); const d = kid.getByRole('dialog'); await d.getByLabel('Password').fill(PASSWORD); await d.getByRole('button', { name: 'Delete my account' }).click(); await kid.waitForURL(`${U}/`); await login(kid, `${H.kid}@example.test`); await see(kid, 'Correo o contraseña incorrectos.'); });
  await step('sign out closes the session', async () => { await ada.goto(`${U}/home`); await btn(ada, 'Cerrar sesión').click(); await ada.waitForURL(`${U}/`); await ada.goto(`${U}/home`); await ada.waitForURL(`${U}/`); });
  assert.deepEqual(problems, [], 'browser console must stay clean');
  assert.doesNotMatch(log, /\[api\]|\[chat\]|Unhandled/, `server errors:\n${log}`);
  console.log(`\n${passed} steps passed, browser console and server log clean.`);
} catch (e: any) {
  for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {});
  console.error(`\nFAILED after ${passed} steps\n${e.stack}\n${problems.join('\n')}\n${log.slice(-1500)}`); process.exitCode = 1;
} finally { await browser.close(); server.kill(); ai.close(); }
