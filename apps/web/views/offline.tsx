'use client';
import { BookText, GraduationCap, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Dialog, Empty } from '@/components/ui';
import { useApp } from '@/lib/client';
import { flushQueue, listOffline, queueCount, removeOffline, sendOrQueue, useOnline, type SavedItem } from '@/lib/offline';

type DueCard = { id: string; front: string; back: string };
type DeckData = { title: string; cards: DueCard[] };
type NoteData = { title: string; body: string };
type GuideData = { title: string; overview: string; points: { point: string; detail: string; extra?: string }[] };

/** Everything the user kept for offline use: flashcard decks, notes and study guides, all read from the device, plus the sync status of changes made offline. */
export function Offline() {
  const { t, toast } = useApp();
  const online = useOnline();
  const [items, setItems] = useState<SavedItem[]>([]);
  const [pending, setPending] = useState(0);
  const [deck, setDeck] = useState<SavedItem<DeckData> | null>(null);
  const [note, setNote] = useState<SavedItem<NoteData> | null>(null);
  const [guide, setGuide] = useState<SavedItem<GuideData> | null>(null);

  const refresh = useCallback(() => { listOffline().then(setItems).catch(() => {}); queueCount().then(setPending).catch(() => {}); }, []);
  useEffect(() => { refresh(); const on = () => refresh(); window.addEventListener('nx-offline-synced', on); return () => window.removeEventListener('nx-offline-synced', on); }, [refresh]);

  const sync = async () => { const n = await flushQueue(); if (n > 0) toast(t('offline_synced')); refresh(); };
  const drop = async (it: SavedItem) => { await removeOffline(it.kind, it.id); refresh(); };

  const decks = items.filter((x) => x.kind === 'deck');
  const notes = items.filter((x) => x.kind === 'note');
  const guides = items.filter((x) => x.kind === 'guide');

  return <>
    <div className="pad" style={{ paddingBottom: '.4rem' }}><h1>{t('offline_title')}</h1></div>
    <div className="pad stack" style={{ gap: '1rem' }}>
      <p className="note small"><WifiOff size={14} /> {online ? t('offline_help_online') : t('offline_help_off')}</p>
      {pending > 0 && <div className="inner row" style={{ alignItems: 'center', gap: '.6rem' }}>
        <span className="grow small">{t('offline_pending')}: <strong>{pending}</strong></span>
        <button className="btn slim" disabled={!online} onClick={sync}><RefreshCw size={14} /> {t('offline_sync')}</button>
      </div>}

      {decks.length > 0 && <section className="stack" style={{ gap: '.4rem' }}><h3 className="small mute">{t('offline_decks')}</h3>
        <ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.4rem' }}>{decks.map((d) => <li key={d.key} className="row" style={{ gap: '.5rem', alignItems: 'center' }}>
          <span className="grow">{d.title}<br /><span className="small mute">{d.data.cards?.length ?? 0} {t('cards_due')}</span></span>
          <button className="btn slim" disabled={!d.data.cards?.length} onClick={() => setDeck(d)}><GraduationCap size={16} /> {t('cards_study')}</button>
          <button className="icon bad" aria-label={t('delete')} onClick={() => drop(d)}><Trash2 size={16} /></button>
        </li>)}</ul></section>}

      {notes.length > 0 && <section className="stack" style={{ gap: '.4rem' }}><h3 className="small mute">{t('offline_notes')}</h3>
        <ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.4rem' }}>{notes.map((n) => <li key={n.key} className="row" style={{ gap: '.5rem', alignItems: 'center' }}>
          <button className="grow" style={{ textAlign: 'start', background: 'none', border: 0, cursor: 'pointer', color: 'inherit' }} onClick={() => setNote(n)}><BookText size={14} /> {n.title || t('note_untitled')}</button>
          <button className="icon bad" aria-label={t('delete')} onClick={() => drop(n)}><Trash2 size={16} /></button>
        </li>)}</ul></section>}

      {guides.length > 0 && <section className="stack" style={{ gap: '.4rem' }}><h3 className="small mute">{t('offline_guides')}</h3>
        <ul className="items" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.4rem' }}>{guides.map((g) => <li key={g.key} className="row" style={{ gap: '.5rem', alignItems: 'center' }}>
          <button className="grow" style={{ textAlign: 'start', background: 'none', border: 0, cursor: 'pointer', color: 'inherit' }} onClick={() => setGuide(g)}>📘 {g.title}</button>
          <button className="icon bad" aria-label={t('delete')} onClick={() => drop(g)}><Trash2 size={16} /></button>
        </li>)}</ul></section>}

      {!items.length && <Empty><WifiOff size={32} />{t('offline_empty')}</Empty>}
    </div>

    {deck && <OfflineStudy deck={deck.data} onClose={() => setDeck(null)} />}
    {note && <Dialog title={note.data.title || t('note_untitled')} onClose={() => setNote(null)}><p className="pad" style={{ whiteSpace: 'pre-wrap' }}>{note.data.body}</p></Dialog>}
    {guide && <Dialog title={guide.data.title} onClose={() => setGuide(null)}><div className="pad stack" style={{ gap: '.8rem' }}>
      {guide.data.overview && <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{guide.data.overview}</p>}
      <ol className="stack" style={{ paddingInlineStart: '1.2rem', gap: '.8rem' }}>{guide.data.points.map((p, i) => <li key={i}><strong>{p.point}</strong><br />{p.detail}{p.extra ? `\n\n${p.extra}` : ''}</li>)}</ol>
    </div></Dialog>}
  </>;
}

/** Study a saved deck without a connection: each grade is sent if online, or queued to sync later. */
function OfflineStudy({ deck, onClose }: { deck: DeckData; onClose: () => void }) {
  const { t, fail } = useApp();
  const [i, setI] = useState(0), [show, setShow] = useState(false);
  const grade = async (g: number, cardId: string) => { try { await sendOrQueue('POST', `/learn/cards/${cardId}/review`, { grade: g, at: new Date().toISOString() }); } catch (e) { fail(e); } setShow(false); setI(i + 1); };
  const list = deck.cards ?? [];
  return <Dialog title={deck.title} onClose={onClose}>
    {!list.length || i >= list.length ? <p className="pad">{t('cards_done')}</p> : <div className="stack pad" style={{ gap: '1rem' }}>
      <div className="note" style={{ minHeight: '5rem' }}><strong>{list[i].front}</strong>{show && <p style={{ marginTop: '.6rem' }}>{list[i].back}</p>}</div>
      {!show ? <button className="btn main" onClick={() => setShow(true)}>{t('cards_reveal')}</button>
        : <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>
          <button className="btn slim" onClick={() => grade(1, list[i].id)}>{t('grade_again')}</button>
          <button className="btn slim" onClick={() => grade(3, list[i].id)}>{t('grade_hard')}</button>
          <button className="btn slim" onClick={() => grade(4, list[i].id)}>{t('grade_good')}</button>
          <button className="btn slim" onClick={() => grade(5, list[i].id)}>{t('grade_easy')}</button>
        </div>}
      <p className="small mute">{i + 1} / {list.length}</p>
    </div>}
  </Dialog>;
}
