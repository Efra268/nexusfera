'use client';
import dynamic from 'next/dynamic';
// Load the heavy study view (schedule, notes, flashcards, focus) only in the browser, after first paint.
const V = dynamic(() => import('@/views/study').then((m) => m.Study), { ssr: false, loading: () => <div className="pad mute small">…</div> });
export default function Page() { return <V />; }
