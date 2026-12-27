'use client';
import dynamic from 'next/dynamic';
// The Plus upgrade page (buy / manage the Stripe subscription). Browser-only, like the other app views.
const V = dynamic(() => import('@/views/premium').then((m) => m.Premium), { ssr: false, loading: () => <div className="pad mute small">…</div> });
export default function Page() { return <V />; }
