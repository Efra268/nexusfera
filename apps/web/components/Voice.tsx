'use client';
import { Mic, Square } from 'lucide-react';
import { useRef, useState } from 'react';
import { uploadAudio, useApp } from '@/lib/client';

const MAX_SECONDS = 300;

/** Record a voice note from the microphone and upload it. Calls onDone with the stored media. */
export function RecordButton({ onDone, disabled }: { onDone: (m: { id: string; kind: 'audio' }) => void; disabled?: boolean }) {
  const { t, fail, toast } = useApp();
  const [state, setState] = useState<'idle' | 'rec' | 'up'>('idle');
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = () => { if (rec.current?.state === 'recording') rec.current.stop(); };

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timer.current) clearInterval(timer.current);
        setSecs(0);
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        if (!blob.size) { setState('idle'); return; }
        setState('up');
        try { onDone(await uploadAudio(blob)); } catch (e) { fail(e); } finally { setState('idle'); }
      };
      rec.current = mr;
      mr.start();
      setState('rec');
      setSecs(0);
      timer.current = setInterval(() => setSecs((s) => { if (s + 1 >= MAX_SECONDS) stop(); return s + 1; }), 1000);
    } catch { toast(t('mic_denied')); setState('idle'); }
  };

  if (state === 'up') return <button type="button" className="icon" disabled aria-busy aria-label={t('voice_note')}><Mic size={21} /></button>;
  if (state === 'rec') return <button type="button" className="icon" style={{ color: 'var(--danger)' }} aria-label={t('stop_rec')} title={`${t('recording')} ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`} onClick={stop}><Square size={19} /></button>;
  return <button type="button" className="icon" disabled={disabled} aria-label={t('record_voice')} title={t('record_voice')} onClick={start}><Mic size={21} /></button>;
}

/** Play a voice note, with its auto-generated subtitles when available. */
export function AudioNote({ id, transcript }: { id: string; transcript?: string | null }) {
  const { t } = useApp();
  return <div className="voice stack" style={{ gap: '.35rem' }}>
    <audio controls preload="metadata" src={`/api/media/${id}`} style={{ maxWidth: '100%' }} />
    {transcript ? <details className="small"><summary>{t('subtitles')}</summary><p className="mute" style={{ whiteSpace: 'pre-wrap' }}>{transcript}</p></details> : null}
  </div>;
}
