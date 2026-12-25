'use client';
import { MessageSquare } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { latestUpdate } from '@/lib/changelog';
import { api, useApp } from '@/lib/client';
import { Dialog } from './ui';

/**
 * A discreet beta-feedback button for the nav. One click opens a short form; on send it attaches
 * the context the client knows — current route, language, and whether it runs as an installed PWA
 * plus the app version — so a report lands in the admin inbox with enough to reproduce it.
 */
export function FeedbackButton() {
  const { t, locale, fail, toast } = useApp();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'bug' | 'idea'>('bug');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;
      await api('POST', '/feedback', { kind, message: message.trim(), path, locale, app: `${standalone ? 'pwa' : 'web'} ${latestUpdate}` });
      toast(t('feedback_sent'));
      setMessage('');
      setOpen(false);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return <>
    <button className="btn slim" onClick={() => setOpen(true)}><MessageSquare size={16} />{t('feedback')}</button>
    {open && <Dialog title={t('feedback')} onClose={() => setOpen(false)}>
      <div className="tabs" role="tablist" aria-label={t('feedback')}>
        {(['bug', 'idea'] as const).map((k) => <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{t(k === 'bug' ? 'feedback_bug' : 'feedback_idea')}</button>)}
      </div>
      <label className="field">{t('feedback_label')}<textarea rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
      <p className="small mute">{t('feedback_hint')}</p>
      <div className="row end"><button className="btn" onClick={() => setOpen(false)}>{t('cancel')}</button><button className="btn main" disabled={!message.trim() || busy} aria-busy={busy} onClick={send}>{t('send')}</button></div>
    </Dialog>}
  </>;
}
