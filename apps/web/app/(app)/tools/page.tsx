'use client';
import dynamic from 'next/dynamic';
// Load the heavy tools view (periodic table, converter, divisas, citations) only in the browser.
const V = dynamic(() => import('@/views/tools').then((m) => m.Tools), { ssr: false, loading: () => <div className="pad mute small">…</div> });
export default function Page() { return <V />; }
