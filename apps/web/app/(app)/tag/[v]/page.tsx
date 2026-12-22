import { Posts } from '@/views/feed';
export default async function Page({ params }: { params: Promise<{ v: string }> }) { const v = decodeURIComponent((await params).v); return <Posts path={`/tags/${encodeURIComponent(v)}`} title={`#${v}`} empty="no_results" />; }
