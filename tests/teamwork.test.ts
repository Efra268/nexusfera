import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { fitMinutes } from '@nexusfera/modules/education/academic';
import { assembleDraft, citationsIn, mergeReferences } from '@nexusfera/modules/education/teamwork';
import { checkUpload, fitInside, kindOf, UPLOAD_LIMITS } from '../apps/web/lib/limits';
import { fakeAi, minorBirthdate, person } from './helpers';

const reply = (body: any) => {
  const sys: string = body.messages[0].content, user: string = body.messages.at(-1).content;
  if (sys.includes('one section of a group assignment')) return { text: user.includes('(Soto, 2019)') ? 'Texto reescrito sin la cita.' : `Versión formal: ${user}` };
  if (sys.includes('oral presentation')) return { text: JSON.stringify({ slides: [{ title: 'Inicio', bullets: ['a'], script: 'Buenos días', minutes: 1 }, { title: 'Desarrollo', bullets: ['b'], script: 'Explico', minutes: 1 }, { title: 'Cierre', bullets: [], script: 'Gracias', minutes: 1 }] }) };
  if (sys.includes('Ask ONE hard question')) return { text: JSON.stringify({ question: '¿Qué limitación tiene tu método?' }) };
  return { text: JSON.stringify({ score: 7, feedback: 'bien', better: 'añade un ejemplo' }) };
};
let ai: Awaited<ReturnType<typeof fakeAi>>;
beforeAll(async () => { ai = await fakeAi(reply); process.env.OPENAI_API_KEY = 'test'; process.env.OPENAI_BASE_URL = ai.url; });
afterAll(async () => { ai.close(); await closeDb(); });

describe('assembling the draft', () => {
  const parts = [
    { heading: 'Introducción', content: '# Introducción\nTexto uno (García, 2020).\n\n## Referencias\nGarcía, A. (2020). Aves del lago. *Revista*. https://doi.org/10.1000/abc', refs: '- Zúñiga, P. (2018). Otro estudio sobre ríos.' },
    { heading: 'Método', content: '## Detalle\nTexto dos.', refs: 'García, A. (2020). Aves del lago. Revista. https://doi.org/10.1000/ABC.\nZúñiga, P. (2018). Otro estudio sobre ríos.' },
    { heading: 'Pendiente', content: '  ', refs: '' },
  ];
  const out = assembleDraft('Trabajo', parts, 'Referencias', 'es');
  it('keeps each source once, sorted, whether it came from the box or from the text', () => {
    expect(out.references).toHaveLength(2);
    expect(out.references[0]).toMatch(/^García/);
    expect(out.markdown.match(/## Referencias/g)).toHaveLength(1);
    expect(mergeReferences(['Pérez, J. (2001). Un libro muy conocido. Editorial.', 'perez, j. (2001) Un libro muy conocido. editorial'])).toHaveLength(1);
    expect(mergeReferences(['Pérez, J. (2001). Un libro muy conocido.', 'Pérez, J. (2002). Un libro muy conocido.'])).toHaveLength(2);
  });
  it('gives one title per section, nests inner headings and names what is missing', () => {
    expect(out.markdown.match(/Introducción/g)).toHaveLength(1);
    expect(out.markdown).toContain('### Detalle');
    expect(out.missing).toEqual(['Pendiente']);
    expect(out.markdown).not.toContain('## Pendiente');
  });
  it('knows which citations a rewrite must keep', () => {
    expect(citationsIn('a (García, 2020) b Soto (2019) c [S1] d [enlace](http://x)')).toEqual(['(García, 2020)', '(2019)', '[S1]']);
  });
});

describe('sharing out a group assignment', () => {
  async function team() {
    const lead = await person(), mate = await person({ birthdate: minorBirthdate() }), outsider = await person();
    const { slug } = await lead.ok('POST', '/communities', { name: `Grupo ${lead.handle}`, description: '', topic: 'general', isPrivate: false });
    await mate.ok('POST', `/communities/${slug}/join`);
    const made = await lead.ok('POST', '/teamwork', { community: slug, title: 'Ensayo', headings: ['Uno', 'Dos'] });
    return { lead, mate, outsider, slug, id: made.work.id as string, sections: made.sections as any[] };
  }
  it('lets the coordinator assign and only the right person write and finish', async () => {
    const { lead, mate, outsider, slug, id, sections } = await team();
    const [one, two] = sections;
    expect((await outsider.call('GET', `/teamwork/${id}`)).status).toBe(404);
    expect((await outsider.call('GET', `/teamwork?community=${slug}`)).status).toBe(403);
    const url = (s: any) => `/teamwork/${id}/sections/${s.id}`;
    expect((await lead.call('PATCH', url(one), { version: 1, assignee: outsider.id })).data.error).toBe('not_member');
    let v = (await lead.ok('PATCH', url(one), { version: 1, assignee: mate.id, dueAt: '2027-01-10T12:00:00Z' })).sections[0];
    expect(v).toMatchObject({ assignee: mate.id, status: 'pending', version: 2 });
    expect((await mate.ok('GET', '/notifications'))[0].kind).toBe('work_assigned');
    // the old version no longer saves
    expect((await mate.call('PATCH', url(one), { version: 1, content: 'x' })).data.error).toBe('stale_version');
    v = (await mate.ok('PATCH', url(one), { version: 2, content: 'Mi parte', status: 'review' })).sections[0];
    expect((await mate.call('PATCH', url(one), { version: v.version, status: 'done' })).status).toBe(403);
    expect((await mate.call('PATCH', url(two), { version: 1, content: 'ajena' })).status).toBe(403);
    expect((await mate.call('PATCH', url(one), { version: v.version, heading: 'Otro' })).status).toBe(403);
    v = (await lead.ok('PATCH', url(one), { version: v.version, status: 'done' })).sections[0];
    expect((await mate.call('PATCH', url(one), { version: v.version, content: 'cambio tardío' })).status).toBe(403);
    // claiming a free section
    expect((await mate.ok('PATCH', url(two), { version: 1, assignee: mate.id })).sections[1].assignee).toBe(mate.id);
    expect((await mate.call('DELETE', `/teamwork/${id}`)).status).toBe(403);
    expect((await mate.ok('GET', `/teamwork?community=${slug}`))[0]).toMatchObject({ sections: 2, done: 1, mine: 1 });
    expect((await mate.ok('GET', '/me/export')).group_work.length).toBeGreaterThan(0);
  });
  it('unifies the tone but keeps the original wherever a citation would be lost', async () => {
    const { lead, mate, id, sections } = await team();
    await lead.ok('PATCH', `/teamwork/${id}/sections/${sections[0].id}`, { version: 1, content: 'Primera parte.' });
    await lead.ok('PATCH', `/teamwork/${id}/sections/${sections[1].id}`, { version: 1, content: 'Segunda (Soto, 2019).' });
    expect((await mate.call('POST', `/teamwork/${id}/unify`)).status).toBe(403);
    const r = await lead.ok('POST', `/teamwork/${id}/unify`);
    expect(r.markdown).toContain('Versión formal: Primera parte.');
    expect(r.markdown).toContain('Segunda (Soto, 2019).');
    expect(r.kept).toEqual(['Dos']);
    expect((await lead.ok('GET', `/teamwork/${id}`)).sections[0].content).toBe('Primera parte.'); // members' text untouched
  });
  it('works in a group chat and never in a direct one', async () => {
    const a = await person(), b = await person(), c = await person();
    const group = (await a.ok('POST', '/conversations', { kind: 'group', title: 'Equipo', members: [b.id] })).id;
    const made = await a.ok('POST', '/teamwork', { conversation: group, title: 'Chat', headings: ['Uno'] });
    expect((await b.ok('GET', `/teamwork/${made.work.id}`)).coordinator).toBe(false);
    expect((await c.call('GET', `/teamwork?conversation=${group}`)).status).toBe(404);
    const direct = (await a.ok('POST', '/conversations', { kind: 'direct', members: [b.id] })).id;
    expect((await a.call('POST', '/teamwork', { conversation: direct, title: 'No', headings: ['Uno'] })).status).toBe(404);
  });
  it('limits sections and sizes', async () => {
    const { lead, slug, id, sections } = await team();
    expect((await lead.call('POST', '/teamwork', { community: slug, title: 'Grande', headings: Array(16).fill('s') })).status).toBe(400);
    expect((await lead.call('PATCH', `/teamwork/${id}/sections/${sections[0].id}`, { version: 1, content: 'a'.repeat(20_001) })).status).toBe(400);
  });
});

describe('presentation and mock jury', () => {
  it('makes the slides last exactly the minutes asked', () => {
    for (const total of [3, 7, 10, 45]) {
      const out = fitMinutes([{ minutes: 2 }, { minutes: 5 }, { minutes: 1 }, { minutes: 9 }], total);
      expect(out.reduce((a, s) => a + s.minutes, 0)).toBe(total);
      expect(out.every((s) => s.minutes >= 0.5)).toBe(true);
    }
  });
  it('builds from a report, then questions and grades one answer at a time', async () => {
    const u = await person(), other = await person();
    const [r] = await q<{ id: string }>(`INSERT INTO academic_reports(user_id,title,topic,locale) VALUES ($1,'Lagos','Lagos','es') RETURNING id`, [u.id]);
    expect((await u.call('POST', '/academic/talks', { report_id: r.id, minutes: 10 })).data.error).toBe('talk_source'); // nothing written yet
    await q(`INSERT INTO academic_sections(report_id,position,heading,content) VALUES ($1,0,'Intro','Los lagos regulan el clima.')`, [r.id]);
    expect((await other.call('POST', '/academic/talks', { report_id: r.id, minutes: 10 })).status).toBe(404);
    expect((await u.call('POST', '/academic/talks', { report_id: r.id, minutes: 90 })).status).toBe(400);
    const talk = await u.ok('POST', '/academic/talks', { report_id: r.id, minutes: 10 });
    expect(talk.data.slides.reduce((a: number, s: any) => a + s.minutes, 0)).toBe(10);
    expect(JSON.stringify(talk)).not.toContain('regulan el clima'); // source text stays on the server
    const asked = await u.ok('POST', `/academic/talks/${talk.id}/question`);
    expect(asked.result.qa).toHaveLength(1);
    expect((await u.ok('POST', `/academic/talks/${talk.id}/question`)).result.qa).toHaveLength(1); // answer first
    const graded = await u.ok('POST', `/academic/talks/${talk.id}/answer`, { answer: 'La muestra es pequeña.' });
    expect(graded.result.qa[0]).toMatchObject({ score: 7, answer: 'La muestra es pequeña.' });
    expect((await u.call('POST', `/academic/talks/${talk.id}/answer`, { answer: 'otra' })).status).toBe(409);
  });
});

describe('upload limits in the browser', () => {
  it('rejects empty and oversized files before sending them', () => {
    expect(checkUpload('video', UPLOAD_LIMITS.video)).toBeNull();
    expect(checkUpload('video', UPLOAD_LIMITS.video + 1)).toBe('file_too_big');
    expect(checkUpload('image', 0)).toBe('empty_text');
    expect([kindOf('image/jpeg'), kindOf('image/gif'), kindOf('video/mp4')]).toEqual(['photo', 'image', 'video']);
    expect(fitInside(4000, 3000)).toEqual({ width: 1920, height: 1440 });
    expect(fitInside(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
