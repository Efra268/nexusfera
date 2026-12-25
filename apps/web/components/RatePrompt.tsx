'use client';
import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, useApp } from '@/lib/client';
import { Dialog } from './ui';

const DONE = 'nx-rate', FIRST = 'nx-first', DAY = 86_400_000;
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** The star picker + optional comment, shared by the automatic prompt and the Settings button. */
function RateForm({ onClose }: { onClose(): void }) {
  const { t, toast, fail } = useApp();
  const [stars, setStars] = useState(0), [hover, setHover] = useState(0), [comment, setComment] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api('GET', '/ratings/me').then((r) => { if (r) { setStars(r.stars); setComment(r.comment ?? ''); } }).catch(() => {}); }, []);
  const send = async () => {
    if (!stars) return;
    setBusy(true);
    try { await api('POST', '/ratings', { stars, comment: comment.trim() || undefined }); save(DONE, 'done'); toast(t('rate_thanks')); onClose(); }
    catch (e) { fail(e); setBusy(false); }
  };
  return <Dialog title={t('rate_app')} onClose={onClose}>
    <p className="small mute">{t('rate_prompt')}</p>
    <div className="row" role="radiogroup" aria-label={t('your_rating')} style={{ gap: '.25rem', justifyContent: 'center' }} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className="icon" aria-label={`${n}`} aria-pressed={stars === n} style={{ color: 'var(--main, #f5a623)' }} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onClick={() => setStars(n)}><Star size={30} fill={(hover || stars) >= n ? 'currentColor' : 'none'} /></button>)}
    </div>
    {stars > 0 && <label className="field">{t('rate_comment_ph')}<textarea rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} /></label>}
    <div className="row end"><button className="btn" onClick={onClose}>{t('rate_later')}</button><button className="btn main" disabled={!stars || busy} aria-busy={busy} onClick={send}>{t('send')}</button></div>
  </Dialog>;
}

/** Shown automatically once, a day or so after first use, unless already rated or dismissed. */
export function RatePrompt() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const done = localStorage.getItem(DONE);
      if (done === 'done') return;
      if (done?.startsWith('later:') && Date.now() < Number(done.slice(6))) return;
      let first = Number(localStorage.getItem(FIRST));
      if (!first) { first = Date.now(); save(FIRST, String(first)); }
      if (Date.now() - first < DAY) return;
      api('GET', '/ratings/me').then((r) => (r ? save(DONE, 'done') : setShow(true))).catch(() => setShow(true));
    } catch { /* private mode: just skip the prompt */ }
  }, []);
  const later = () => { save(DONE, `later:${Date.now() + 3 * DAY}`); setShow(false); };
  return show ? <RateForm onClose={later} /> : null;
}

/** An always-available "Rate the app" entry for Settings. */
export function RateButton() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  return <><button className="btn slim" onClick={() => setOpen(true)}><Star size={16} />{t('rate_app')}</button>{open && <RateForm onClose={() => setOpen(false)} />}</>;
}
