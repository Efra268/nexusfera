import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/session';
import { Moderation as V } from '@/views/staff';
export default async function Page() { const role = (await currentUser())?.role ?? 'user'; if (role === 'user') notFound(); return <V />; }
