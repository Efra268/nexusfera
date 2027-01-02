import { z } from 'zod';
import { AGENT_IDS, type AgentId } from '@nexusfera/agents/registry';
import { TOPICS } from '@nexusfera/core/lexicon';
import { aiAvailable } from '@nexusfera/core/model-router/config';
import { AiUnavailable } from '@nexusfera/core/model-router/router';
import { one, engine } from '@nexusfera/database/client';
import { AppError, rateLimit } from '@nexusfera/security/guard';
import { background } from '@nexusfera/core/event-system/bus';
import { drainJobs } from '@nexusfera/core/jobs/queue';
import { captureError } from '@nexusfera/core/observe/log';
import { seedRecurringJobs } from '../jobs/handlers';
import * as admin from '../admin/admin';
import * as feedback from '../feedback/feedback';
import { maintainSometimes } from '../autopilot/autopilot';
import * as ai from '../ai/assistant';
import * as auth from '../auth/auth';
import * as com from '../communities/communities';
import * as qa from '../communities/qa';
import * as edu from '../education/education';
import * as academic from '../education/academic';
import * as teamwork from '../education/teamwork';
import * as materials from '../education/materials';
import * as flash from '../education/flashcards';
import * as study from '../education/productivity';
import * as studyTools from '../education/tools';
import * as citeDetect from '../education/cite-detect';
import * as fx from '../education/fx';
import { embed } from '@nexusfera/integrations/embeddings';
import * as plus from '../plus/plus';
import * as billing from '../plus/billing';
import * as msg from '../messaging/messaging';
import * as push from '../notifications/push';
import { LIMITS, PART, saveAudio, saveMedia, savePart, serveMedia } from '../multimedia/media';
import * as news from '../news/news';
import { isCountry, isRegion } from '@nexusfera/core/countries';
import * as safety from '../safety/safety';
import * as season from '../season/season';
import * as stories from '../social-network/stories';
import * as feed from '../social-network/feed';
import { badges, listNotifications } from '../social-network/notifications';
import * as people from '../social-network/people';
import * as stickers from '../social-network/stickers';
import * as posts from '../social-network/posts';
import * as ver from '../verification/verification';

type Ctx<B> = { me: auth.Me; body: B; p: Record<string, string>; query: URLSearchParams; req: Request; token: string; ip: string };
type Access = 'public' | 'restricted' | 'user' | 'moderator' | 'admin'; // restricted = also open to suspended accounts
type Route = { method: string; path: string; access: Access; schema?: z.ZodType; about: string; run: (c: Ctx<any>) => Promise<unknown> };
export const ROUTES: Route[] = [];
function route<S extends z.ZodType = z.ZodType<undefined>>(def: string, access: Access, about: string, schema: S | null, run: (c: Ctx<z.infer<S>>) => Promise<unknown>) {
  const [method, path] = def.split(' ');
  ROUTES.push({ method, path, access, about, schema: schema ?? undefined, run });
}
const id = z.uuid();
const line = (max: number, min = 0) => z.string().trim().min(min).max(max);
const topic = z.enum(TOPICS);
const locale = z.enum(['es', 'en', 'fr', 'pt', 'it', 'de', 'ru', 'ar']);
const password = z.string().min(10).max(200);
const handle = z.string().toLowerCase().regex(/^[a-z0-9_]{3,24}$/);
const pct = z.number().int().min(0).max(100);
const secure = () => (process.env.APP_URL ?? '').startsWith('https://');
export const COOKIE = 'nx_session';
// A device can hold several valid session tokens at once (account switching). nx_session is the active
// one; nx_accounts lists all of them, '.'-joined (base64url tokens never contain a dot). Both HttpOnly.
const ACCOUNTS = 'nx_accounts', MAX_ACCOUNTS = 6, MAXAGE = () => auth.SESSION_DAYS * 86400;
const cookie = (v: string, age: number) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure() ? '; Secure' : ''}`;
const accountsCookie = (tokens: string[], age: number) => `${ACCOUNTS}=${[...new Set(tokens)].slice(0, MAX_ACCOUNTS).join('.')}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure() ? '; Secure' : ''}`;
export const readAccounts = (cookies: string | null) => (cookies?.match(new RegExp(`(?:^|;\\s*)${ACCOUNTS}=([^;]+)`))?.[1] ?? '').split('.').filter(Boolean);
const deviceTokens = (c: { req: Request; token: string }) => { const t = readAccounts(c.req.headers.get('cookie')); return t.includes(c.token) ? t : [c.token, ...t]; };
const authJson = (token: string, tokens: string[], body: unknown = { ok: true }) => {
  const h = new Headers({ 'content-type': 'application/json' });
  h.append('set-cookie', cookie(token, MAXAGE())); h.append('set-cookie', accountsCookie(tokens, MAXAGE()));
  return new Response(JSON.stringify(body), { headers: h });
};
const clearAuth = (body: unknown = { ok: true }) => {
  const h = new Headers({ 'content-type': 'application/json' });
  h.append('set-cookie', cookie('', 0)); h.append('set-cookie', accountsCookie([], 0));
  return new Response(JSON.stringify(body), { headers: h });
};
const withCookie = (token: string) => authJson(token, [token]);
const ua = (r: Request) => r.headers.get('user-agent') ?? '';

// Accounts
route('POST /auth/signup', 'public', 'Create an account and sign in', z.object({ email: z.email().max(200), password, name: line(60, 1), handle, birthdate: z.iso.date(), country: z.string().refine(isCountry, 'bad_country'), locale, interests: z.array(topic).max(15), timezone: z.string().max(60).optional(), terms: z.literal(true) }), async (c) => withCookie(await auth.signup(c.body, ua(c.req), c.ip)));
route('POST /auth/login', 'public', 'Sign in', z.object({ email: z.string().max(200), password: z.string().max(200) }), async (c) => withCookie(await auth.login(c.body.email, c.body.password, ua(c.req), c.ip)));
route('POST /auth/forgot', 'public', 'Email a one-time password-reset code. email, locale', z.object({ email: z.email().max(200), locale: locale.optional() }), (c) => auth.requestReset(c.body.email, c.ip, c.body.locale ?? 'es'));
route('POST /auth/reset', 'public', 'Set a new password with the emailed code. email, code, password', z.object({ email: z.email().max(200), code: z.string().length(6), password }), async (c) => withCookie(await auth.resetPassword(c.body.email, c.body.code, c.body.password, ua(c.req), c.ip)));
route('POST /auth/logout', 'restricted', 'Sign out of the active account; drop to another on this device if there is one', null, async (c) => {
  await auth.logout(c.token);
  const rest = await auth.accountsFor(readAccounts(c.req.headers.get('cookie')).filter((t) => t !== c.token));
  return rest.length ? authJson(rest[0].token, rest.map((a) => a.token), { ok: true, switched: rest[0].id }) : clearAuth();
});
route('GET /auth/accounts', 'user', 'Accounts signed in on this device, active one marked', null, async (c) => {
  const list = await auth.accountsFor(deviceTokens(c));
  const body = { accounts: list.map((a) => ({ id: a.id, handle: a.handle, name: a.name, avatar_id: a.avatar_id, verified: a.verified, active: a.token === c.token })) };
  return authJson(c.token, list.map((a) => a.token), body); // persist the pruned list, keeping the current account active
});
route('POST /auth/accounts/add', 'user', 'Sign in to another account on this device without leaving this one', z.object({ email: z.string().max(200), password: z.string().max(200) }), async (c) => {
  const valid = await auth.accountsFor(deviceTokens(c));
  if (valid.length >= MAX_ACCOUNTS) throw new AppError(409, 'max_accounts');
  const token = await auth.login(c.body.email, c.body.password, ua(c.req), c.ip);
  const list = await auth.accountsFor([...valid.map((a) => a.token), token]);
  return authJson(token, list.map((a) => a.token));
});
route('POST /auth/switch', 'user', 'Switch the active account to another one on this device', z.object({ id }), async (c) => {
  const list = await auth.accountsFor(deviceTokens(c));
  const target = list.find((a) => a.id === c.body.id);
  if (!target) throw new AppError(404, 'not_found');
  return authJson(target.token, list.map((a) => a.token), { ok: true, switched: target.id });
});
route('POST /auth/accounts/remove', 'user', 'Remove an account from this device and sign it out', z.object({ id }), async (c) => {
  const list = await auth.accountsFor(deviceTokens(c));
  const target = list.find((a) => a.id === c.body.id);
  if (!target) throw new AppError(404, 'not_found');
  await auth.logout(target.token);
  const rest = list.filter((a) => a.id !== c.body.id);
  if (target.token !== c.token) return authJson(c.token, rest.map((a) => a.token));
  return rest.length ? authJson(rest[0].token, rest.map((a) => a.token), { ok: true, switched: rest[0].id }) : clearAuth({ ok: true, switched: null });
});
route('GET /me', 'restricted', 'Own profile, unread counts and AI availability', null, async (c) => { background.run(maintainSometimes()); background.run(drainJobs({ budget: 5 }).catch((e) => console.error('[jobs]', e.message))); return { me: c.me, badges: await badges(c.me.id), ai: await aiAvailable() }; });
route('PATCH /me', 'user', 'Edit own profile and privacy', z.object({ name: line(60, 1), bio: line(300), country: z.string().refine((c) => c === '' || isCountry(c), 'bad_country'), occupation: line(80), university: line(120), locale, interests: z.array(topic).max(15), show_presence: z.boolean(), read_receipts: z.boolean(), private: z.boolean(), followers_public: z.boolean(), following_public: z.boolean(), timezone: z.string().max(60), frame: z.string().max(20), avatar_id: id.nullable(), cover_id: z.union([id, z.string().regex(/^preset:[a-z]{1,40}$/)]).nullable() }).partial(), (c) => people.updateProfile(c.me, c.body));
route('GET /season/greeting', 'user', 'A personalised season greeting (a gift; no AI quota spent)', null, (c) => season.greeting(c.me));
route('POST /season/claim', 'user', 'Claim a season gift: a commemorative badge plus the festive frame and cover', z.object({ season: z.string().max(20) }), (c) => season.claim(c.me, c.body.season));
route('POST /stories', 'user', 'Share a story (image or video). audience: public|followers|close|select; allow lists the chosen viewers for select', z.object({ media_id: id, audience: z.enum(['public', 'followers', 'close', 'select']).default('public'), allow: z.array(id).max(200).default([]) }), (c) => stories.createStory(c.me, { mediaId: c.body.media_id, audience: c.body.audience, allow: c.body.allow }));
route('GET /stories', 'user', 'Story trays (authors with active stories I may see)', null, (c) => stories.trays(c.me));
route('GET /stories/user/:id', 'user', 'Active stories of one user', null, (c) => stories.userStories(c.me, c.p.id));
route('POST /stories/:id/view', 'user', 'Mark a story as seen', null, (c) => stories.view(c.me, c.p.id));
route('GET /stories/:id/viewers', 'user', 'Who viewed my story (owner only), with the count', null, (c) => stories.viewers(c.me, c.p.id));
route('DELETE /stories/:id', 'user', 'Delete my story', null, (c) => stories.remove(c.me, c.p.id));
route('POST /me/password', 'user', 'Change password and sign out other devices', z.object({ current: z.string().max(200), next: password }), (c) => auth.changePassword(c.me, c.body.current, c.body.next, c.token));
route('POST /me/delete', 'restricted', 'Delete the account and everything in it', z.object({ password: z.string().max(200) }), (c) => auth.deleteAccount(c.me, c.body.password));
route('GET /me/export', 'restricted', 'Download own data', null, async (c) => new Response(JSON.stringify(await auth.exportData(c.me), null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="nexusfera-data.json"' } }));
route('GET /me/standing', 'restricted', 'Moderation decisions about me and my appeals', null, (c) => safety.myStanding(c.me));
route('POST /me/appeals', 'restricted', 'Appeal a decision', z.object({ body: line(2000, 10) }), (c) => safety.appeal(c.me, c.body.body));
const claim = z.object({ kind: z.enum(ver.KINDS), topic: topic.nullish(), title: line(80, 2) });
route('GET /me/verification', 'user', 'My badge and my last request', null, (c) => ver.myVerification(c.me));
route('POST /me/verification', 'user', 'Ask for a badge. proof: links or explanation, seen only by administrators', claim.extend({ proof: line(2000, 20) }), (c) => ver.requestVerification(c.me, c.body));
route('GET /notifications', 'user', 'Notifications; marks them as read', null, (c) => listNotifications(c.me.id));
route('GET /me/push', 'user', 'Web Push status: VAPID public key, whether this account has a subscription, and alert prefs', null, async (c) => ({ vapidKey: await push.vapidPublicKey(), subscribed: await push.hasSubscription(c.me.id), prefs: await push.getPrefs(c.me.id) }));
route('PUT /me/push', 'user', 'Subscribe this device to Web Push', z.object({ endpoint: z.string().max(2000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(200) }) }), async (c) => { await push.subscribe(c.me.id, c.body, c.req.headers.get('user-agent')?.slice(0, 200) ?? null); return { ok: true }; });
route('DELETE /me/push', 'user', 'Unsubscribe this device from Web Push', z.object({ endpoint: z.string().max(2000) }), async (c) => { await push.unsubscribe(c.me.id, c.body.endpoint); return { ok: true }; });
route('PUT /me/push/prefs', 'user', 'Update Web Push alert preferences', z.object({ enabled: z.boolean().optional(), social: z.boolean().optional(), messages: z.boolean().optional(), study: z.boolean().optional() }), (c) => push.setPrefs(c.me.id, c.body));

// Feed and posts
route('GET /feed', 'user', 'Feed. mode=for-you|following|latest|discover, topic (only with latest), kind=video|text, focus=all|learn|debate (home selector), cursor', null, (c) => feed.feed(c.me, z.enum(['for-you', 'following', 'latest', 'discover']).catch('for-you').parse(c.query.get('mode')), c.query.get('cursor') ?? undefined, topic.optional().catch(undefined).parse(c.query.get('topic') ?? undefined), z.enum(['video', 'text']).optional().catch(undefined).parse(c.query.get('kind') ?? undefined), z.enum(['all', 'learn', 'debate']).catch('all').parse(c.query.get('focus'))));
route('GET /feed/preferences', 'user', 'Recommendation settings', null, (c) => feed.getPrefs(c.me.id));
route('PUT /feed/preferences', 'user', 'Change recommendation settings', z.object({ personalized: z.boolean(), diversity: pct, freshness: pct, learning: pct, muted_topics: z.array(topic).max(15) }), (c) => feed.setPrefs(c.me.id, c.body));
route('POST /feed/signals', 'user', 'Reading activity used to rank the feed', z.object({ items: z.array(z.object({ id, ms: z.number().int().min(0).max(3_600_000) })).max(100) }), (c) => feed.recordSignals(c.me.id, c.body.items));
route('GET /sidebar', 'user', 'Trending tags and people to follow', null, async (c) => ({ trending: await feed.trending(c.me.id), people: await people.suggestions(c.me) }));
route('GET /search', 'user', 'Search posts, people and communities. q', null, async (c) => { const t = (c.query.get('q') ?? '').trim().slice(0, 100); return t.length < 2 ? { posts: [], people: [], communities: [] } : feed.search(c.me.id, t, await embed(t)); });
route('GET /tags/:tag', 'user', 'Posts with a hashtag', null, (c) => feed.postsByTag(c.me.id, c.p.tag.toLowerCase()));
route('GET /saved', 'user', 'Saved posts', null, (c) => feed.savedPosts(c.me.id));
route('GET /videos', 'user', 'Ranked video feed. mode, cursor', null, (c) => feed.feed(c.me, z.enum(['for-you', 'following', 'latest', 'discover']).catch('for-you').parse(c.query.get('mode')), c.query.get('cursor') ?? undefined, undefined, 'video'));
route('POST /posts', 'user', 'Publish, quote or repost', z.object({ body: line(5000).default(''), topic: topic.optional(), media: z.array(id).max(4).default([]), poll: z.array(line(80, 1)).max(6).refine((p) => p.length !== 1, 'at least two options').default([]), communitySlug: line(40).optional(), repostOf: id.optional(), audience: z.enum(['public', 'close']).optional(), scheduledAt: z.iso.datetime({ offset: true }).optional(), kind: z.enum(['post', 'question']).optional() }), (c) => posts.createPost(c.me, c.body));
route('GET /posts/:id', 'user', 'One post with comments', null, async (c) => ({ post: await posts.getPost(c.me.id, c.p.id), comments: await posts.listComments(c.me.id, c.p.id) }));
route('GET /posts/:id/context', 'user', 'Cached ethical-context note for a debate/news post, or null', null, async (c) => ({ note: await ai.getContextNote(c.me, c.p.id) }));
route('POST /posts/:id/context', 'user', 'Generate (if missing) and return the ethical-context note; spends AI quota on a cache miss', null, async (c) => ({ note: await ai.makeContextNote(c.me, c.p.id) }));
route('PATCH /posts/:id', 'user', 'Edit the text of own post', z.object({ body: line(5000).default('') }), (c) => posts.editPost(c.me, c.p.id, c.body.body));
route('DELETE /posts/:id', 'user', 'Delete own post (or as community staff)', null, (c) => posts.deletePost(c.me, c.p.id));
route('PUT /posts/:id/reaction', 'user', 'React; null removes the reaction', z.object({ kind: z.enum(['like', 'insight', 'love', 'laugh', 'disagree']).nullable() }), (c) => posts.react(c.me, c.p.id, c.body.kind));
route('PUT /posts/:id/saved', 'user', 'Save or unsave', z.object({ on: z.boolean() }), (c) => posts.bookmark(c.me, c.p.id, c.body.on));
route('PUT /posts/:id/pin', 'user', 'Keep own post first on own profile', z.object({ on: z.boolean() }), (c) => posts.pinPost(c.me, c.p.id, c.body.on));
route('POST /posts/:id/vote', 'user', 'Vote in a poll', z.object({ option: id }), (c) => posts.vote(c.me, c.p.id, c.body.option));
route('POST /posts/:id/not-interested', 'user', 'Show less like this', null, (c) => feed.notInterested(c.me.id, c.p.id));
route('POST /posts/views', 'user', 'Mark posts as seen (unique viewers)', z.object({ ids: z.array(id).max(50) }), (c) => posts.recordViews(c.me.id, c.body.ids));
route('POST /posts/:id/comments', 'user', 'Comment or reply', z.object({ body: line(2000).default(''), parentId: id.optional(), sticker: line(80).optional(), mediaId: id.optional() }), (c) => posts.addComment(c.me, c.p.id, c.body.body, c.body.parentId, c.body.sticker, c.body.mediaId));
route('PUT /posts/:id/solution', 'user', 'Verify an answer as the solution of a question (asker or community staff); null clears it', z.object({ commentId: id.nullable() }), (c) => qa.setSolution(c.me, c.p.id, c.body.commentId));
route('PATCH /comments/:id', 'user', 'Edit own comment', z.object({ body: line(2000, 1) }), (c) => posts.editComment(c.me, c.p.id, c.body.body));
route('PUT /comments/:id/like', 'user', 'Like or unlike a comment', z.object({ on: z.boolean() }), (c) => posts.likeComment(c.me, c.p.id, c.body.on));
route('POST /comments/:id/translate', 'user', 'Translate a comment', z.object({ to: locale }), async (c) => ({ text: await ai.translateComment(c.me, c.p.id, c.body.to) }));
route('DELETE /comments/:id', 'user', 'Delete own comment', null, (c) => posts.deleteComment(c.me, c.p.id));
route('GET /stickers', 'user', 'Built-in stickers and the viewer\'s own', null, (c) => stickers.listStickers(c.me));
route('POST /stickers', 'user', 'Save an uploaded image as a sticker', z.object({ media_id: id }), (c) => stickers.createSticker(c.me, c.body.media_id));
route('DELETE /stickers/:id', 'user', 'Delete one of my stickers', null, (c) => stickers.deleteSticker(c.me, c.p.id));
async function rawBody(req: Request, max: number) {
  if (Number(req.headers.get('content-length') ?? 0) > max) throw new AppError(413, 'file_too_big');
  const chunks: Uint8Array[] = []; let n = 0;
  for await (const part of (req.body ?? []) as any as AsyncIterable<Uint8Array>) { n += part.length; if (n > max) throw new AppError(413, 'file_too_big'); chunks.push(part); }
  return Buffer.concat(chunks);
}
route('POST /media', 'user', 'Upload one image or video as the raw request body. For a file over 4 MiB: total=bytes, and only its first 4 MiB here', null, async (c) =>
  saveMedia(c.me.id, await rawBody(c.req, LIMITS.video), z.coerce.number().int().positive().max(1e9).optional().catch(undefined).parse(c.query.get('total') ?? undefined)));
route('POST /media/audio', 'user', 'Upload a voice note (raw audio body). Subtitles are generated in the background', null, async (c) => saveAudio(c.me.id, await rawBody(c.req, LIMITS.audio)));
route('PUT /media/:id/parts/:n', 'user', 'Next part of a large file, in order (1, 2, …), 4 MiB each but the last', null, async (c) => savePart(c.me.id, c.p.id, z.coerce.number().int().min(1).catch(0).parse(c.p.n), await rawBody(c.req, PART)));
route('GET /media/:id', 'user', 'Image or video, with the permissions of where it was shared', null, (c) => serveMedia(c.me.id, c.p.id, c.req.headers.get('range')));

// People
route('GET /people/mention', 'user', 'Suggest people to @-mention. q', null, async (c) => { const t = (c.query.get('q') ?? '').trim().slice(0, 24); return t.length < 1 ? [] : people.suggestMentions(c.me, t); });
route('GET /users/:handle', 'user', 'Profile and posts', null, async (c) => { const profile = await people.profile(c.me.id, c.p.handle); return { profile, posts: await feed.postsByAuthor(c.me.id, profile.id) }; });
route('GET /users/:handle/academic', 'user', 'Academic tab: shared decks, featured debates and the Aporte Intelectual index', null, (c) => people.academicProfile(c.me.id, c.p.handle));
route('GET /users/:handle/followers', 'user', 'People who follow this user', null, (c) => people.followList(c.me, c.p.handle, 'followers'));
route('GET /users/:handle/following', 'user', 'People this user follows', null, (c) => people.followList(c.me, c.p.handle, 'following'));
route('GET /people', 'user', 'Find people by name, username, bio or role. q, kind (badge), topic', null, (c) => people.findPeople(c.me, { text: (c.query.get('q') ?? '').slice(0, 100), kind: z.enum(ver.KINDS).optional().catch(undefined).parse(c.query.get('kind') ?? undefined), topic: topic.optional().catch(undefined).parse(c.query.get('topic') ?? undefined) }));
route('PUT /users/:id/follow', 'user', 'Follow or unfollow (a private account returns pending=true)', z.object({ on: z.boolean() }), (c) => people.follow(c.me, c.p.id, c.body.on));
route('GET /follow-requests', 'user', 'People waiting for me to approve their follow', null, (c) => people.followRequests(c.me));
route('POST /users/:id/accept-follow', 'user', 'Approve a pending follow request', null, (c) => people.acceptFollow(c.me, c.p.id));
route('POST /users/:id/reject-follow', 'user', 'Turn down a pending follow request', null, (c) => people.rejectFollow(c.me, c.p.id));
route('GET /close-friends', 'user', 'My best-friends list', null, (c) => people.closeFriends(c.me));
route('PUT /users/:id/close', 'user', 'Add or remove someone from my best-friends list', z.object({ on: z.boolean() }), (c) => people.setCloseFriend(c.me, c.p.id, c.body.on));
route('PUT /users/:id/block', 'user', 'Block or unblock', z.object({ on: z.boolean() }), (c) => people.block(c.me, c.p.id, c.body.on));
route('POST /reports', 'user', 'Report content or a person', z.object({ kind: z.enum(['post', 'comment', 'message', 'user']), id, reason: z.enum(safety.REASONS), details: line(1000).default('') }), (c) => safety.report(c.me, c.body));

// Messaging
route('GET /conversations', 'user', 'My conversations', null, (c) => msg.listConversations(c.me));
route('POST /conversations', 'user', 'Start a direct chat, group or public channel', z.object({ kind: z.enum(['direct', 'group', 'channel']), title: line(80).default(''), members: z.array(id).max(100).default([]) }), async (c) => ({ id: await msg.startConversation(c.me, c.body) }));
route('POST /conversations/:id/members', 'user', 'Add people to a group (its owner; adults and minors are never mixed)', z.object({ members: z.array(id).min(1).max(100) }), (c) => msg.addMembers(c.me, c.p.id, c.body.members));
route('GET /channels', 'user', 'Public channels', null, (c) => msg.listChannels(c.me));
route('POST /channels/:id/join', 'user', 'Join a public channel', null, (c) => msg.joinChannel(c.me, c.p.id));
route('GET /conversations/:id', 'user', 'Messages; after=ISO date returns only newer ones', null, (c) => msg.openConversation(c.me, c.p.id, z.iso.datetime().optional().catch(undefined).parse(c.query.get('after') ?? undefined)));
route('PUT /me/keys', 'user', 'Publish my end-to-end public key (adults only)', z.object({ publicKey: z.string().max(400) }), (c) => msg.setPublicKey(c.me, c.body.publicKey));
route('POST /conversations/:id/messages', 'user', 'Send a message; encrypted=true for end-to-end text', z.object({ body: line(8000).default(''), mediaId: id.optional(), encrypted: z.boolean().default(false), sticker: line(80).optional() }), (c) => msg.sendMessage(c.me, c.p.id, c.body.body, c.body.mediaId, c.body.encrypted, c.body.sticker));
route('PUT /messages/:id/pin', 'user', 'Pin a message for everyone in the conversation (up to 3)', z.object({ on: z.boolean() }), (c) => msg.pinMessage(c.me, c.p.id, c.body.on));
route('DELETE /conversations/:id', 'user', 'Leave a conversation', null, (c) => msg.leaveConversation(c.me, c.p.id));

// Communities
route('GET /communities', 'user', 'Communities', null, (c) => com.listCommunities(c.me));
route('POST /communities', 'user', 'Create a community', z.object({ name: line(60, 3), description: line(500), topic, isPrivate: z.boolean() }), async (c) => ({ slug: await com.createCommunity(c.me, c.body) }));
route('GET /communities/:slug', 'user', 'Community and its posts', null, async (c) => { const community = await com.getCommunity(c.me, c.p.slug); return { community, posts: community.can_read ? await feed.postsByCommunity(c.me.id, community.id) : [] }; });
route('GET /communities/:slug/questions', 'user', 'Questions of a community; filter=open|solved', null, async (c) => { const community = await com.getCommunity(c.me, c.p.slug); return community.can_read ? qa.listQuestions(c.me.id, community.id, z.enum(['open', 'solved']).optional().catch(undefined).parse(c.query.get('filter') ?? undefined)) : []; });
route('GET /communities/:slug/members', 'user', 'Members', null, (c) => com.communityMembers(c.me, c.p.slug));
route('POST /communities/:slug/join', 'user', 'Join, or ask to join if private', null, async (c) => ({ role: await com.joinCommunity(c.me, c.p.slug) }));
route('POST /communities/:slug/leave', 'user', 'Leave', null, (c) => com.leaveCommunity(c.me, c.p.slug));
route('PUT /communities/:slug/members/:id', 'user', 'Accept, promote or remove (null) a member', z.object({ role: z.enum(['member', 'moderator']).nullable() }), (c) => com.setMember(c.me, c.p.slug, c.p.id, c.body.role));

// AI, learning and news
route('POST /ai/chat', 'user', 'Ask Nexus. Streams one JSON event per line', z.object({ text: line(8000, 1), conversationId: id.optional(), about: z.object({ kind: z.enum(['post', 'article']), id }).optional(), agents: z.array(z.enum(AGENT_IDS as [AgentId, ...AgentId[]])).max(3).optional() }), async (c) => {
  const stop = new AbortController();
  c.req.signal.addEventListener('abort', () => stop.abort());
  const events = await ai.chat(c.me, c.body, stop.signal);
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(ctl) {
      try { for await (const e of events) { if (stop.signal.aborted) break; ctl.enqueue(enc.encode(JSON.stringify(e) + '\n')); } }
      catch (e) { console.error('[chat]', e); if (!stop.signal.aborted) ctl.enqueue(enc.encode('{"type":"error","code":"ai_interrupted"}\n')); }
      try { ctl.close(); } catch { /* reader already gone */ }
    },
    cancel() { stop.abort(); },
  }), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' } });
});
route('GET /ai/chats', 'user', 'My conversations with Nexus', null, (c) => ai.listChats(c.me));
route('GET /ai/chats/:id', 'user', 'One conversation', null, (c) => ai.openChat(c.me, c.p.id));
route('DELETE /ai/chats/:id', 'user', 'Delete one conversation with Nexus', null, (c) => ai.deleteChat(c.me, c.p.id));
route('POST /ai/rewrite', 'user', 'Improve, shorten, tag or translate a text', z.object({ text: line(5000, 1), mode: z.enum(['improve', 'shorten', 'hashtags', 'es', 'en', 'fr']) }), async (c) => ({ text: await ai.rewrite(c.me, c.body.text, c.body.mode) }));
route('POST /ai/consult', 'user', 'Ask NexusIA about a piece of text you send (used by the local modal in E2EE chats). Nothing is stored and no server-side reference is read. Spends your NexusIA quota.', z.object({ text: line(8000, 1) }), (c) => ai.nexusConsult(c.me, c.body.text));
route('POST /posts/:id/translate', 'user', 'Translate a post', z.object({ to: locale }), async (c) => ({ text: await ai.translatePost(c.me, c.p.id, c.body.to) }));
route('GET /learn', 'user', 'Learning progress', null, (c) => edu.progress(c.me));
route('POST /learn/quizzes', 'user', 'Generate exercises. material_id: study from an uploaded material', z.object({ subject: line(60, 2), topic: line(200, 2), level: z.enum(['basic', 'intermediate', 'advanced']), material_id: id.optional() }), (c) => edu.createQuiz(c.me, { subject: c.body.subject, topic: c.body.topic, level: c.body.level, materialId: c.body.material_id }));
route('POST /learn/summary', 'user', 'Key points of an uploaded material. mode=points|detailed', z.object({ material_id: id, mode: z.enum(['points', 'detailed']) }), (c) => edu.summarize(c.me, { materialId: c.body.material_id, mode: c.body.mode }));
route('POST /learn/guide', 'user', 'Study guide from an uploaded material: faithful to the notes, expanded by NexusIA', z.object({ material_id: id }), (c) => edu.studyGuide(c.me, { materialId: c.body.material_id }));
route('GET /learn/materials', 'user', 'My uploaded study materials', null, (c) => materials.listMaterials(c.me));
route('GET /learn/materials/search', 'user', 'Search my study materials by keyword or meaning. q', null, async (c) => { const t = (c.query.get('q') ?? '').trim().slice(0, 100); return t.length < 2 ? [] : materials.searchMaterials(c.me, t); });
route('POST /learn/materials', 'user', 'Upload notes or a PDF to study from (raw body); subject and title in the query', null, async (c) => materials.saveMaterial(c.me, await rawBody(c.req, materials.MAX_MATERIAL), line(60, 2).parse(c.query.get('subject')), line(120, 1).parse(c.query.get('title'))));
route('DELETE /learn/materials/:id', 'user', 'Delete a study material', null, (c) => materials.deleteMaterial(c.me, c.p.id));
route('GET /learn/quizzes/:id', 'user', 'Open exercises', null, (c) => edu.getQuiz(c.me, c.p.id));
route('POST /learn/quizzes/:id', 'user', 'Submit answers and get the correction', z.object({ answers: z.array(z.number().int().min(0).max(3)).max(10) }), (c) => edu.submitQuiz(c.me, c.p.id, c.body.answers));
route('GET /learn/decks', 'user', 'My flashcard decks and study streak', null, async (c) => ({ decks: await flash.listDecks(c.me), streak: await flash.studyStreak(c.me) }));
route('POST /learn/decks', 'user', 'Create an empty flashcard deck', z.object({ title: line(120, 1), material_id: id.optional() }), (c) => flash.createDeck(c.me, { title: c.body.title, materialId: c.body.material_id }));
route('POST /learn/decks/generate', 'user', 'Build a flashcard deck from an uploaded material with NexusIA', z.object({ material_id: id, title: line(120, 1).optional() }), (c) => flash.generateDeck(c.me, { materialId: c.body.material_id, title: c.body.title }));
route('GET /learn/decks/:id', 'user', 'A deck with its cards', null, (c) => flash.getDeck(c.me, c.p.id));
route('DELETE /learn/decks/:id', 'user', 'Delete a deck', null, (c) => flash.deleteDeck(c.me, c.p.id));
route('GET /learn/decks/:id/due', 'user', 'Cards due for review now', null, (c) => flash.dueCards(c.me, c.p.id));
route('POST /learn/decks/:id/cards', 'user', 'Add a card to a deck', z.object({ front: line(500, 1), back: line(1500, 1) }), (c) => flash.addCard(c.me, c.p.id, c.body.front, c.body.back));
route('DELETE /learn/cards/:id', 'user', 'Delete a card', null, (c) => flash.deleteCard(c.me, c.p.id));
route('POST /learn/cards/:id/review', 'user', 'Grade a card (0–5) to schedule its next review (SM-2). at: when reviewed (for offline replay)', z.object({ grade: z.number().int().min(0).max(5), at: z.iso.datetime({ offset: true }).optional() }), (c) => flash.reviewCard(c.me, c.p.id, c.body.grade, c.body.at));
route('POST /learn/decks/:id/share', 'user', 'Share a deck into a community', z.object({ slug: line(40, 1) }), (c) => flash.shareToCommunity(c.me, c.p.id, c.body.slug));
route('POST /learn/decks/:id/clone', 'user', 'Copy a deck (own or shared in a community) with fresh progress', null, (c) => flash.cloneDeck(c.me, c.p.id));
route('GET /communities/:slug/decks', 'user', 'Flashcard decks shared in a community', null, (c) => flash.listCommunityDecks(c.me, c.p.slug));

// Productividad Estudiantil — private notebook and to-do list (Fase A).
route('GET /study/notes', 'user', 'My study notes', null, (c) => study.listNotes(c.me));
route('POST /study/notes', 'user', 'Create a Markdown note, optionally linked to a material', z.object({ title: line(200), body: line(20000), materialId: id.optional() }), (c) => study.createNote(c.me, c.body));
route('PATCH /study/notes/:id', 'user', 'Edit a note', z.object({ title: line(200).optional(), body: line(20000).optional(), materialId: id.nullable().optional() }), (c) => study.updateNote(c.me, c.p.id, c.body));
route('DELETE /study/notes/:id', 'user', 'Delete a note', null, (c) => study.deleteNote(c.me, c.p.id));
route('POST /study/notes/:id/flashcards', 'user', 'Turn a note into a flashcard deck with NexusIA', null, (c) => study.noteToFlashcards(c.me, c.p.id));
route('POST /study/notes/:id/summary', 'user', 'Summarise a note with NexusIA', null, (c) => study.noteToSummary(c.me, c.p.id));
route('GET /study/tasks', 'user', 'My tasks, exams and deadlines', null, (c) => study.listTasks(c.me));
route('POST /study/tasks', 'user', 'Add a task or exam with priority, subject and due date', z.object({ title: line(300, 1), subject: topic.optional(), priority: z.enum(['low', 'med', 'high']).optional(), kind: z.enum(['task', 'exam']).optional(), dueAt: z.iso.datetime({ offset: true }).nullable().optional(), remind: z.boolean().optional() }), (c) => study.createTask(c.me, c.body));
route('PATCH /study/tasks/:id', 'user', 'Edit or complete a task', z.object({ title: line(300, 1).optional(), subject: topic.optional(), priority: z.enum(['low', 'med', 'high']).optional(), kind: z.enum(['task', 'exam']).optional(), dueAt: z.iso.datetime({ offset: true }).nullable().optional(), done: z.boolean().optional(), remind: z.boolean().optional() }), (c) => study.updateTask(c.me, c.p.id, c.body));
route('DELETE /study/tasks/:id', 'user', 'Delete a task', null, (c) => study.deleteTask(c.me, c.p.id));
route('GET /study/schedule', 'user', 'Weekly classes plus upcoming exams and deliverables', null, (c) => study.scheduleView(c.me));
route('GET /study/classes', 'user', 'My weekly class slots', null, (c) => study.listClasses(c.me));
const modality = z.enum(['virtual', 'presential']);
const ymd = z.iso.date();
const classIn = { subject: topic.optional(), title: line(120).optional(), location: line(120).optional(), modality: modality.optional(), teacher: line(120).optional(), startDate: ymd.nullable().optional(), endDate: ymd.nullable().optional() };
route('POST /study/classes', 'user', 'Add a weekly class', z.object({ ...classIn, weekday: z.number().int().min(0).max(6), startMin: z.number().int().min(0).max(1439), endMin: z.number().int().min(1).max(1440) }), (c) => study.createClass(c.me, c.body));
route('PATCH /study/classes/:id', 'user', 'Edit a weekly class', z.object({ ...classIn, weekday: z.number().int().min(0).max(6).optional(), startMin: z.number().int().min(0).max(1439).optional(), endMin: z.number().int().min(1).max(1440).optional() }), (c) => study.updateClass(c.me, c.p.id, c.body));
route('DELETE /study/classes/:id', 'user', 'Delete a weekly class', null, (c) => study.deleteClass(c.me, c.p.id));
route('POST /study/classes/check', 'user', 'Check for overlapping classes on the same weekday and cycle', z.object({ weekday: z.number().int().min(0).max(6), startMin: z.number().int().min(0).max(1439), endMin: z.number().int().min(1).max(1440), startDate: ymd.nullable().optional(), endDate: ymd.nullable().optional(), excludeId: id.optional() }), (c) => study.classOverlaps(c.me, c.body));
route('GET /study/exams', 'user', 'My exams with their dates and reminders', null, (c) => study.listExams(c.me));
route('POST /study/exams', 'user', 'Schedule an exam tied to a class, with early reminders', z.object({ title: line(200, 1), subject: topic.optional(), classId: id.nullable().optional(), at: z.iso.datetime({ offset: true }), location: line(120).optional(), note: line(500).optional(), remind: z.boolean().optional(), offsets: z.array(z.number().int().min(5).max(86400)).max(6).optional() }), (c) => study.createExam(c.me, c.body));
route('PATCH /study/exams/:id', 'user', 'Edit an exam', z.object({ title: line(200, 1).optional(), subject: topic.optional(), classId: id.nullable().optional(), at: z.iso.datetime({ offset: true }).optional(), location: line(120).optional(), note: line(500).optional(), remind: z.boolean().optional(), offsets: z.array(z.number().int().min(5).max(86400)).max(6).optional() }), (c) => study.updateExam(c.me, c.p.id, c.body));
route('DELETE /study/exams/:id', 'user', 'Delete an exam', null, (c) => study.deleteExam(c.me, c.p.id));
const cur = z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z]{3}$/));
route('GET /study/fx', 'user', 'List of convertible currency codes and the rate date', null, () => fx.fxList());
route('GET /study/fx/convert', 'user', 'Convert an amount between two currencies. from, to, amount', null, (c) => fx.fxConvert({ from: cur.catch('USD').parse(c.query.get('from')), to: cur.catch('EUR').parse(c.query.get('to')), amount: z.coerce.number().finite().catch(1).parse(c.query.get('amount') ?? 1) }));
route('GET /study/fx/history', 'user', 'Daily exchange-rate series (~30 days) for the fluctuation chart. from, to', null, (c) => fx.fxHistory({ from: cur.catch('USD').parse(c.query.get('from')), to: cur.catch('EUR').parse(c.query.get('to')) }));
route('GET /study/search', 'user', 'Unified search across my own notes, classes, exams, tasks, decks, cards and materials. q', null, (c) => study.searchPersonal(c.me, c.query.get('q') ?? ''));
route('GET /study/focus', 'user', 'Pomodoro focus stats and study streak', null, (c) => study.focusStats(c.me));
route('POST /study/focus', 'user', 'Log a completed Pomodoro focus block (adds to the study streak)', z.object({ minutes: z.number().int().min(1).max(240) }), (c) => study.recordFocus(c.me, c.body.minutes));
// Quick AI study tools: citations (no AI), academic proofreader and translator (AI, Learn pool).
route('POST /study/cite', 'user', 'Build an APA 7 / MLA citation from a DOI, link or manual data', z.object({ style: z.enum(['apa', 'mla']), doi: line(200).optional(), url: line(500).optional(), authors: z.array(line(120)).max(25).optional(), title: line(400).optional(), year: line(12).optional(), container: line(200).optional(), publisher: line(200).optional() }), (c) => studyTools.cite(c.me, c.body));
route('POST /study/cite/lookup', 'user', 'Fetch raw metadata for a DOI to prefill an APA 7 citation', z.object({ doi: line(200, 1) }), (c) => studyTools.citeLookup(c.me, c.body));
route('POST /study/cite/detect', 'user', 'Find the passage to quote and its source details in a pasted text (AI, Learn pool)', z.object({ text: line(6000, 1) }), (c) => citeDetect.detectSource(c.me, c.body));
route('POST /study/proofread', 'user', 'Proofread text for spelling, clarity and formal academic tone', z.object({ text: line(8000, 1) }), (c) => studyTools.proofread(c.me, c.body));
route('POST /study/translate', 'user', 'Translate text into one of the eight supported languages', z.object({ text: line(8000, 1), to: locale }), (c) => studyTools.translate(c.me, c.body));
route('POST /study/humanize', 'user', 'Rewrite a draft so it reads naturally, keeping meaning and APA citations intact', z.object({ text: line(8000, 1), tone: z.enum(['formal', 'essay', 'synthesis']) }), (c) => studyTools.humanize(c.me, c.body));
route('GET /news', 'user', 'Headlines and when they were last updated. lang, category, national, region', null, (c) => news.listNews(locale.nullable().catch(null).parse(c.query.get('lang')), z.enum(news.CATEGORIES).nullable().catch(null).parse(c.query.get('category')), c.query.get('national') ? (c.me.country || '') : null, isRegion(c.query.get('region') ?? '') ? c.query.get('region')! : null));
// Public liveness probe for uptime monitors: a real DB round-trip, no secrets, cache disabled.
route('GET /health', 'public', 'Liveness: ok plus the database engine in use', null, async () => { await one('SELECT 1 AS ok'); return { ok: true, db: (await engine()).kind, time: new Date().toISOString() }; });
// Public, so a free external scheduler (e.g. cron-job.org) can keep news fresh even when nobody is online. Safe to call often: the 15-minute lock does the rest.
// Optional CRON_SECRET: when set, callers must pass it (?key= or X-Cron-Key header); when unset, the endpoint stays open so a scheduler works with no setup.
route('GET /cron/refresh', 'public', 'Refresh news, drain the job queue and run daily upkeep; for an external scheduler', null, async (c) => { const secret = process.env.CRON_SECRET; if (secret && c.query.get('key') !== secret && c.req.headers.get('x-cron-key') !== secret) throw new AppError(403, 'forbidden'); const added = await news.refreshIfStale().catch(() => 0); await seedRecurringJobs().catch(() => {}); const jobs = await drainJobs().catch(() => ({ done: 0, failed: 0 })); background.run(maintainSometimes()); return { ok: true, added, jobs }; });
route('POST /metrics/install', 'public', 'Record that the app was installed (PWA), reported by the client', z.object({ platform: z.string().max(20).optional() }), async (c) => { await rateLimit(`install:${c.ip}`, 30, 3600); return admin.recordInstall(c.body.platform ?? null, c.me?.id ?? null); });
route('GET /news/:id/compare', 'user', 'Similar articles from other publishers', null, (c) => news.compare(c.p.id));
// Beta feedback: a bug report or idea in one click, with the client's context (route, language, PWA/web + version).
route('POST /feedback', 'user', 'Send beta feedback: a bug or an idea', feedback.FeedbackIn, (c) => feedback.submit(c.me, c.body));
route('POST /ratings', 'user', 'Rate the app (1–5 stars) with an optional comment', feedback.RatingIn, (c) => feedback.rate(c.me, c.body));
route('GET /ratings/me', 'user', 'My current app rating, if any', null, (c) => feedback.myRating(c.me));

// Moderation and administration
route('GET /mod/reports', 'moderator', 'Report queue. status', null, (c) => safety.queue(z.enum(['open', 'actioned', 'dismissed']).catch('open').parse(c.query.get('status'))));
route('POST /mod/reports/:id', 'moderator', 'Decide a report', z.object({ action: z.enum(['dismiss', 'hide_content', 'suspend', 'ban']), note: line(1000).default(''), days: z.number().int().min(1).max(365).default(7) }), (c) => safety.resolveReport(c.me, c.p.id, c.body.action, c.body.note, c.body.days));
route('GET /mod/appeals', 'moderator', 'Open appeals', null, () => safety.openAppeals());
route('POST /mod/appeals/:id', 'moderator', 'Decide an appeal', z.object({ accept: z.boolean() }), (c) => safety.resolveAppeal(c.me, c.p.id, c.body.accept));
route('GET /admin/overview', 'admin', 'Totals, health and security alerts', null, (c) => admin.overview(c.me.timezone));
route('GET /admin/feedback', 'admin', 'Beta feedback inbox', null, () => feedback.listFeedback());
route('GET /admin/ratings', 'admin', 'App rating summary and recent comments', null, () => feedback.ratingSummary());
route('GET /admin/users', 'admin', 'Find people. q', null, (c) => admin.listUsers((c.query.get('q') ?? '').trim().slice(0, 100)));
route('PUT /admin/users/:id/role', 'admin', 'Change role', z.object({ role: z.enum(['user', 'moderator', 'admin']) }), (c) => admin.setRole(c.me, c.p.id, c.body.role));
route('PUT /admin/users/:id/plus', 'admin', 'Grant or extend Nexusfera Plus by days (0 removes it)', z.object({ days: z.number().int().min(0).max(3650) }), (c) => plus.grantPlus(c.me, c.p.id, c.body.days));
route('POST /admin/users/:id/sanction', 'admin', 'Suspend, ban or reinstate', z.object({ action: z.enum(['suspend', 'ban', 'reinstate']), note: line(1000, 1), days: z.number().int().min(1).max(365).default(7) }), (c) => safety.sanctionUser(c.me, c.p.id, c.body.action, c.body.note, c.body.days));
route('GET /admin/verifications', 'admin', 'Pending badge requests', null, () => ver.openRequests());
route('POST /admin/verifications/:id', 'admin', 'Approve (optionally with a corrected title) or reject with a reason', z.object({ approve: z.boolean(), note: line(1000).default(''), title: line(80).optional() }), (c) => ver.resolveRequest(c.me, c.p.id, c.body.approve, c.body.note, c.body.title));
route('PUT /admin/users/:id/verified', 'admin', 'Grant or withdraw (null) a badge', z.object({ verified: claim.nullable() }), (c) => ver.setVerified(c.me, c.p.id, c.body.verified));
route('GET /admin/ai', 'admin', 'Providers, routing, usage and cost', null, () => admin.aiStatus());
route('GET /admin/welcome', 'admin', 'The post pinned as the welcome for new users', null, () => admin.welcomePost());
route('PUT /admin/welcome', 'admin', 'Pin a post as the welcome for new users (postId null clears it)', z.object({ postId: id.nullable() }), (c) => admin.setWelcomePost(c.me, c.body.postId));
route('PUT /admin/ai', 'admin', 'Change model routing, limits and agents', admin.AiConfig, (c) => admin.saveAi(c.me, c.body));

// Academic assistance: long reports, exam drills, lab templates and tutored tasks (Learn pool).
const sessionKind = z.enum(['exam', 'lab', 'task', 'talk']);
const forWhom = { stage: z.enum(academic.STAGES).optional(), material_ids: z.array(id).max(5).optional() };
route('GET /academic/reports', 'user', 'My long reports', null, (c) => academic.listReports(c.me));
route('POST /academic/reports', 'user', 'Start a long report: retrieves citable sources and writes the outline', z.object({ topic: line(400, 3), instructions: line(3000).optional(), sections: z.number().int().min(3).max(10).optional(), research: z.boolean().optional(), ...forWhom }), (c) => academic.createReport(c.me, { ...c.body, materialIds: c.body.material_ids }));
route('GET /academic/reports/:id', 'user', 'A report with its sections and sources', null, (c) => academic.getReport(c.me, c.p.id));
route('PUT /academic/reports/:id/outline', 'user', 'Edit, add, remove or reorder the sections', z.object({ sections: z.array(z.object({ id: id.optional(), heading: line(160, 1), brief: line(600).optional() })).min(1).max(12) }), (c) => academic.saveOutline(c.me, c.p.id, c.body.sections));
route('POST /academic/reports/:id/write', 'user', 'Write (or rewrite) one section, remembering the others', z.object({ sectionId: id, notes: line(2000).optional() }), (c) => academic.writeSection(c.me, c.p.id, c.body.sectionId, { notes: c.body.notes }));
route('DELETE /academic/reports/:id', 'user', 'Delete a report', null, (c) => academic.deleteReport(c.me, c.p.id));
route('GET /academic/sessions', 'user', 'My exam drills, labs or tasks. kind=exam|lab|task', null, (c) => academic.listSessions(c.me, sessionKind.catch('exam').parse(c.query.get('kind'))));
route('DELETE /academic/sessions/:id', 'user', 'Delete an exam drill, lab or task', null, (c) => academic.deleteSession(c.me, c.p.id));
route('POST /academic/exams', 'user', 'Generate a mock mid-term: multiple choice, a case and development questions', z.object({ subject: line(60, 2), topic: line(200, 2), level: z.enum(['basic', 'intermediate', 'advanced']), ...forWhom }), (c) => academic.createExam(c.me, { ...c.body, materialIds: c.body.material_ids }));
route('GET /academic/exams/:id', 'user', 'A mock exam (answers only after grading)', null, (c) => academic.getSession(c.me, 'exam', c.p.id));
route('POST /academic/exams/:id', 'user', 'Submit and get the correction with explanations', z.object({ mcq: z.array(z.number().int().min(-1).max(3)).max(10), open: z.array(line(6000)).max(5) }), (c) => academic.submitExam(c.me, c.p.id, c.body));
route('POST /academic/labs', 'user', 'Build a lab report template', z.object({ subject: line(60, 2), topic: line(300, 2), instructions: line(3000).optional(), ...forWhom }), (c) => academic.createLab(c.me, { ...c.body, materialIds: c.body.material_ids }));
route('GET /academic/labs/:id', 'user', 'A lab template and my notes', null, (c) => academic.getSession(c.me, 'lab', c.p.id));
route('PUT /academic/labs/:id', 'user', 'Save checklist, readings and conclusions', z.object({ checked: z.array(z.number().int().min(0).max(19)).max(20), readings: line(8000), conclusions: line(8000) }), (c) => academic.saveLab(c.me, c.p.id, c.body));
route('POST /academic/tasks', 'user', 'Open an exercise with the tutor', z.object({ statement: line(6000, 5), subject: line(60).optional(), ...forWhom }), (c) => academic.createTask(c.me, { ...c.body, materialIds: c.body.material_ids }));
route('GET /academic/tasks/:id', 'user', 'An exercise with its hints and checks', null, (c) => academic.getSession(c.me, 'task', c.p.id));
route('POST /academic/tasks/:id/hint', 'user', 'Next hint, never the answer', null, (c) => academic.hint(c.me, c.p.id));
route('POST /academic/tasks/:id/check', 'user', 'Check my answer', z.object({ answer: line(6000, 1) }), (c) => academic.checkTask(c.me, c.p.id, c.body.answer));
route('POST /academic/tasks/:id/solution', 'user', 'Worked solution, after trying', null, (c) => academic.solveTask(c.me, c.p.id));

// Presentations: a timed script from a report or a study material, then a mock jury (Learn pool).
route('POST /academic/talks', 'user', 'Slides and script for N minutes', z.object({ report_id: id.optional(), material_id: id.optional(), minutes: z.number().int().min(3).max(45), stage: z.enum(academic.STAGES).optional() }), (c) => academic.createTalk(c.me, { reportId: c.body.report_id, materialId: c.body.material_id, minutes: c.body.minutes, stage: c.body.stage }));
route('GET /academic/talks/:id', 'user', 'A presentation with its jury rehearsal', null, (c) => academic.getSession(c.me, 'talk', c.p.id));
route('POST /academic/talks/:id/question', 'user', 'Next demanding question from the mock jury', null, (c) => academic.juryQuestion(c.me, c.p.id));
route('POST /academic/talks/:id/answer', 'user', 'Answer and get an evaluation', z.object({ answer: line(4000, 1) }), (c) => academic.juryAnswer(c.me, c.p.id, c.body.answer));

// Group assignments in communities and group chats (direct chats are end-to-end encrypted and excluded).
const space = (c: { query: URLSearchParams }) => z.union([z.object({ community: line(40, 1) }), z.object({ conversation: id })]).parse(Object.fromEntries(c.query));
const when = z.iso.datetime({ offset: true }).nullable().optional();
route('GET /teamwork', 'user', 'Assignments of a community or group. community=slug | conversation=id', null, (c) => teamwork.listWorks(c.me, space(c)));
route('POST /teamwork', 'user', 'Create an assignment and its sections', z.object({ community: line(40, 1).optional(), conversation: id.optional(), title: line(160, 2), instructions: line(3000).optional(), dueAt: when, headings: z.array(line(160, 1)).min(1).max(15) }),
  (c) => teamwork.createWork(c.me, c.body.community ? { community: c.body.community } : { conversation: c.body.conversation }, c.body));
route('GET /teamwork/:id', 'user', 'An assignment with its sections and members', null, (c) => teamwork.getWork(c.me, c.p.id));
route('DELETE /teamwork/:id', 'user', 'Delete an assignment (coordinator)', null, (c) => teamwork.removeWork(c.me, c.p.id));
route('POST /teamwork/:id/sections', 'user', 'Add a section (coordinator)', z.object({ heading: line(160, 1) }), (c) => teamwork.addSection(c.me, c.p.id, c.body.heading));
route('PATCH /teamwork/:id/sections/:section', 'user', 'Assign, date, write or change the status of a section', z.object({ version: z.number().int().min(1), heading: line(160, 1).optional(), assignee: id.nullable().optional(), dueAt: when, status: z.enum(['pending', 'review', 'done']).optional(), content: z.string().max(20_000).optional(), refs: z.string().max(6000).optional() }), (c) => teamwork.saveSection(c.me, c.p.id, z.uuid().parse(c.p.section), c.body));
route('DELETE /teamwork/:id/sections/:section', 'user', 'Remove a section (coordinator)', null, (c) => teamwork.removeSection(c.me, c.p.id, z.uuid().parse(c.p.section)));
route('GET /teamwork/:id/draft', 'user', 'Assemble the parts into one document with each reference once', null, (c) => teamwork.draft(c.me, c.p.id));
route('POST /teamwork/:id/unify', 'user', 'Unify the tone with the assistant (coordinator)', null, (c) => teamwork.unifyTone(c.me, c.p.id));

// Nexusfera Plus — paid subscription (Stripe). The webhook is a separate Next.js route
// (apps/web/app/api/billing/webhook/route.ts) so it can read the raw body and skip the Origin check.
route('GET /billing/status', 'user', 'Whether the user has Plus and whether buying is available', null, async (c) => billing.status(c.me));
route('POST /billing/checkout', 'user', 'Start paying for Plus (Wompi or Stripe Checkout); returns { url }', null, async (c) => billing.checkout(c.me));
route('POST /billing/portal', 'user', 'Where to manage Plus (Stripe portal, or the Plus page with Wompi); returns { url }', null, async (c) => billing.portal(c.me));

const compiled = ROUTES.map((r) => ({ ...r, parts: r.path.slice(1).split('/') }));
// Routes that call an AI model: on top of the 6h quota pool, a tighter per-minute cap curbs bursts
// that would hammer the provider or burn the pool unusually fast.
const AI_PATHS = new Set([
  'POST /ai/rewrite', 'POST /posts/:id/translate', 'POST /comments/:id/translate',
  'POST /learn/quizzes', 'POST /learn/summary', 'POST /learn/guide', 'POST /learn/decks/generate',
  'POST /study/notes/:id/flashcards', 'POST /study/notes/:id/summary',
  'POST /academic/reports', 'POST /academic/reports/:id/write', 'POST /academic/exams', 'POST /academic/exams/:id', 'POST /academic/labs',
  'POST /academic/tasks/:id/hint', 'POST /academic/tasks/:id/check', 'POST /academic/tasks/:id/solution',
  'POST /academic/talks', 'POST /academic/talks/:id/question', 'POST /academic/talks/:id/answer', 'POST /teamwork/:id/unify',
  'POST /study/cite/detect', 'POST /study/proofread', 'POST /study/humanize', 'POST /study/translate',
]);
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data ?? { ok: true }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const readToken = (cookies: string | null) => cookies?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1] ?? '';
/** TRUST_PROXY=1 reads X-Forwarded-For; a header name reads that header. Unset, the address is unknown and per-IP limits rest. */
const PRIVATE_IP = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd])/i;
export const clientIp = (r: Request) => {
  const t = process.env.TRUST_PROXY;
  if (!t) return '';
  if (t !== '1') return r.headers.get(t)?.split(',').at(-1)?.trim() ?? '';
  // Render chains Cloudflare and an internal proxy after the visitor, so the last X-Forwarded-For entry is
  // one shared private address. Cloudflare overwrites CF-Connecting-IP, so a visitor cannot forge it there.
  const cf = process.env.RENDER ? r.headers.get('cf-connecting-ip')?.trim() : '';
  if (cf) return cf;
  return r.headers.get('x-forwarded-for')?.split(',').map((s) => s.trim()).findLast((s) => s && !PRIVATE_IP.test(s)) ?? '';
};

/** Only our own site and explicitly approved app origins (CORS_ORIGINS, e.g. the mobile app) may call the API from a browser. */
const corsAllow = (req: Request, url: URL): string | null => {
  const o = req.headers.get('origin');
  if (!o || !URL.canParse(o)) return null;
  const host = process.env.APP_URL ? new URL(process.env.APP_URL).host : req.headers.get('host') ?? url.host;
  const extra = (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return new URL(o).host === host || extra.includes(o) ? o : null;
};
const corsHeaders = (o: string | null): Record<string, string> => (o ? { 'access-control-allow-origin': o, 'access-control-allow-credentials': 'true', vary: 'Origin' } : {});

/** Every API request passes here: CORS, origin check, session, role, limits, validation, errors. */
export async function handleApi(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const allowed = corsAllow(req, url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...corsHeaders(allowed), 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } });
  const res = await (async (): Promise<Response> => {
  try {
    const parts = url.pathname.replace(/^\/api\//, '').split('/').map(decodeURIComponent);
    const p: Record<string, string> = {};
    const r = compiled.find((r) => r.method === req.method && r.parts.length === parts.length && r.parts.every((s, i) => (s[0] === ':' ? ((p[s.slice(1)] = parts[i]), true) : s === parts[i])));
    if (!r) throw new AppError(404, 'not_found');
    // CSRF + CORS: a write must carry an Origin we allow (our own site or an approved app origin); no Origin is rejected.
    if (req.method !== 'GET' && !allowed) throw new AppError(403, 'bad_origin');
    if (p.id && !id.safeParse(p.id).success) throw new AppError(404, 'not_found');
    const token = readToken(req.headers.get('cookie')), ip = clientIp(req);
    let me: auth.Me | null = null;
    if (r.access !== 'public') {
      me = await auth.userByToken(token);
      if (!me) throw new AppError(401, 'sign_in');
      if (me.status !== 'active' && r.access !== 'restricted') throw new AppError(403, me.status);
      if ((r.access === 'moderator' && me.role === 'user') || (r.access === 'admin' && me.role !== 'admin')) throw new AppError(403, 'forbidden');
      if (req.method !== 'GET') {
        await rateLimit(`write:${me.id}`, 240, 60);
        if (AI_PATHS.has(`${r.method} ${r.path}`)) await rateLimit(`ai:${me.id}`, 20, 60);
      }
    }
    let body: unknown;
    if (r.schema) {
      const raw = await req.text();
      if (raw.length > 100_000) throw new AppError(413, 'too_big');
      let data: unknown;
      try { data = JSON.parse(raw); } catch { throw new AppError(400, 'bad_json'); }
      const v = r.schema.safeParse(data);
      if (!v.success) return json({ error: 'invalid', fields: v.error.issues.map((i) => i.path.join('.')) }, 400);
      body = v.data;
    }
    const out = await r.run({ me: me!, body, p, query: url.searchParams, req, token, ip });
    return out instanceof Response ? out : json(out);
  } catch (e) {
    if (e instanceof AppError) return json({ error: e.code }, e.status);
    if (e instanceof AiUnavailable) return json({ error: `ai_${e.reason}` }, 503);
    if (e instanceof URIError) return json({ error: 'not_found' }, 404);
    captureError(e, { scope: 'api', method: req.method, path: new URL(req.url).pathname });
    return json({ error: 'server' }, 500);
  }
  })();
  for (const [k, v] of Object.entries(corsHeaders(allowed))) res.headers.set(k, v);
  return res;
}
export const health = async () => { await one('SELECT 1 AS ok'); return json({ ok: true }); };
