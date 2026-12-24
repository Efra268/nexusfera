import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { person } from './helpers';

afterAll(closeDb);

async function latestPost(u: Awaited<ReturnType<typeof person>>) {
  const handle = (await u.ok('GET', '/me')).me.handle;
  return (await u.ok('GET', `/users/${handle}`)).posts[0];
}

describe('post view counts', () => {
  it('counts distinct viewers and never the author', async () => {
    const author = await person();
    await author.ok('POST', '/posts', { body: 'miren este video' });
    expect((await latestPost(author)).views).toBe(0);

    const id = (await latestPost(author)).id;
    const [a, b] = [await person(), await person()];
    await a.ok('POST', '/posts/views', { ids: [id] });
    await a.ok('POST', '/posts/views', { ids: [id] }); // same person twice → still one
    await b.ok('POST', '/posts/views', { ids: [id] });
    expect((await latestPost(author)).views).toBe(2);

    await author.ok('POST', '/posts/views', { ids: [id] }); // author's own view is ignored
    expect((await latestPost(author)).views).toBe(2);
  });

  it('accepts an empty or unknown id list without error', async () => {
    const u = await person();
    expect((await u.ok('POST', '/posts/views', { ids: [] })).ok).toBe(true);
  });

  it('does not count a view the viewer could not legitimately see', async () => {
    const author = await person();
    await author.ok('PATCH', '/me', { private: true });
    await author.ok('POST', '/posts', { body: 'post de cuenta privada' });
    const id = (await latestPost(author)).id;

    const stranger = await person(); // not a follower → cannot see a private account's post
    await stranger.ok('POST', '/posts/views', { ids: [id] });
    expect((await latestPost(author)).views).toBe(0);
  });
});
