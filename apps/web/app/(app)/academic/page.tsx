'use client';
import dynamic from 'next/dynamic';
// Asistencia académica (reports, exam drills, labs, tutor). Loaded in the browser after first paint.
const V = dynamic(() => import('@/views/academic').then((m) => m.AcademicHelp), { ssr: false, loading: () => <div className="pad mute small">…</div> });
export default function Page() { return <V />; }
