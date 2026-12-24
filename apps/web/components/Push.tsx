'use client';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, useApp } from '@/lib/client';

type State = 'loading' | 'unsupported' | 'denied' | 'off' | 'on';

// VAPID keys travel as base64url; the browser's subscribe() needs them as bytes.
function urlB64ToUint8(base64: string): Uint8Array {
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=').replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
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
      if ((await Notification.requestPermission()) !== 'granted') return setState('denied');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapid!) as BufferSource });
      const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      await api('PUT', '/me/push', { endpoint: j.endpoint, keys: j.keys });
      setState('on');
      toast(t('notif_on'));
    } catch (e) { fail(e); }
  };

  const savePref = async (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    await api('PUT', '/me/push/prefs', patch).catch(fail);
  };

  if (state === 'loading' || state === 'unsupported') {
    return state === 'unsupported'
      ? <section className="pad rule stack"><h2>{t('notif_push')}</h2><p className="mute">{t('notif_unsupported')}</p></section>
      : null;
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
