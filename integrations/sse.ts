import { ProviderError } from './types';

export async function postJson(provider: string, url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const text = (await res.text().catch(() => '')).slice(0, 300);
    throw new ProviderError(provider, res.status, text || res.statusText);
  }
  return res;
}
/** Yields the parsed JSON of each `data:` event, whatever way the network splits the bytes. */
export async function* sseJson(provider: string, res: Response): AsyncGenerator<any> {
  if (!res.body) throw new ProviderError(provider, 502, 'empty body');
  const dec = new TextDecoder();
  let buf = '';
  const parse = (line: string) => {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') return;
    try { return JSON.parse(data); } catch { throw new ProviderError(provider, 502, 'malformed stream event'); }
  };
  for await (const chunk of res.body as any as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const ev = parse(buf.slice(0, i).trimEnd());
      buf = buf.slice(i + 1);
      if (ev) yield ev;
    }
  }
  const last = parse(buf.trimEnd());
  if (last) yield last;
}
