'use client';
import { memo, useCallback, useEffect, useRef } from 'react';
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
/** One post with callbacks that never change identity, so React can skip the ones that did not change. */
const Item = memo(function Item({ post, set }: { post: Post; set: React.RefObject<(f: (x: Post[]) => Post[]) => void> }) {
  const change = useCallback((n: Post) => set.current!((x) => x.map((y) => (y.id === post.id ? n : y))), [post.id, set]);
  const remove = useCallback(() => set.current!((x) => x.filter((y) => y.id !== post.id)), [post.id, set]);
  return <PostView post={post} onChange={change} onRemove={remove} />;
});
export function PostList({ posts, set }: { posts: Post[]; set(f: (x: Post[]) => Post[]): void }) {
  const root = useRef<HTMLDivElement>(null), latest = useRef(set);
  latest.current = set;
  useSignals(root, posts.length);
  return <div ref={root}>{posts.map((p) => <Item key={p.id} post={p} set={latest} />)}</div>;
}
