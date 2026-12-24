'use client';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, useApp } from '@/lib/client';
import { Dialog } from './ui';

type State = 'loading' | 'unsupported' | 'denied' | 'off' | 'on';

// VAPID keys travel as base64url; the browser's subscribe() needs them as bytes.
function urlB64ToUint8(base64: string): Uint8Array {
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=').replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const isIOS = () => typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
// iOS only delivers Web Push to a PWA added to the Home Screen, never to a Safari tab.
const installedPwa = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
const iosNeedsInstall = () => isIOS() && !installedPwa();

/** Ask the browser to subscribe this device and register it with the server. Returns true on success. */
async function subscribeDevice(vapid: string): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapid) as BufferSource });
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  await api('PUT', '/me/push', { endpoint: j.endpoint, keys: j.keys });
  return true;
}

/** Settings panel to turn on Web Push for this device and choose which alerts to receive. */
export function PushSection() {
  const { t, toast, fail } = useApp();
  const [state, setState] = useState<State>('loading');
  const [vapid, setVapid] = useState<string | null>(null);
  const [prefs, setPrefs] = useState({ social: true, messages: true });

  useEffect(() => {
    (async () => {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return setState('unsupported');
      try {
        const d = await api('GET', '/me/push');
        setVapid(d.vapidKey);
        setPrefs({ social: d.prefs.social, messages: d.prefs.messages });
        if (!d.vapidKey) return setState('unsupported'); // server has no VAPID keys configured
        if (Notification.permission === 'denied') return setState('denied');
        setState(d.subscribed ? 'on' : 'off');
      } catch { setState('off'); }
    })();
  }, []);

  const enable = async () => {
    try {
      if (await subscribeDevice(vapid!)) { setState('on'); toast(t('notif_on')); }
      else setState('denied');
    } catch (e) { fail(e); }
  };

  const savePref = async (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    await api('PUT', '/me/push/prefs', patch).catch(fail);
  };

  if (state === 'loading' || state === 'unsupported') {
    if (state !== 'unsupported') return null;
    // On iOS the API is missing only because we're in a Safari tab: guide the user to install instead.
    return <section className="pad rule stack"><h2>{t('notif_push')}</h2><p className="mute">{iosNeedsInstall() ? t('notif_ios_hint') : t('notif_unsupported')}</p></section>;
  }

  return (
    <section className="pad rule stack">
      <h2>{t('notif_push')}</h2>
      <p className="mute">{t('notif_push_hint')}</p>
      {state === 'denied' && <p className="mute">{t('notif_denied')}</p>}
      {state === 'off' && <div><button className="btn slim" onClick={enable}><Bell size={16} />{t('notif_enable')}</button></div>}
      {state === 'on' && <>
        <p className="good small">{t('notif_on')}</p>
        <label className="check"><input type="checkbox" checked={prefs.social} onChange={(e) => savePref({ social: e.target.checked })} /><span>{t('alerts_social')}</span></label>
        <label className="check"><input type="checkbox" checked={prefs.messages} onChange={(e) => savePref({ messages: e.target.checked })} /><span>{t('alerts_messages')}</span></label>
      </>}
    </section>
  );
}

const SNOOZE = 'nx-push-ask', WEEK = 7 * 86_400_000;

/** A one-time, dismissible nudge to turn notifications on, so alerts actually reach this device. */
export function PushPrompt() {
  const { t, toast, fail } = useApp();
  const [show, setShow] = useState(false);
  const [vapid, setVapid] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const snoozed = Number(localStorage.getItem(SNOOZE));
        if (snoozed && Date.now() < snoozed) return;
      } catch { /* private mode */ }
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
      // On iOS Safari there's no PushManager until installed; still worth nudging them to install.
      if (!('PushManager' in window) && !iosNeedsInstall()) return;
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return;
      try {
        const d = await api('GET', '/me/push');
        if (!d.vapidKey || d.subscribed) return; // push off server-side, or this device already set
        setVapid(d.vapidKey);
        setShow(true);
      } catch { /* not signed in or offline: skip */ }
    })();
  }, []);

  const snooze = () => { try { localStorage.setItem(SNOOZE, String(Date.now() + WEEK)); } catch { /* private mode */ } setShow(false); };
  const enable = async () => {
    try { if (await subscribeDevice(vapid!)) toast(t('notif_on')); } catch (e) { fail(e); }
    snooze();
  };

  if (!show) return null;
  return <Dialog title={t('notif_prompt_title')} onClose={snooze}>
    <p className="small mute">{t('notif_prompt_body')}</p>
    {iosNeedsInstall()
      ? <><p className="small mute">{t('notif_ios_hint')}</p><div className="row end"><button className="btn main" onClick={snooze}>{t('close')}</button></div></>
      : <div className="row end"><button className="btn" onClick={snooze}>{t('notif_not_now')}</button><button className="btn main" onClick={enable}><Bell size={16} />{t('notif_enable')}</button></div>}
  </Dialog>;
}
