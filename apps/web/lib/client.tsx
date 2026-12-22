'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Me } from '@nexusfera/modules/auth/auth';
import { errorText, translator, type Locale, type Tr } from './i18n';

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
type App = { me: Me; t: Tr; locale: Locale; ai: boolean; badges: { notifications: number; messages: number }; refresh(): Promise<void>; toast(text: string): void; fail(e: unknown): void };
const Ctx = createContext<App>(null as any);
export const useApp = () => useContext(Ctx);

export function AppProvider({ initial, children }: { initial: { me: Me; ai: boolean; badges: App['badges'] }; children: ReactNode }) {
  const [state, setState] = useState(initial);
  const [note, setNote] = useState<{ text: string; id: number } | null>(null);
  const t = useMemo(() => translator(state.me.locale), [state.me.locale]);
  const refresh = useCallback(async () => { try { setState(await api('GET', '/me')); } catch { /* the next tick tries again */ } }, []);
  useEffect(() => { document.documentElement.lang = state.me.locale; }, [state.me.locale]);
  useEffect(() => {
    const i = setInterval(() => { if (!document.hidden) refresh(); }, 15_000);
    return () => clearInterval(i);
  }, [refresh]);
  const toast = useCallback((text: string) => setNote({ text, id: Date.now() }), []);
  useEffect(() => { if (note) { const i = setTimeout(() => setNote(null), 5000); return () => clearTimeout(i); } }, [note]);
  const value = useMemo<App>(() => ({ ...state, t, locale: state.me.locale, refresh, toast, fail: (e) => toast(errorText(t, e instanceof ApiError ? e.code : 'server')) }), [state, t, refresh, toast]);
  return <Ctx.Provider value={value}>{children}<div className="toast" role="status" aria-live="polite">{note && <p key={note.id}>{note.text}</p>}</div></Ctx.Provider>;
}
/** Loads one endpoint; `set` lets a screen update what it shows without asking again. */
export function useApi<T = any>(path: string | null) {
  const [data, set] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const mine = ++turn.current;
    setError(null);
    try { const d = await api<T>('GET', path); if (mine === turn.current) set(d); }
    catch (e) { if (mine === turn.current) setError(e instanceof ApiError ? e.code : 'server'); }
  }, [path]);
  useEffect(() => { set(null); load(); }, [load]);
  return { data, set, error, load };
}
export function ago(iso: string, l: Locale) {
  const s = (Date.parse(iso) - Date.now()) / 1000, a = Math.abs(s);
  if (a > 6 * 86400) return new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', ...(a > 300 * 86400 ? { year: 'numeric' } : {}) }).format(new Date(iso));
  const f = new Intl.RelativeTimeFormat(l, { numeric: 'auto', style: 'short' });
  return a < 60 ? f.format(0, 'second') : a < 3600 ? f.format(Math.round(s / 60), 'minute') : a < 86400 ? f.format(Math.round(s / 3600), 'hour') : f.format(Math.round(s / 86400), 'day');
}
/** Shrinks photos in the browser: faster uploads, and location data never leaves the phone. */
export async function uploadFile(file: File): Promise<{ id: string; kind: 'image' | 'video' }> {
  let blob: Blob = file;
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new ApiError('bad_file_type');
    const k = Math.min(1, 1920 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new ApiError('bad_file_type'))), 'image/webp', 0.86));
  }
  return api('POST', '/media', blob);
}
