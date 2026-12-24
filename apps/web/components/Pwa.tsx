'use client';
import { Download, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, useApp } from '@/lib/client';
import { Dialog } from './ui';

// The browser offers installation once, early, and outside React: keep the offer until someone wants it.
let offer: any = null;
const listeners = new Set<() => void>();
const set = (o: any) => { offer = o; listeners.forEach((f) => f()); };
const standalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
const platform = () => { const u = navigator.userAgent; return /android/i.test(u) ? 'android' : /iphone|ipad|ipod/i.test(u) ? 'ios' : /windows/i.test(u) ? 'windows' : /mac/i.test(u) ? 'mac' : 'other'; };
/** Tell the server once per device that the app is installed. Dedup by a local flag; clear it so a failed report retries next time. */
function reportInstall() {
  try { if (localStorage.getItem('nx-installed')) return; localStorage.setItem('nx-installed', '1'); } catch { return; }
  api('POST', '/metrics/install', { platform: platform() }).catch(() => { try { localStorage.removeItem('nx-installed'); } catch { /* ignore */ } });
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e); });
  window.addEventListener('appinstalled', () => { set(null); reportInstall(); });
}
const useOffer = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => offer, () => null);
const install = async () => { const o = offer; set(null); await o?.prompt(); };

/** Registers the service worker, which only shows a page of our own when there is no connection. */
export function Pwa() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') navigator.serviceWorker?.register('/sw.js').catch((e) => console.warn('service worker', e));
    if (standalone()) reportInstall(); // opened from the home screen / app window: it is installed
  }, []);
  return null;
}
export function InstallButton({ label }: { label: string }) {
  return useOffer() ? <button className="btn slim" onClick={install}><Download size={16} />{label}</button> : null;
}
export function InstallSection() {
  const { t } = useApp();
  const inside = useSyncExternalStore(() => () => {}, standalone, () => false);
  return <section className="pad rule stack"><h2>{t('install')}</h2><p className="mute">{t(inside ? 'install_done' : 'install_how')}</p>{!inside && <div><InstallButton label={t('install')} /></div>}</section>;
}
/** A slim bar at the very top inviting anyone who has not installed the app to do so. Dismissible, and never shown inside the installed app. */
export function InstallBanner() {
  const { t } = useApp();
  const offer = useOffer();
  const [show, setShow] = useState(false);
  const [how, setHow] = useState(false);
  useEffect(() => { try { if (!standalone() && !localStorage.getItem('nx-install-hide')) setShow(true); } catch { setShow(!standalone()); } }, []);
  if (!show) return null;
  const close = () => { try { localStorage.setItem('nx-install-hide', '1'); } catch { /* ignore */ } setShow(false); };
  return <>
    <div className="appbar"><Download size={18} aria-hidden /><span className="grow">{t('get_app')}</span>
      <button className="btn slim" onClick={() => (offer ? install() : setHow(true))}>{t('install')}</button>
      <button className="x" aria-label={t('close')} onClick={close}><X size={18} /></button></div>
    {how && <Dialog title={t('install')} onClose={() => setHow(false)}><p className="mute" style={{ whiteSpace: 'pre-wrap' }}>{t('install_how')}</p></Dialog>}
  </>;
}
