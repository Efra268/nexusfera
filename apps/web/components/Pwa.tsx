'use client';
import { Download } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import { useApp } from '@/lib/client';

// The browser offers installation once, early, and outside React: keep the offer until someone wants it.
let offer: any = null;
const listeners = new Set<() => void>();
const set = (o: any) => { offer = o; listeners.forEach((f) => f()); };
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e); });
  window.addEventListener('appinstalled', () => set(null));
}
const useOffer = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => offer, () => null);
const install = async () => { const o = offer; set(null); await o?.prompt(); };

/** Registers the service worker, which only shows a page of our own when there is no connection. */
export function Pwa() {
  useEffect(() => { if (process.env.NODE_ENV === 'production') navigator.serviceWorker?.register('/sw.js').catch((e) => console.warn('service worker', e)); }, []);
  return null;
}
export function InstallButton({ label }: { label: string }) {
  return useOffer() ? <button className="btn slim" onClick={install}><Download size={16} />{label}</button> : null;
}
const standalone = () => matchMedia('(display-mode: standalone)').matches;
export function InstallSection() {
  const { t } = useApp();
  const inside = useSyncExternalStore(() => () => {}, standalone, () => false);
  return <section className="pad rule stack"><h2>{t('install')}</h2><p className="mute">{t(inside ? 'install_done' : 'install_how')}</p>{!inside && <div><InstallButton label={t('install')} /></div>}</section>;
}
