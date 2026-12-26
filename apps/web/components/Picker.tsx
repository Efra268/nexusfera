'use client';
import { useRef, useState } from 'react';
import { Plus, Smile, Trash2 } from 'lucide-react';
import { api, uploadFile, useApi, useApp } from '@/lib/client';

/** Where a sticker reference points: p:<name> → built-in SVG, m:<uuid> → the user's image. */
export const stickerUrl = (ref: string) => (ref.startsWith('p:') ? `/stickers/${ref.slice(2)}.svg` : `/api/media/${ref.slice(2)}`);

export function Sticker({ refr, size = 120 }: { refr: string; size?: number }) {
  return <img src={stickerUrl(refr)} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: 'contain' }} loading="lazy" />;
}

const EMOJIS = '😀 😂 🤣 😊 😍 🥰 😘 😎 🤩 🥳 😭 😢 😅 😴 🤔 😡 🤯 😱 🙄 😇 🤗 🙃 😏 😬 👍 👎 👏 🙌 🙏 💪 👋 🤝 ❤️ 🧡 💛 💚 💙 💜 🔥 ✨ ⭐ 🎉 🎊 💯 ✅ ❌ 🎁 🌟 ☀️ 🌈 🍀 🚀 💡 📌 🎄 ⛄'.split(' ');

/** Emoji + sticker picker. onEmoji appends into a text field; onSticker sends a sticker. */
export function Picker({ onEmoji, onSticker, up = false }: { onEmoji?: (e: string) => void; onSticker: (ref: string) => void; up?: boolean }) {
  const { t, me, fail } = useApp();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'emoji' | 'sticker'>(onEmoji ? 'emoji' : 'sticker');
  const q = useApi<{ builtin: string[]; mine: { id: string; media_id: string }[] }>(open ? '/stickers' : null);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const addSticker = async (f: File) => { setBusy(true); try { const m = await uploadFile(f); await api('POST', '/stickers', { media_id: m.id }); await q.load(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const del = async (id: string) => { try { await api('DELETE', `/stickers/${id}`); await q.load(); } catch (e) { fail(e); } };
  return <div style={{ position: 'relative' }}>
    <button type="button" className="icon" aria-label={t('emoji')} aria-expanded={open} title={t('emoji')} onClick={() => setOpen((o) => !o)}><Smile size={21} /></button>
    {open && <>
      <button type="button" aria-hidden tabIndex={-1} onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'transparent', border: 0, zIndex: 40, cursor: 'default' }} />
      <div className="card" role="dialog" aria-label={t('emoji')} style={{ position: 'absolute', [up ? 'bottom' : 'top']: '110%', insetInlineStart: 0, zIndex: 41, width: 'min(21rem, 86vw)', padding: '.6rem', boxShadow: 'var(--shadow)' }}>
        <div className="row" style={{ gap: '.3rem', marginBottom: '.5rem' }}>
          {onEmoji && <button type="button" className={`btn slim${tab === 'emoji' ? ' main' : ''}`} onClick={() => setTab('emoji')}>{t('emoji')}</button>}
          <button type="button" className={`btn slim${tab === 'sticker' ? ' main' : ''}`} onClick={() => setTab('sticker')}>{t('stickers')}</button>
        </div>
        {tab === 'emoji' && onEmoji
          ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '.1rem', maxHeight: '13rem', overflowY: 'auto' }}>
              {EMOJIS.map((e) => <button key={e} type="button" className="icon" style={{ fontSize: '1.4rem', lineHeight: 1 }} onClick={() => onEmoji(e)}>{e}</button>)}
            </div>
          : <div style={{ maxHeight: '15rem', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '.4rem' }}>
                {(q.data?.builtin ?? []).map((n) => <button key={n} type="button" className="icon" style={{ padding: '.2rem' }} onClick={() => { onSticker(`p:${n}`); setOpen(false); }}><Sticker refr={`p:${n}`} size={56} /></button>)}
              </div>
              {me.age >= 18 && <>
                <div className="row" style={{ justifyContent: 'space-between', margin: '.6rem 0 .3rem' }}>
                  <span className="small mute">{t('my_stickers')}</span>
                  <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addSticker(f); }} />
                  <button type="button" className="btn slim" disabled={busy} aria-busy={busy} onClick={() => file.current?.click()}><Plus size={15} /> {t('create_sticker')}</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '.4rem' }}>
                  {(q.data?.mine ?? []).map((s) => <div key={s.id} style={{ position: 'relative' }}><button type="button" className="icon" style={{ padding: '.2rem', width: '100%' }} onClick={() => { onSticker(`m:${s.media_id}`); setOpen(false); }}><Sticker refr={`m:${s.media_id}`} size={56} /></button><button type="button" className="icon bad" aria-label={t('delete')} onClick={() => del(s.id)} style={{ position: 'absolute', top: -6, insetInlineEnd: -6, background: 'var(--bg)', borderRadius: '50%' }}><Trash2 size={13} /></button></div>)}
                </div>
              </>}
            </div>}
      </div>
    </>}
  </div>;
}
