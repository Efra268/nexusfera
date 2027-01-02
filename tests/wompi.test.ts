import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDb, one, q } from '@nexusfera/database/client';
import { POST as webhook } from '../apps/web/app/api/billing/wompi/route';
import { minorBirthdate, person } from './helpers';

const SECRET = 'secreto-de-prueba';
let links: any[] = [], remote: any = {}, linkStatus = 200;
beforeEach(() => {
  links = []; remote = {}; linkStatus = 200;
  process.env.WOMPI_APP_ID = 'app'; process.env.WOMPI_API_SECRET = SECRET;
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    if (url === 'https://id.wompi.sv/connect/token') return Response.json({ access_token: 'tok', expires_in: 3600 });
    expect(init.headers.authorization).toBe('Bearer tok');
    if (url === 'https://api.wompi.sv/EnlacePago') { links.push(JSON.parse(init.body)); return Response.json({ idEnlace: 1, urlEnlace: 'https://lk.wompi.sv/abc' }, { status: linkStatus }); }
    if (url.startsWith('https://api.wompi.sv/TransaccionCompra/')) return Response.json(remote, { status: remote.idTransaccion ? 200 : 404 });
    throw new Error(`unexpected ${url}`);
  });
});
afterEach(() => { vi.unstubAllGlobals(); for (const k of ['WOMPI_APP_ID', 'WOMPI_API_SECRET', 'WOMPI_TEST']) delete process.env[k]; });
afterAll(closeDb);

const notice = (order: string, o: object = {}) => ({ IdTransaccion: randomUUID(), Monto: 3.99, ResultadoTransaccion: 'ExitosaAprobada', EsProductiva: true, EnlacePago: { Id: 1, IdentificadorEnlaceComercio: order }, ...o });
const send = (body: object, hash?: string | null) => {
  const raw = JSON.stringify(body);
  const h = hash === undefined ? createHmac('sha256', SECRET).update(raw).digest('hex') : hash;
  return webhook(new Request('http://nx.test/api/billing/wompi', { method: 'POST', body: raw, headers: h ? { wompi_hash: h } : {} })).then((r) => r.status);
};
const buy = async () => {
  const u = await person();
  expect(await u.ok('POST', '/billing/checkout')).toEqual({ url: 'https://lk.wompi.sv/abc' });
  return { u, order: links.at(-1).identificadorEnlaceComercio as string };
};
const days = async (id: string) => Math.round(Number((await one('SELECT EXTRACT(EPOCH FROM plus_until - now())/86400 AS d FROM users WHERE id=$1', [id]))!.d ?? 0));

describe('Plus with Wompi', () => {
  it('creates a fixed-price link and adds 30 days once per payment', async () => {
    const { u, order } = await buy();
    expect(links[0]).toMatchObject({ monto: 3.99, limitesDeUso: { cantidadMaximaPagosExitosos: 1 }, configuracion: { esMontoEditable: false, esCantidadEditable: false } });
    expect(await u.ok('GET', '/billing/status')).toMatchObject({ plus: false, canBuy: true, manual: true, priceText: 'US$3.99' });
    const n = notice(order);
    expect(await send(n)).toBe(200);
    expect(await days(u.id)).toBe(30);
    expect(await send(n)).toBe(200); // Wompi retries deliveries
    expect(await days(u.id)).toBe(30);
    await u.ok('POST', '/billing/checkout');
    const second = links.at(-1).identificadorEnlaceComercio;
    expect(await send({ ...n, EnlacePago: { IdentificadorEnlaceComercio: second } })).toBe(200); // same transaction, other order
    expect(await days(u.id)).toBe(30);
    expect(await send(notice(second))).toBe(200);
    expect(await days(u.id)).toBe(60);
    expect((await u.ok('GET', '/me/export')).payments).toHaveLength(2);
  });
  it('rejects forged, declined, short and simulated payments', async () => {
    const { u, order } = await buy();
    expect(await send(notice(order), 'ab'.repeat(32))).toBe(400);
    expect(await send(notice(order), 'x')).toBe(400);
    await send(notice(order, { ResultadoTransaccion: 'ExitosaDeclinada' }));
    await send(notice(order, { Monto: 0.01 }));
    await send(notice(order, { Monto: undefined }));
    await send(notice(order, { EsProductiva: false }));
    expect(await days(u.id)).toBe(0);
    process.env.WOMPI_TEST = '1';
    await send(notice(order, { EsProductiva: false }));
    expect(await days(u.id)).toBe(30);
  });
  it('asks Wompi when the signature header is missing', async () => {
    const { u, order } = await buy();
    const n = notice(order);
    expect(await send(n, null)).toBe(500); // Wompi does not know it
    remote = { idTransaccion: n.IdTransaccion, monto: 3.99, esAprobada: false, esReal: true };
    expect(await send(n, null)).toBe(200);
    expect(await days(u.id)).toBe(0);
    remote.esAprobada = true;
    expect(await send(n, null)).toBe(200);
    expect(await days(u.id)).toBe(30);
  });
  it('ignores other sales, keeps minors out and survives a Wompi failure', async () => {
    expect(await send(notice('otra venta'))).toBe(200);
    expect(await send(notice(randomUUID()))).toBe(200);
    const child = await person({ birthdate: minorBirthdate() });
    expect(await child.call('POST', '/billing/checkout')).toMatchObject({ status: 403, data: { error: 'adults_only' } });
    linkStatus = 403;
    const u = await person();
    expect(await u.call('POST', '/billing/checkout')).toMatchObject({ status: 502, data: { error: 'billing_error' } });
    expect(await q('SELECT 1 FROM wompi_payments WHERE user_id=$1', [u.id])).toHaveLength(0);
  });
  it('keeps the record of the sale when the account is deleted', async () => {
    const { u, order } = await buy();
    await u.ok('POST', '/me/delete', { password: 'correct horse battery' });
    expect(await send(notice(order))).toBe(200);
    expect(await one('SELECT user_id, paid_at IS NOT NULL AS paid FROM wompi_payments WHERE id=$1', [order])).toEqual({ user_id: null, paid: true });
  });
});
