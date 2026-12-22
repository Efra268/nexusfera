import { Community as V } from '@/views/social';
export default async function Page({ params }: { params: Promise<{ v: string }> }) { return <V slug={decodeURIComponent((await params).v)} />; }
