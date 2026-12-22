import { Profile as V } from '@/views/social';
export default async function Page({ params }: { params: Promise<{ v: string }> }) { return <V handle={decodeURIComponent((await params).v)} />; }
