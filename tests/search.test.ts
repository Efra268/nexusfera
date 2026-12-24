import { afterAll, describe, expect, it } from 'vitest';
import { closeDb } from '@nexusfera/database/client';
import { person } from './helpers';

afterAll(closeDb);

describe('hybrid search (pgvector + tsvector)', () => {
  it('finds public communities by keyword, incl. words only in the description, and hides private ones', async () => {
    const a = await person();
    await a.ok('POST', '/communities', { name: 'Astronomía amateur', description: 'Observamos estrellas, planetas y galaxias', topic: 'science', isPrivate: false });
    await a.ok('POST', '/communities', { name: 'Círculo privado', description: 'Solo miembros, también estrellas', topic: 'science', isPrivate: true });

    const r = await a.ok('GET', '/search?q=estrellas');
    expect(r.communities.map((c: any) => c.name)).toContain('Astronomía amateur');
    expect(r.communities.some((c: any) => c.name === 'Círculo privado')).toBe(false);

    const r2 = await a.ok('GET', '/search?q=galaxias'); // word appears only in the description
    expect(r2.communities.map((c: any) => c.name)).toContain('Astronomía amateur');
  });

  it('searches only my own study materials', async () => {
    const [a, b] = [await person(), await person()];
    const txt = new TextEncoder().encode('La fotosíntesis convierte la luz solar en energía química en las plantas. Intervienen la clorofila y los cloroplastos.');
    await a.ok('POST', '/learn/materials?subject=Biolog%C3%ADa&title=Fotos%C3%ADntesis', txt);

    const mine = await a.ok('GET', '/learn/materials/search?q=clorofila');
    expect(mine.map((m: any) => m.title)).toContain('Fotosíntesis');

    const other = await b.ok('GET', '/learn/materials/search?q=clorofila');
    expect(other).toHaveLength(0);
  });
});
