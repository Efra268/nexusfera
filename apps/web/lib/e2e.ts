// End-to-end encryption for adult-to-adult direct chats, using the browser's own WebCrypto (no libraries).
// ECDH P-256 agrees a shared secret; HKDF derives an AES-GCM key; each message gets a fresh random IV.
// The private key never leaves the device: it is stored in IndexedDB and cannot be exported.
// Honest limits: one device only (no history on a new device), trust-on-first-use (no key verification yet),
// no forward secrecy, and no recovery — clearing the browser loses the key and its past messages.
const DB = 'nexusfera', STORE = 'keys';
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function idb(): Promise<IDBDatabase> {
  return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
async function kv<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await idb();
  return new Promise((ok, no) => { const r = fn(db.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => ok(r.result as T); r.onerror = () => no(r.error); });
}
/** Returns this device's key pair for the given account, making and storing one the first time. */
async function myKeys(userId: string): Promise<CryptoKeyPair> {
  const got = await kv<CryptoKeyPair | undefined>('readonly', (s) => s.get(userId));
  if (got) return got;
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); // private key not extractable
  await kv('readwrite', (s) => s.put(pair, userId));
  return pair;
}
export const exportPublic = async (userId: string) => b64(await crypto.subtle.exportKey('spki', (await myKeys(userId)).publicKey));

const cache = new Map<string, Promise<CryptoKey>>();
async function shared(userId: string, peerPublicKey: string): Promise<CryptoKey> {
  const id = userId + ':' + peerPublicKey;
  if (!cache.has(id)) cache.set(id, (async () => {
    const peer = await crypto.subtle.importKey('spki', unb64(peerPublicKey), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, (await myKeys(userId)).privateKey, 256);
    const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('nexusfera-dm-v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  })());
  return cache.get(id)!;
}
export async function encrypt(userId: string, peerPublicKey: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await shared(userId, peerPublicKey), new TextEncoder().encode(text));
  return 'e1:' + b64(iv.buffer) + ':' + b64(ct);
}
export async function decrypt(userId: string, peerPublicKey: string, payload: string): Promise<string> {
  const [, iv, ct] = payload.split(':');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await shared(userId, peerPublicKey), unb64(ct));
  return new TextDecoder().decode(pt);
}
export const isEncrypted = (s: string) => s.startsWith('e1:');
/**
 * A security code both people can compare out of band (in person, by call). Same for both sides.
 * If it matches, no one swapped a key in the middle; if the other person's code differs, something is wrong.
 */
export async function safetyNumber(publicA: string, publicB: string): Promise<string> {
  const [x, y] = [publicA, publicB].sort();
  const h = new DataView(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x + y)));
  return Array.from({ length: 12 }, (_, i) => String(h.getUint16(i * 2)).padStart(5, '0')).join(' ');
}
/** Publishes this device's public key if the account has none yet, or a different one. */
export async function ensurePublished(userId: string, current: string | null, put: (publicKey: string) => Promise<unknown>) {
  const mine = await exportPublic(userId);
  if (current !== mine) await put(mine);
  return mine;
}
