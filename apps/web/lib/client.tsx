'use client';
import type { Latest } from './news';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Me } from '@nexusfera/modules/auth/auth';
import { dirOf, errorText, translator, type Locale, type Tr } from './i18n';
import { setOfflineAccount } from './offline';
import { playTone } from './sound';
import { checkUpload, fitInside, kindOf } from './limits';

export class ApiError extends Error { constructor(public code: string, public fields: string[] = []) { super(code); } }
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${path}`, { method, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body) }); }
  catch { throw new ApiError('network'); }
  const data = await r.json().catch(() => ({ error: 'server' }));
  if (!r.ok) {
    if (r.status === 401 && data.error === 'sign_in') location.href = '/';
    throw new ApiError(data.error ?? 'server', data.fields);
  }
  return data;
}

// View tracking: each post is counted once per person. We batch the ids we have seen and flush them.
const viewed = new Set<string>();
const pendingViews = new Set<string>();
let viewTimer: ReturnType<typeof setTimeout> | undefined;
function flushViews() {
  const ids = [...pendingViews].slice(0, 50);
  if (!ids.length) return;
  for (const x of ids) pendingViews.delete(x);
  api('POST', '/posts/views', { ids }).catch(() => { /* best effort; a missed view is not worth retrying */ });
  if (pendingViews.size) { clearTimeout(viewTimer); viewTimer = setTimeout(flushViews, 2500); } // more than one batch: send the rest
}
export function markSeen(id: string) {
  if (viewed.has(id)) return;
  viewed.add(id);
  pendingViews.add(id);
  clearTimeout(viewTimer);
  viewTimer = setTimeout(flushViews, 2500);
}
/** A ref to attach to a post; once at least half of it is on screen, the view is recorded (once). */
export function useSeen(id: string, enabled = true) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!enabled || viewed.has(id) || typeof IntersectionObserver === 'undefined') return;
    const el = ref.current;
    if (!el) return;
    const ob = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { markSeen(id); ob.disconnect(); return; }
    }, { threshold: 0.5 });
    ob.observe(el);
    return () => ob.disconnect();
  }, [id, enabled]);
  return ref;
}
type App = { latest: Latest; me: Me; t: Tr; locale: Locale; ai: boolean; badges: { notifications: number; messages: number }; refresh(): Promise<void>; toast(text: string): void; fail(e: unknown): void };
const Ctx = createContext<App>(null as any);
export const useApp = () => useContext(Ctx);

export function AppProvider({ initial, latest, children }: { latest: Latest; initial: { me: Me; ai: boolean; badges: App['badges'] }; children: ReactNode }) {
  const [state, setState] = useState(initial);
  // Set while rendering, not in an effect: the screens below read the device's storage in their own first effects.
  if (typeof window !== 'undefined') setOfflineAccount(initial.me.id);
  const [note, setNote] = useState<{ text: string; id: number } | null>(null);
  const t = useMemo(() => translator(state.me.locale), [state.me.locale]);
  const refresh = useCallback(async () => { try { const next = await api('GET', '/me'); if (next.me.id !== initial.me.id) return location.reload(); setState((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next)); } catch { /* the next tick tries again */ } }, [initial.me.id]); // another tab may have switched accounts
  useEffect(() => { document.documentElement.lang = state.me.locale; document.documentElement.dir = dirOf(state.me.locale); }, [state.me.locale]);
  useEffect(() => { displayTz = state.me.timezone || undefined; }, [state.me.timezone]);
  usePolling(refresh, 20_000);
  // A gentle chime when a new alert arrives while the app is open; background push uses the OS sound.
  const prevBadges = useRef<number | null>(null);
  useEffect(() => {
    const total = state.badges.notifications + state.badges.messages;
    if (prevBadges.current !== null && total > prevBadges.current && typeof document !== 'undefined' && !document.hidden) playTone();
    prevBadges.current = total;
  }, [state.badges.notifications, state.badges.messages]);
  // When a push lands, the service worker pings open tabs: refresh now so the chime and badges update at once.
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'nx-push') refresh(); };
    sw.addEventListener('message', onMsg);
    return () => sw.removeEventListener('message', onMsg);
  }, [refresh]);
  const toast = useCallback((text: string) => setNote({ text, id: Date.now() }), []);
  useEffect(() => { if (note) { const i = setTimeout(() => setNote(null), 5000); return () => clearTimeout(i); } }, [note]);
  const value = useMemo<App>(() => ({ ...state, latest, t, locale: state.me.locale, refresh, toast, fail: (e) => toast(errorText(t, e instanceof ApiError ? e.code : 'server')) }), [state, latest, t, refresh, toast]);
  return <Ctx.Provider value={value}>{children}<div className="toast" role="status" aria-live="polite">{note && <p key={note.id}>{note.text}</p>}</div></Ctx.Provider>;
}
const IDLE = 120_000;
let lastSeen = Date.now();
if (typeof window !== 'undefined') for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'focus']) window.addEventListener(e, () => { const back = Date.now() - lastSeen > IDLE; lastSeen = Date.now(); if (back) window.dispatchEvent(new Event('nx-back')); }, { passive: true, capture: true });
/** Repeats a task while someone is really there: a forgotten tab must not keep the server and database awake. */
export function usePolling(task: () => unknown, ms: number) {
  useEffect(() => {
    const tick = () => { if (!document.hidden && Date.now() - lastSeen < IDLE) task(); };
    const i = setInterval(tick, ms);
    window.addEventListener('nx-back', tick); document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(i); window.removeEventListener('nx-back', tick); document.removeEventListener('visibilitychange', tick); };
  }, [task, ms]);
}
/** Loads one endpoint; `set` lets a screen update what it shows without asking again. */
const remembered = new Map<string, unknown>();
/**
 * `cache`: for lists only (never for anything copied into a form). Leaving and coming back paints the last
 * answer immediately while the new one loads. Kept in memory, so it dies with the tab or an account switch.
 */
export function useApi<T = any>(path: string | null, o: { cache?: boolean } = {}) {
  const [data, setData] = useState<T | null>(() => (o.cache && path ? (remembered.get(path) as T) ?? null : null));
  const set = useCallback((next: T | null | ((d: T | null) => T | null)) => setData((old) => {
    const value = typeof next === 'function' ? (next as (d: T | null) => T | null)(old) : next;
    if (o.cache && path && value !== null) { if (remembered.size > 40) remembered.clear(); remembered.set(path, value); }
    return value;
  }), [path, o.cache]);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const mine = ++turn.current;
    setError(null);
    try { const d = await api<T>('GET', path); if (mine === turn.current) set(d); }
    catch (e) { if (mine === turn.current) setError(e instanceof ApiError ? e.code : 'server'); }
  }, [path]);
  useEffect(() => { setData(o.cache && path ? (remembered.get(path) as T) ?? null : null); load(); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, set, error, load };
}
/** A profile cover is either a built-in design (preset:<name>) or an uploaded image. */
export const coverUrl = (id: string) => id.startsWith('preset:') ? `/covers/${id.slice(7)}.svg` : `/api/media/${id}`;
/** The region each person picks shows dates and times in their own time zone. */
let displayTz: string | undefined;
/** Whether the seasonal Christmas gift (frame + cover) is live in the viewer's own time zone: from midnight on 25 December through 7 January (Orthodox Christmas). */
export const xmasLive = () => {
  try { const d = new Intl.DateTimeFormat('en-CA', { timeZone: displayTz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); return d >= '2026-12-25' && d <= '2027-01-07'; }
  catch { const now = Date.now(); return now >= Date.parse('2026-12-25T00:00:00') && now < Date.parse('2027-01-08T00:00:00'); }
};
export function ago(iso: string, l: Locale) {
  const s = (Date.parse(iso) - Date.now()) / 1000, a = Math.abs(s);
  if (a > 6 * 86400) return new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', ...(a > 300 * 86400 ? { year: 'numeric' } : {}), timeZone: displayTz }).format(new Date(iso));
  const f = new Intl.RelativeTimeFormat(l, { numeric: 'auto', style: 'short' });
  return a < 60 ? f.format(0, 'second') : a < 3600 ? f.format(Math.round(s / 60), 'minute') : a < 86400 ? f.format(Math.round(s / 3600), 'hour') : f.format(Math.round(s / 86400), 'day');
}
/** Shrinks photos in the browser: faster uploads, and location data never leaves the phone. */
export async function uploadFile(file: File): Promise<{ id: string; kind: 'image' | 'video' }> {
  let blob: Blob = file;
  const kind = kindOf(file.type), early = checkUpload(kind, file.size);
  if (early) throw new ApiError(early);
  if (kind === 'photo') {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new ApiError('bad_file_type');
    const c = document.createElement('canvas'), size = fitInside(img.width, img.height);
    c.width = size.width; c.height = size.height;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    img.close(); // the decoded bitmap holds tens of megabytes on a phone
    blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new ApiError('bad_file_type'))), 'image/webp', 0.86));
    c.width = c.height = 0; // lets the canvas memory go at once
    const late = checkUpload('image', blob.size);
    if (late) throw new ApiError(late);
  }
  // Hosting services limit the size of each request, so large files travel in parts.
  const PART = 4 * 1024 * 1024;
  if (blob.size <= PART) return api('POST', '/media', blob);
  const m = await api('POST', `/media?total=${blob.size}`, blob.slice(0, PART));
  for (let n = 1; n < m.parts; n++) await api('PUT', `/media/${m.id}/parts/${n}`, blob.slice(n * PART, (n + 1) * PART));
  return m;
}

/** Upload a recorded voice note; its subtitles are transcribed in the background. */
export async function uploadAudio(blob: Blob): Promise<{ id: string; kind: 'audio' }> {
  return api('POST', '/media/audio', blob);
}
