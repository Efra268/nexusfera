'use client';
import { useEffect, useRef } from 'react';
import type { Post } from '@nexusfera/modules/social-network/posts';
import { api } from '@/lib/client';
import { PostView } from './Post';

/** Reading time per post, sent in small batches. It only feeds this person's own recommendations. */
function useSignals(root: React.RefObject<HTMLDivElement | null>, count: number) {
  const seen = useRef(new Map<string, number>()), since = useRef(new Map<string, number>()), obs = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    const settle = (id: string) => { const t = since.current.get(id); if (t) { seen.current.set(id, (seen.current.get(id) ?? 0) + Date.now() - t); since.current.delete(id); } };
    const flush = () => {
      for (const id of [...since.current.keys()]) { settle(id); if (!document.hidden) since.current.set(id, Date.now()); }
      const items = [...seen.current].filter(([, ms]) => ms > 1200).map(([id, ms]) => ({ id, ms: Math.min(Math.round(ms), 600_000) })).slice(0, 100);
      seen.current.clear();
      if (items.length) fetch('/api/feed/signals', { method: 'POST', keepalive: true, body: JSON.stringify({ items }) }).catch(() => {});
    };
    obs.current = new IntersectionObserver((es) => es.forEach((e) => { const id = (e.target as HTMLElement).dataset.post!; if (e.isIntersecting && !document.hidden) since.current.set(id, Date.now()); else settle(id); }), { threshold: .6 });
    const hide = () => { if (document.hidden) flush(); };
    document.addEventListener('visibilitychange', hide);
    return () => { flush(); document.removeEventListener('visibilitychange', hide); obs.current?.disconnect(); };
  }, []);
  useEffect(() => { root.current?.querySelectorAll('[data-post]').forEach((el) => obs.current?.observe(el)); }, [count, root]);
}
export function PostList({ posts, set }: { posts: Post[]; set(f: (x: Post[]) => Post[]): void }) {
  const root = useRef<HTMLDivElement>(null);
  useSignals(root, posts.length);
  return <div ref={root}>{posts.map((p) => <PostView key={p.id} post={p} onChange={(n) => set((x) => x.map((y) => (y.id === p.id ? n : y)))} onRemove={() => set((x) => x.filter((y) => y.id !== p.id))} />)}</div>;
}
