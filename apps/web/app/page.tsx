import { redirect } from 'next/navigation';
import { currentUser, visitorLocale } from '@/lib/session';
import { Landing } from '@/views/landing';
export default async function Page() { if (await currentUser()) redirect('/home'); return <Landing locale={await visitorLocale()} />; }
