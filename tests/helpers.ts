import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { q } from '@nexusfera/database/client';
import { handleApi } from '@nexusfera/modules/api/routes';

let n = 0;
const run = Math.random().toString(36).slice(2, 7);
export class Client {
  cookie = ''; id = ''; handle = '';
  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const bin = body instanceof Uint8Array;
    return handleApi(new Request(`http://nx.test/api${path}`, {
      method, body: body === undefined ? undefined : bin ? (body as any) : JSON.stringify(body),
      headers: { host: 'nx.test', cookie: this.cookie, ...(method === 'GET' ? {} : { origin: 'http://nx.test' }), ...headers },
    }));
  }
  async call(method: string, path: string, body?: unknown, headers?: Record<string, string>) {
    const r = await this.raw(method, path, body, headers);
    return { status: r.status, data: await r.json() as any };
  }
  async ok(method: string, path: string, body?: unknown) {
    const r = await this.call(method, path, body);
    if (r.status >= 400) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  }
}
export const PASSWORD = `Pw-${randomUUID()}`; // new on every run: no password is ever written in the repository
export async function person(o: { birthdate?: string; interests?: string[]; role?: string; name?: string } = {}) {
  const c = new Client();
  c.handle = `t${run}${++n}`;
  const r = await c.raw('POST', '/auth/signup', { email: `${c.handle}@example.test`, password: PASSWORD, name: o.name ?? c.handle, handle: c.handle, birthdate: o.birthdate ?? '1990-05-05', country: 'SV', locale: 'es', interests: o.interests ?? [], terms: true });
  if (r.status !== 200) throw new Error(await r.text());
  c.cookie = r.headers.get('set-cookie')!.split(';')[0];
  c.id = (await c.ok('GET', '/me')).me.id;
  if (o.role) await q('UPDATE users SET role=$2 WHERE id=$1', [c.id, o.role]);
  return c;
}
export const minorBirthdate = () => `${new Date().getUTCFullYear() - 15}-01-01`;

/** A real HTTP server speaking the Chat Completions streaming protocol, with scripted answers. */
export type Reply = { status?: number; text?: string; hang?: boolean; cut?: boolean };
export async function fakeAi(answer: (body: any) => Reply): Promise<{ url: string; calls: any[]; close(): void; server: Server }> {
  const calls: any[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const body = JSON.parse(raw); calls.push(body);
      const a = answer(body);
      if (a.hang) return;
      if (a.status) { res.writeHead(a.status).end('{"error":"scripted"}'); return; }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const out = (a.text!.match(/[\s\S]{1,7}/g) ?? []).map((t) => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`).join('');
      // Split at awkward byte positions, as networks do.
      const buf = Buffer.from(out); const cut = Math.floor(buf.length / 2) + 1;
      res.write(buf.subarray(0, cut));
      setTimeout(() => {
        if (a.cut) { res.destroy(); return; }
        res.write(buf.subarray(cut));
        res.end(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } })}\n\ndata: [DONE]\n\n`);
      }, 5);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls, server, close: () => { server.closeAllConnections(); server.close(); } };
}
