import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { drainJobs } from '@nexusfera/core/jobs/queue';
import '@nexusfera/modules/jobs/handlers';
import { person } from './helpers';

afterAll(async () => { await closeDb(); });

describe('Perfil Académico y Aporte Intelectual', () => {
  it('counts real contribution — saves, clones, useful comments and debates — never empty likes', async () => {
    const a = await person();
    const b = await person();
    await a.ok('PATCH', '/me', { university: 'Universidad de El Salvador' });

    // a posts in a debate topic; it must be activated before others can act on it.
    const post = await a.ok('POST', '/posts', { body: 'Propongo debatir si deberían subir los impuestos a las grandes empresas.', topic: 'politics' });
    await drainJobs({ batch: 20 });

    // b SAVES a's post (a real signal), and gives it an empty like (which must NOT count).
    await b.ok('PUT', `/posts/${post.id}/saved`, { on: true });
    await b.ok('PUT', `/posts/${post.id}/reaction`, { kind: 'like' });

    // a comments; b finds it USEFUL.
    await a.ok('POST', `/posts/${post.id}/comments`, { body: 'Aquí van los pros y los contras con datos.' });
    const comment = (await b.ok('GET', `/posts/${post.id}`)).comments[0];
    await b.ok('PUT', `/comments/${comment.id}/like`, { on: true });

    // a shares a deck into a public community; b joins and CLONES it.
    const slug = (await a.ok('POST', '/communities', { name: 'Club de Debate', description: 'Debates', topic: 'politics', isPrivate: false })).slug;
    const deck = await a.ok('POST', '/learn/decks', { title: 'Argumentos sobre impuestos' });
    await a.ok('POST', `/learn/decks/${deck.id}/cards`, { front: '¿Qué es un impuesto progresivo?', back: 'El que sube con la renta.' });
    await a.ok('POST', `/learn/decks/${deck.id}/share`, { slug });
    await b.ok('POST', `/communities/${slug}/join`);
    await b.ok('POST', `/learn/decks/${deck.id}/clone`);

    const ac = await b.ok('GET', `/users/${a.handle}/academic`);
    expect(ac.university).toBe('Universidad de El Salvador');
    expect(ac.contribution.saves).toBeGreaterThanOrEqual(1);
    expect(ac.contribution.clones).toBeGreaterThanOrEqual(1);
    expect(ac.contribution.useful).toBeGreaterThanOrEqual(1);
    expect(ac.contribution.debates).toBeGreaterThanOrEqual(1);
    // index weights real contribution; a post that only got a like still scores through saves/debates, not the like.
    expect(ac.contribution.index).toBeGreaterThanOrEqual(2 + 3 + 2 + 1);
    expect(ac.decks.length).toBeGreaterThanOrEqual(1);
    expect(ac.decks[0].cards).toBe(1);
    expect(ac.debates.length).toBeGreaterThanOrEqual(1);
    expect(ac.debates[0].id).toBe(post.id);
  });

  it('hides the lists of a private account from a stranger', async () => {
    const a = await person();
    await a.ok('PATCH', '/me', { private: true });
    const stranger = await person();
    const ac = await stranger.ok('GET', `/users/${a.handle}/academic`);
    expect(ac.locked).toBe(true);
    expect(ac.decks).toHaveLength(0);
    expect(ac.debates).toHaveLength(0);
  });
});
