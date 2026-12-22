import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/session';
import { Admin as V } from '@/views/staff';
export default async function Page() { const role = (await currentUser())?.role ?? 'user'; if (role !== 'admin') notFound(); return <V />; }
