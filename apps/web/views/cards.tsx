'use client';
import { Check, Download, Flame, GraduationCap, Plus, Share2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog, Load } from '@/components/ui';
import { api, useApi, useApp } from '@/lib/client';
import { removeOffline, saveOffline, useSaved } from '@/lib/offline';

type Deck = { id: string; title: string; cards: number; due: number; community_id: string | null };
type DueCard = { id: string; front: string; back: string };
type Community = { slug: string; name: string; my_role: string | null };

/** Study with spaced repetition: decks of flashcards scheduled by SM-2, with a daily streak. */
export function Cards() {
  const { t, ai, fail, toast } = useApp();
  const saved = useSaved();
  const q = useApi<{ decks: Deck[]; streak: { current: number; longest: number } }>('/learn/decks');
  const mats = useApi<{ id: string; title: string }[]>('/learn/materials');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false), [making, setMaking] = useState('');
  const [study, setStudy] = useState<Deck | null>(null);
  const [share, setShare] = useState<Deck | null>(null);

  const create = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try { await api('POST', '/learn/decks', { title: title.trim() }); setTitle(''); await q.load(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };
  const generate = async (materialId: string, mtitle: string) => {
    setBusy(true); setMaking(materialId);
    try { await api('POST', '/learn/decks/generate', { material_id: materialId, title: mtitle.slice(0, 120) }); await q.load(); }
    catch (e) { fail(e); } finally { setBusy(false); setMaking(''); }
  };
  const del = async (id: string) => { try { await api('DELETE', `/learn/decks/${id}`); await q.load(); } catch (e) { fail(e); } };
  const keepOffline = async (dk: Deck) => {
    if (saved.has('deck', dk.id)) { await removeOffline('deck', dk.id); saved.refresh(); return; }
    try { const cards = await api<DueCard[]>('GET', `/learn/decks/${dk.id}/due`); await saveOffline('deck', dk.id, dk.title, { title: dk.title, cards }); saved.refresh(); toast(t('offline_saved')); }
    catch (e) { fail(e); }
  };

  return <Load q={q}>{(d) => <>
    <div className="top"><h1>{t('cards_title')}</h1>{d.streak.current > 0 && <span className="chip"><Flame size={16} /> {t('cards_streak')}: {d.streak.current}</span>}</div>
    <div className="pad stack">
      <p className="mute">{t('cards_hint')}</p>
      <div className="row" style={{ gap: '.5rem' }}>
        <input className="grow" placeholder={t('cards_new')} aria-label={t('cards_new')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn slim" disabled={busy || !title.trim()} onClick={create}><Plus size={16} />{t('cards_new')}</button>
      </div>
      {ai && mats.data?.length ? <details><summary>{t('cards_generate')}</summary>
        <ul className="items">{mats.data.map((m) => <li key={m.id}><div className="row grow" style={{ gap: '.5rem', alignItems: 'center' }}><span className="grow">{m.title}</span><button className="btn slim" disabled={busy} aria-busy={making === m.id} onClick={() => generate(m.id, m.title)}>{t('cards_generate')}</button></div></li>)}</ul>
      </details> : null}
      {d.decks.length ? <ul className="items">{d.decks.map((dk) => <li key={dk.id}><div className="row grow" style={{ gap: '.5rem', alignItems: 'center' }}>
        <span className="grow">{dk.title}<br /><span className="small mute">{dk.cards} · {dk.due} {t('cards_due')}</span></span>
        <button className="btn slim" disabled={!dk.cards} onClick={() => setStudy(dk)}><GraduationCap size={16} />{t('cards_study')}</button>
        <button className={`icon${saved.has('deck', dk.id) ? ' on' : ''}`} disabled={!dk.cards} aria-pressed={saved.has('deck', dk.id)} aria-label={t('save_offline')} title={t('save_offline')} onClick={() => keepOffline(dk)}>{saved.has('deck', dk.id) ? <Check size={18} /> : <Download size={18} />}</button>
        <button className="icon" aria-label={t('cards_share')} title={t('cards_share')} onClick={() => setShare(dk)}><Share2 size={18} /></button>
        <button className="icon" aria-label={t('delete')} title={t('delete')} onClick={() => del(dk.id)}><Trash2 size={18} /></button>
      </div></li>)}</ul> : <p className="mute">{t('cards_empty')}</p>}
    </div>
    {study && <StudyDialog deck={study} onClose={() => { setStudy(null); q.load(); }} />}
    {share && <ShareDialog deck={share} onClose={() => setShare(null)} />}
  </>}</Load>;
}

function StudyDialog({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const { t, fail } = useApp();
  const cards = useApi<DueCard[]>(`/learn/decks/${deck.id}/due`);
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const grade = async (g: number, cardId: string) => {
    try { await api('POST', `/learn/cards/${cardId}/review`, { grade: g }); setShow(false); setI(i + 1); }
    catch (e) { fail(e); }
  };
  return <Dialog title={deck.title} onClose={onClose}>
    <Load q={cards}>{(list) => {
      if (!list.length || i >= list.length) return <p className="pad">{t('cards_done')}</p>;
      const c = list[i];
      return <div className="stack pad" style={{ gap: '1rem' }}>
        <div className="note" style={{ minHeight: '5rem' }}><strong>{c.front}</strong>{show && <p style={{ marginTop: '.6rem' }}>{c.back}</p>}</div>
        {!show
          ? <button className="btn main" onClick={() => setShow(true)}>{t('cards_reveal')}</button>
          : <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>
            <button className="btn slim" onClick={() => grade(1, c.id)}>{t('grade_again')}</button>
            <button className="btn slim" onClick={() => grade(3, c.id)}>{t('grade_hard')}</button>
            <button className="btn slim" onClick={() => grade(4, c.id)}>{t('grade_good')}</button>
            <button className="btn slim" onClick={() => grade(5, c.id)}>{t('grade_easy')}</button>
          </div>}
        <p className="small mute">{i + 1} / {list.length}</p>
      </div>;
    }}</Load>
  </Dialog>;
}

function ShareDialog({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const { t, fail, toast } = useApp();
  const q = useApi<Community[]>('/communities');
  const share = async (slug: string) => {
    try { await api('POST', `/learn/decks/${deck.id}/share`, { slug }); toast(t('cards_shared')); onClose(); }
    catch (e) { fail(e); }
  };
  return <Dialog title={t('cards_share')} onClose={onClose}>
    <Load q={q}>{(list) => {
      const mine = list.filter((c) => c.my_role && c.my_role !== 'pending');
      return mine.length
        ? <ul className="items">{mine.map((c) => <li key={c.slug}><div className="row grow" style={{ gap: '.5rem', alignItems: 'center' }}><span className="grow">{c.name}</span><button className="btn slim" onClick={() => share(c.slug)}>{t('cards_share')}</button></div></li>)}</ul>
        : <p className="pad mute">{t('cards_empty')}</p>;
    }}</Load>
  </Dialog>;
}
