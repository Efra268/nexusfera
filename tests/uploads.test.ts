import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { closeDb, q } from '@nexusfera/database/client';
import { handleWebhook } from '@nexusfera/modules/plus/billing';
import { person } from './helpers';

const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(64, 1)]);
let url = '', verdict = true;
const seen: string[] = [];
const server = createServer((req, res) => {
  req.resume().on('end', () => {
    seen.push(req.url!);
    res.writeHead(200, { 'content-type': 'application/json' });
    if (req.url!.includes(':generateContent')) res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Rúbrica: el informe debe incluir objetivos y conclusiones.' }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 9 } }));
    else res.end(JSON.stringify({ ok: verdict }));
  });
});
beforeAll(async () => { await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterEach(() => { for (const k of ['GEMINI_API_KEY', 'GOOGLE_GEMINI_BASE_URL', 'UPLOAD_SCAN_URL', 'UPLOAD_SCAN_REQUIRED', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_WEBHOOK_SECRET_PREVIOUS', 'STRIPE_SECRET_KEY']) delete process.env[k]; verdict = true; });
afterAll(async () => { server.close(); await closeDb(); });

const upload = async (u: Awaited<ReturnType<typeof person>>, bytes: Uint8Array) => {
  const r = await u.raw('POST', '/learn/materials?subject=Bio&title=guia', bytes);
  return { status: r.status, data: await r.json() as any };
};

describe('photos of handouts', () => {
  it('says so cleanly when there is no provider key', async () => {
    const u = await person();
    expect((await upload(u, PNG)).data.error).toBe('ocr_off');
    expect((await upload(u, Buffer.from('Apuntes de texto normales, suficientes para guardar.'))).status).toBe(200);
  });
  it('transcribes an image and counts it against the study quota', async () => {
    process.env.GEMINI_API_KEY = randomUUID(); process.env.GOOGLE_GEMINI_BASE_URL = url;
    const u = await person();
    const r = await upload(u, PNG);
    expect(r.status).toBe(200);
    expect((await u.ok('GET', '/learn/materials'))[0].chars).toBeGreaterThan(20);
    expect(await q(`SELECT ok FROM ai_usage WHERE user_id=$1 AND purpose='ocr'`, [u.id])).toEqual([{ ok: true }]);
  });
  it('rejects video, GIF and oversized images', async () => {
    const u = await person();
    expect((await upload(u, Buffer.from('GIF89a' + 'x'.repeat(40)))).data.error).toBe('bad_file_type');
    process.env.GEMINI_API_KEY = randomUUID();
    expect((await upload(u, Buffer.concat([PNG, Buffer.alloc(15 * 1024 * 1024)]))).data.error).toBe('file_too_big');
  });
});

describe('upload safety', () => {
  it('refuses an office file with too many parts', async () => {
    const entries: Record<string, Uint8Array> = { 'word/document.xml': strToU8('<w:p>texto largo de un documento normal</w:p>') };
    for (let i = 0; i < 5001; i++) entries[`x/${i}`] = new Uint8Array();
    expect((await upload(await person(), zipSync(entries))).data.error).toBe('file_too_big');
  });
  it('asks the scanner, and refuses what it flags', async () => {
    process.env.UPLOAD_SCAN_URL = `${url}/scan`; verdict = false;
    const u = await person();
    expect((await (await u.raw('POST', '/media', PNG)).json() as any).error).toBe('file_rejected');
    expect((await upload(u, Buffer.from('Apuntes de texto normales, suficientes.'))).data.error).toBe('file_rejected');
    verdict = true;
    expect((await u.raw('POST', '/media', PNG)).status).toBe(200);
  });
  it('fails closed only when told to', async () => {
    process.env.UPLOAD_SCAN_URL = 'http://127.0.0.1:1/down';
    const u = await person();
    expect((await u.raw('POST', '/media', PNG)).status).toBe(200);
    process.env.UPLOAD_SCAN_REQUIRED = '1';
    expect((await (await u.raw('POST', '/media', PNG)).json() as any).error).toBe('scan_unavailable');
  });
});

describe('rotating the Stripe webhook secret', () => {
  it('accepts the new and the previous signature, and nothing else', async () => {
    const Stripe = (await import('stripe')).default;
    const [now, old, other] = [randomUUID(), randomUUID(), randomUUID()];
    process.env.STRIPE_SECRET_KEY = randomUUID(); process.env.STRIPE_WEBHOOK_SECRET = now; process.env.STRIPE_WEBHOOK_SECRET_PREVIOUS = old;
    const body = JSON.stringify({ id: 'evt_1', object: 'event', type: 'ping', data: { object: {} } });
    const sign = (secret: string) => new Stripe(randomUUID()).webhooks.generateTestHeaderString({ payload: body, secret });
    await expect(handleWebhook(body, sign(now))).resolves.toEqual({ ok: true });
    await expect(handleWebhook(body, sign(old))).resolves.toEqual({ ok: true });
    await expect(handleWebhook(body, sign(other))).rejects.toMatchObject({ code: 'bad_signature' });
  });
});
