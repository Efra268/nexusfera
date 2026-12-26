'use client';
import { useCallback, useEffect, useState } from 'react';

/**
 * Real offline support, built only on IndexedDB and same-origin fetch — it never touches sw.js
 * (Web Push) or the CSP. Two stores: `saved` holds items the user chose to keep on the device
 * (flashcard decks, personal notes and study guides), and `queue` holds changes made while offline
 * (SM-2 reviews and note edits) to replay, in order, when the connection returns.
 */
export type SavedKind = 'deck' | 'note' | 'guide';
export type SavedItem<T = any> = { key: string; kind: SavedKind; id: string; title: string; data: T; at: number };
export type QueueOp = { id?: number; method: string; path: string; body: unknown; at: number };

const DB = 'nexusfera-offline';
const keyOf = (kind: SavedKind, id: string) => `${kind}:${id}`;
const canUse = () => typeof indexedDB !== 'undefined';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('saved')) db.createObjectStore('saved', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function tx<T>(store: 'saved' | 'queue', mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = run(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  }));
}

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

/**
 * Replays queued operations in order. Each is sent to /api; a success or a 4xx (a change the
 * server rejects can never succeed on retry) drops it, while a network or server error stops the
 * flush so order is preserved for the next attempt. Returns how many were sent.
 */
export async function flushQueue(): Promise<number> {
  if (!canUse()) return 0;
  const ops = await tx<QueueOp[]>('queue', 'readonly', (s) => s.getAll() as IDBRequest<QueueOp[]>);
  ops.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  let done = 0;
  for (const op of ops) {
    try {
      const r = await fetch(`/api${op.path}`, { method: op.method, headers: { 'Content-Type': 'application/json' }, body: op.body === undefined ? undefined : JSON.stringify(op.body) });
      if (!r.ok && r.status >= 500) break; // server trouble: keep it for later, preserve order
    } catch { break; } // offline again: stop, keep the rest
    await tx('queue', 'readwrite', (s) => s.delete(op.id!));
    done++;
  }
  return done;
}

/** An online/offline request: when online, send it live; otherwise record it to replay later. */
export async function sendOrQueue(method: string, path: string, body?: unknown): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const r = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      if (r.ok || r.status < 500) return true;
    } catch { /* fall through to queue */ }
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
  useEffect(() => { refresh(); }, [refresh]);
  const has = useCallback((kind: SavedKind, id: string) => keys.has(keyOf(kind, id)), [keys]);
  return { has, refresh };
}
