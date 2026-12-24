import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { person } from './helpers';

afterAll(closeDb);

describe('flashcards (SM-2)', () => {
  it('creates a deck, adds cards and lists them', async () => {
    const a = await person();
    const deck = await a.ok('POST', '/learn/decks', { title: 'Biología' });
    await a.ok('POST', `/learn/decks/${deck.id}/cards`, { front: '¿Qué es la mitosis?', back: 'División celular' });
    await a.ok('POST', `/learn/decks/${deck.id}/cards`, { front: 'ADN', back: 'Ácido desoxirribonucleico' });
    const full = await a.ok('GET', `/learn/decks/${deck.id}`);
    expect(full.cards).toHaveLength(2);
    expect(full.cards[0].due_now).toBe(true); // brand-new cards are due immediately
  });

  it('schedules reviews further out on success and resets on failure, and bumps the streak', async () => {
    const a = await person();
    const deck = await a.ok('POST', '/learn/decks', { title: 'Historia' });
    const card = await a.ok('POST', `/learn/decks/${deck.id}/cards`, { front: '1789', back: 'Revolución francesa' });

    const r1 = await a.ok('POST', `/learn/cards/${card.id}/review`, { grade: 5 });
    expect(r1.reps).toBe(1);
    expect(r1.interval_days).toBe(1);
    expect(r1.streak.current).toBeGreaterThanOrEqual(1);

    const r2 = await a.ok('POST', `/learn/cards/${card.id}/review`, { grade: 5 });
    expect(r2.reps).toBe(2);
    expect(r2.interval_days).toBe(6); // second success jumps to six days

    // Now not due, so the study session is empty.
    expect(await a.ok('GET', `/learn/decks/${deck.id}/due`)).toHaveLength(0);

    const r3 = await a.ok('POST', `/learn/cards/${card.id}/review`, { grade: 1 });
    expect(r3.reps).toBe(0); // forgetting resets the schedule
    expect(r3.interval_days).toBe(1);
  });

  it('shares a deck into a community and lets a member clone it', async () => {
    const [a, b] = [await person(), await person()];
    const { slug } = await a.ok('POST', '/communities', { name: 'Estudio Mates', description: 'Repasamos juntos', topic: 'math', isPrivate: false });
    await b.ok('POST', `/communities/${slug}/join`, {});
    const deck = await a.ok('POST', '/learn/decks', { title: 'Álgebra' });
    await a.ok('POST', `/learn/decks/${deck.id}/cards`, { front: 'x+x', back: '2x' });
    await a.ok('POST', `/learn/decks/${deck.id}/share`, { slug });

    const shared = await b.ok('GET', `/communities/${slug}/decks`);
    expect(shared.map((d: any) => d.id)).toContain(deck.id);

    const mine = await b.ok('POST', `/learn/decks/${deck.id}/clone`, {});
    expect(mine.id).not.toBe(deck.id);
    expect(mine.cards).toHaveLength(1);
    // The clone belongs to b now.
    expect((await b.ok('GET', '/learn/decks')).decks.map((d: any) => d.id)).toContain(mine.id);
    // A non-member cannot see the community's decks.
    const c = await person();
    expect((await c.call('GET', `/communities/${slug}/decks`)).status).toBe(403);
  });
});
