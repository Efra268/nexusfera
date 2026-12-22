import { PostPage as V } from '@/views/feed';
export default async function Page({ params }: { params: Promise<{ v: string }> }) { return <V id={decodeURIComponent((await params).v)} />; }
