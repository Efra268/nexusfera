/** In-process events between modules. Handlers run after the caller's work and can never break it. */
type Events = {
  'post.created': { postId: string; text: string };
  'content.flagged': { kind: 'post' | 'comment' | 'message'; id: string; userId: string; text: string; flags: string[]; priority: number };
  'community.saved': { id: string; text: string };
  'material.saved': { id: string; text: string };
};
/** Work the person does not wait for. Hosts that freeze between requests replace `run` to keep it alive. A failure is logged, never left unhandled. */
export const background = { run: (work: Promise<unknown>): void => { work.catch((err) => console.error('[background]', err)); } };
type Handler<K extends keyof Events> = (e: Events[K]) => Promise<void> | void;
const handlers: { [K in keyof Events]?: Handler<K>[] } = {};
export function on<K extends keyof Events>(name: K, h: Handler<K>) { ((handlers[name] ??= []) as Handler<K>[]).push(h); }
export async function emit<K extends keyof Events>(name: K, e: Events[K]) {
  for (const h of (handlers[name] ?? []) as Handler<K>[]) {
    try { await h(e); } catch (err) { console.error(`[event ${name}]`, err); }
  }
}
