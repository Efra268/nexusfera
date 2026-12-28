'use client';
import { Link2, Send, Share2 } from 'lucide-react';
import { useApp } from '@/lib/client';

/** Invite people to a community: the phone's share sheet, WhatsApp, or the copied link. */
export function ShareGroup({ slug, name }: { slug: string; name: string }) {
  const { t, toast } = useApp();
  const url = () => `${location.origin}/c/${slug}`;
  const text = t('tw_invite_text', { name });
  const copy = async () => { try { await navigator.clipboard.writeText(url()); toast(t('copied')); } catch { prompt(t('tw_copy_link'), url()); } };
  // Without a system share sheet (most computers) the same button copies the link.
  const share = async () => { if (navigator.share) await navigator.share({ title: name, text, url: url() }).catch(() => {}); else await copy(); };
  return <div className="row wrap" style={{ gap: '.5rem' }}>
    <button className="btn main" onClick={share}><Share2 size={16} /> {t('tw_invite')}</button>
    <button className="btn slim" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`, '_blank', 'noopener')}><Send size={14} /> WhatsApp</button>
    <button className="btn slim" onClick={copy}><Link2 size={14} /> {t('tw_copy_link')}</button>
  </div>;
}
