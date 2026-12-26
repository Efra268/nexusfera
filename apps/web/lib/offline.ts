'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './client';

/**
 * Real offline support, built only on IndexedDB and same-origin fetch — it never touches sw.js
 * (Web Push) or the CSP. Two stores: `saved` holds items the user chose to keep on the device
 * (flashcard decks, personal notes and study guides), and `queue` holds changes made while offline
 * (SM-2 reviews and note edits) to replay, in order, when the connection returns.
 * Every account has its own database, so people sharing a device never see or send each other's things.
 *
 * Conflict policy (when the same thing changed on another device while this one was offline):
 *  - Notes: last-write-wins. The replayed edit is the user's latest intent on THIS device and overwrites
 *    the server copy (the server stamps updated_at = now() on apply). Edits never merge line by line.
 *  - SM-2 reviews: each queued review carries the moment it was made (`at`). The server skips it if the
 *    card was already reviewed at or after that moment (another device advanced it first), so a replayed
 *    review never applies SM-2 twice. Reviews still replay in the order they were made.
 */
export type SavedKind = 'deck' | 'note' | 'guide';
export type SavedItem<T = any> = { key: string; kind: SavedKind; id: string; title: string; data: T; at: number };
export type QueueOp = { id?: number; method: string; path: string; body: unknown; at: number };

/** The database of the first version, shared by every account on the device. See adoptLegacy. */
const LEGACY = 'nexusfera-offline';
const keyOf = (kind: SavedKind, id: string) => `${kind}:${id}`;
let account: string | null = null;
/** Whose things this page reads and writes. AppProvider sets it before any screen renders. */
export const setOfflineAccount = (userId: string) => { account = userId; };
const mine = () => `${LEGACY}-${account}`;
const canUse = () => typeof indexedDB !== 'undefined' && account !== null;
const changed = () => window.dispatchEvent(new Event('nx-offline-synced'));

function open(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('saved')) db.createObjectStore('saved', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function tx<T>(store: 'saved' | 'queue', mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>, name = mine()): Promise<T> {
  return open(name).then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = run(t.objectStore(store));
    t.oncomplete = () => { db.close(); resolve(req.result); };
    t.onabort = () => { db.close(); reject(t.error); };
  }));
}
const drop = (name: string) => new Promise<void>((done) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => done(); });
/** Erases everything this account kept on the device (used when the account is deleted). */
export const forgetOffline = async () => { if (canUse()) await drop(mine()); };

// ── Saved items ────────────────────────────────────────────────────────────────
export async function saveOffline<T>(kind: SavedKind, id: string, title: string, data: T): Promise<void> {
  if (!canUse()) return;
  await tx('saved', 'readwrite', (s) => s.put({ key: keyOf(kind, id), kind, id, title, data, at: Date.now() } as SavedItem<T>));
}
export async function removeOffline(kind: SavedKind, id: string): Promise<void> {
  if (!canUse()) return;
  await tx('saved', 'readwrite', (s) => s.delete(keyOf(kind, id)));
}
export async function getOffline<T>(kind: SavedKind, id: string): Promise<SavedItem<T> | undefined> {
  if (!canUse()) return undefined;
  return tx<SavedItem<T> | undefined>('saved', 'readonly', (s) => s.get(keyOf(kind, id)) as IDBRequest<SavedItem<T> | undefined>);
}
export async function listOffline(kind?: SavedKind): Promise<SavedItem[]> {
  if (!canUse()) return [];
  const all = await tx<SavedItem[]>('saved', 'readonly', (s) => s.getAll() as IDBRequest<SavedItem[]>);
  return (kind ? all.filter((x) => x.kind === kind) : all).sort((a, b) => b.at - a.at);
}
export async function savedKeys(): Promise<Set<string>> {
  if (!canUse()) return new Set();
  const all = await tx<SavedItem[]>('saved', 'readonly', (s) => s.getAll() as IDBRequest<SavedItem[]>);
  return new Set(all.map((x) => x.key));
}

// ── Sync queue (writes made while offline) ───────────────────────────────────────
export async function queueOp(method: string, path: string, body: unknown): Promise<void> {
  if (!canUse()) return;
  await tx('queue', 'readwrite', (s) => s.add({ method, path, body, at: Date.now() } as QueueOp));
}
export async function queueCount(): Promise<number> {
  if (!canUse()) return 0;
  return tx<number>('queue', 'readonly', (s) => s.count());
}

const send = (method: string, path: string, body?: unknown) =>
  fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
/** Answers that may be different later: signed out, too many requests or server trouble. The change is kept. */
const later = (status: number) => status >= 500 || [401, 408, 429].includes(status);
const read = async (path: string) => { const r = await send('GET', path); if (!r.ok) throw new Error(path); return r.json(); };

/**
 * The first version kept every account's things in one database without saying whose they were. Each
 * account takes only what the server confirms as its own; the rest stays there, unseen, until its owner
 * signs in on this device. The old database is removed once it is empty.
 */
async function adoptLegacy(): Promise<void> {
  try { if (localStorage.getItem('nx-offline-split')) return; } catch { return; }
  const all = <T,>(store: 'saved' | 'queue') => tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>, LEGACY);
  const items = await all<SavedItem>('saved'), ops = await all<QueueOp>('queue');
  if (items.length || ops.length) {
    const ids = (rows: { id: string }[]) => new Set(rows.map((x) => x.id));
    const own: Record<SavedKind, Set<string>> = { note: ids(await read('/study/notes')), deck: ids((await read('/learn/decks')).decks), guide: ids(await read('/learn/materials')) };
    const cards = new Set<string>();
    let moved = 0;
    for (const it of items.filter((x) => own[x.kind].has(x.id))) {
      if (it.kind === 'deck') for (const c of it.data.cards ?? []) cards.add(c.id);
      if (!(await getOffline(it.kind, it.id))) await tx('saved', 'readwrite', (s) => s.put(it));
      await tx('saved', 'readwrite', (s) => s.delete(it.key), LEGACY);
      moved++;
    }
    for (const { id, ...op } of ops) {
      const [, note] = op.path.match(/^\/study\/notes\/([^/]+)$/) ?? [], [, card] = op.path.match(/^\/learn\/cards\/([^/]+)\/review$/) ?? [];
      if (!own.note.has(note) && !cards.has(card)) continue;
      await tx('queue', 'readwrite', (s) => s.add(op));
      await tx('queue', 'readwrite', (s) => s.delete(id!), LEGACY);
      moved++;
    }
    if (moved) changed();
    if (moved < items.length + ops.length) return;
  }
  await drop(LEGACY);
  try { localStorage.setItem('nx-offline-split', '1'); } catch { /* checked again next time */ }
}

/**
 * Replays this account's queued changes in order and returns how many the server accepted. A change it
 * rejects for good (the note no longer exists) is dropped; anything that may work later stops the
 * replay, keeping the order. Nothing is sent when another tab has switched to a different account.
 */
export async function flushQueue(): Promise<number> {
  if (!canUse()) return 0;
  const run = async () => {
    try { if ((await read('/me')).me.id !== account) return 0; await adoptLegacy(); } catch { return 0; }
    const ops = await tx<QueueOp[]>('queue', 'readonly', (s) => s.getAll() as IDBRequest<QueueOp[]>);
    ops.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
    let done = 0;
    for (const op of ops) {
      let r: Response;
      try { r = await send(op.method, op.path, op.body); } catch { break; } // offline again
      if (later(r.status)) break;
      await tx('queue', 'readwrite', (s) => s.delete(op.id!));
      if (r.ok) done++;
    }
    return done;
  };
  // One replay at a time across tabs, so no change is sent twice.
  return navigator.locks ? navigator.locks.request(mine(), run) : run();
}

/** Sends a change now, or records it to replay later (returns false). A change the server rejects for good throws. */
export async function sendOrQueue(method: string, path: string, body?: unknown): Promise<boolean> {
  if (navigator.onLine) {
    let r: Response | null = null;
    try { r = await send(method, path, body); } catch { /* no connection after all */ }
    if (r?.ok) return true;
    if (r && !later(r.status)) throw new ApiError((await r.json().catch(() => null))?.error ?? 'server');
  }
  await queueOp(method, path, body);
  return false;
}

// ── React helpers ────────────────────────────────────────────────────────────────
export function useOnline(): boolean {
  // The first paint assumes a connection, as the server did (Node has a `navigator`, but no `onLine`).
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine);
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return on;
}

/** Tracks which items are saved on the device, so buttons can show the right state. */
export function useSaved() {
  const [keys, setKeys] = useState<Set<string>>(new Set());
  const refresh = useCallback(() => { savedKeys().then(setKeys).catch(() => {}); }, []);
  useEffect(() => { refresh(); window.addEventListener('nx-offline-synced', refresh); return () => window.removeEventListener('nx-offline-synced', refresh); }, [refresh]);
  const has = useCallback((kind: SavedKind, id: string) => keys.has(keyOf(kind, id)), [keys]);
  return { has, refresh };
}
