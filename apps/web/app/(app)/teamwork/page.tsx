'use client';
import dynamic from 'next/dynamic';
// Trabajos en equipo: pick a community or group chat, then plan and share out the assignment there.
const V = dynamic(() => import('@/views/teamwork').then((m) => m.TeamworkHome), { ssr: false, loading: () => <div className="pad mute small">…</div> });
export default function Page() { return <V />; }
