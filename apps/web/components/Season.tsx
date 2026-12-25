'use client';
import { useEffect, useState } from 'react';
import { api, useApp } from '@/lib/client';
import { Dialog } from './ui';

const KEY = 'nx-xmas-2026';
/** Today's date (YYYY-MM-DD) as it reads in the given time zone, so midnight lands where the person is. */
const localDay = (tz?: string) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch { return new Intl.DateTimeFormat('en-CA').format(new Date()); }
};
/** Milliseconds from now until the next local midnight in the given time zone, so the greeting can fire exactly at 00:00 there. */
const msToLocalMidnight = (tz?: string) => {
  try {
    const now = new Date();
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(now);
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
    const elapsed = (g('hour') % 24) * 3600 + g('minute') * 60 + g('second'); // seconds since local midnight
    return (86400 - elapsed) * 1000 - now.getMilliseconds();
  } catch { return null; }
};
/** Gentle falling snow, drawn only while the greeting is open; purely decorative. */
function Snow() {
  const flakes = Array.from({ length: 34 }, (_, i) => i);
  return <div className="snow" aria-hidden="true">{flakes.map((i) => {
    const s = 6 + (i * 7 % 12);
    return <i key={i} style={{ left: `${(i * 97) % 100}%`, width: s, height: s, animationDuration: `${7 + (i % 6)}s`, animationDelay: `${-(i % 9)}s`, opacity: 0.4 + (i % 5) / 8 }} />;
  })}</div>;
}
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' '); let line = ''; let yy = y;
  for (const w of words) { const test = line ? `${line} ${w}` : w; if (g.measureText(test).width > max && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = test; }
  if (line) g.fillText(line, x, yy);
  return yy;
}
/** A one-time Christmas greeting from NEXUSFERA, shown from local midnight on 25 December and only once. */
export function SeasonGreeting() {
  const { t, me, refresh, fail } = useApp();
  const [show, setShow] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const already = claimed || (me.seasons ?? []).includes('xmas2026');
  const gift = async () => { try { await api('POST', '/season/claim', { season: 'xmas2026' }); await refresh(); setClaimed(true); } catch (e) { fail(e); } };
  useEffect(() => {
    try { if (localStorage.getItem(KEY)) return; } catch { return; }
    // The surprise stays open from the 25th through 7 January (Orthodox Christmas), so anyone who logs in over the holidays still gets it.
    const check = () => { const d = localDay(me.timezone); if (d >= '2026-12-25' && d <= '2027-01-07') setShow(true); };
    check();
    // Fire right at this user's local midnight, even if the app is already open.
    const timers: ReturnType<typeof setTimeout>[] = [];
    const ms = msToLocalMidnight(me.timezone);
    if (ms != null && ms >= 0 && ms < 48 * 3600_000) timers.push(setTimeout(check, ms + 1200));
    const i = setInterval(check, 60_000); // safety net around the exact moment
    return () => { timers.forEach(clearTimeout); clearInterval(i); };
  }, [me.timezone]);
  useEffect(() => { if (show) api<{ text: string | null }>('GET', '/season/greeting').then((r) => setNote(r.text)).catch(() => { /* a greeting is optional */ }); }, [show]);
  if (!show) return null;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } setShow(false); };
  const shareCard = async () => {
    try {
      const W = 1080, H = 1080, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d')!;
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b2545'); sky.addColorStop(.55, '#13315c'); sky.addColorStop(1, '#11552f');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 70; i++) { g.beginPath(); g.arc((i * 137) % W, (i * 213) % (H * .7), 1 + (i % 3), 0, 7); g.fill(); }
      g.fillStyle = '#f7d354'; g.font = '90px serif'; g.textAlign = 'center'; g.fillText('★', W - 150, 170);
      const cx = W / 2, cy = 360, r = 150;
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip();
      if (me.avatar_id) { try { const a = await loadImg(`/api/media/${me.avatar_id}`); g.drawImage(a, cx - r, cy - r, 2 * r, 2 * r); } catch { g.fillStyle = '#13315c'; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); } }
      else { g.fillStyle = '#1b3b6f'; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); g.fillStyle = '#fff'; g.font = 'bold 150px sans-serif'; g.textBaseline = 'middle'; g.fillText((me.name || '?').trim().slice(0, 1).toUpperCase(), cx, cy); g.textBaseline = 'alphabetic'; }
      g.restore();
      g.lineWidth = 12; g.strokeStyle = '#d4af37'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
      g.strokeStyle = '#c0392b'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, r + 10, 0, 7); g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 64px sans-serif'; g.fillText(me.name, cx, 600);
      g.font = '40px sans-serif'; wrap(g, note || t('xmas_body'), cx, 690, 860, 54);
      g.fillStyle = '#f7d354'; g.font = 'bold 44px sans-serif'; g.fillText('NEXUSFERA', cx, H - 70);
      const blob: Blob = await new Promise((res) => cv.toBlob((b) => res(b!), 'image/png'));
      const file = new File([blob], 'nexusfera-navidad.png', { type: 'image/png' });
      const nav = navigator as any;
      if (nav.canShare?.({ files: [file] })) await nav.share({ files: [file], text: t('xmas_body') });
      else { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = file.name; a.click(); URL.revokeObjectURL(u); }
    } catch (e) { fail(e); }
  };
  return <Dialog title="✨ NEXUSFERA" onClose={close}>
    <Snow />
    <div className="stack" style={{ textAlign: 'center', alignItems: 'center', gap: '1rem', position: 'relative' }}>
      <img src="/nativity.webp" alt="" style={{ width: 300, maxWidth: '100%', borderRadius: 12 }} />
      {note && <p style={{ fontSize: '1.1rem', lineHeight: 1.5, margin: 0, fontWeight: 600 }}>{note}</p>}
      <p style={{ fontSize: '1.05rem', lineHeight: 1.55, margin: 0 }}>{t('xmas_body')}</p>
      <p className="mute small" style={{ margin: 0 }}>{t('xmas_from')}</p>
      <div className="stack" style={{ width: '100%', gap: '.5rem', borderTop: '1px solid var(--line)', paddingTop: '1rem' }}>
        <p className="small" style={{ margin: 0 }}>🎁 {t('xmas_gift_note')}</p>
        {already
          ? <p className="small" style={{ margin: 0, color: '#2ecc71', fontWeight: 600 }}>✓ {t('xmas_claimed')}</p>
          : <button className="btn main" onClick={gift}>{t('xmas_gift')}</button>}
      </div>
      <div className="row" style={{ gap: '.5rem' }}>
        <button className="btn" onClick={shareCard}>🖼️ {t('xmas_card')}</button>
        <button className="btn" onClick={close}>{t('close')}</button>
      </div>
    </div>
  </Dialog>;
}
