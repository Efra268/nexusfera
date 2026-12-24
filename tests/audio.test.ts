import { afterAll, describe, expect, it } from 'vitest';
import { closeDb, q } from '@nexusfera/database/client';
import { drainJobs } from '@nexusfera/core/jobs/queue';
import { person } from './helpers';

afterAll(closeDb);

// A minimal but valid WAV container so sniffAudio recognises it.
const wav = () => new Uint8Array(Buffer.concat([Buffer.from('RIFF\u0000\u0000\u0000\u0000WAVEfmt '), Buffer.alloc(64)]));

describe('voice notes', () => {
  it('stores a voice note as audio and queues transcription (no key → no subtitles, no crash)', async () => {
    const a = await person();
    const m = await a.ok('POST', '/media/audio', wav());
    expect(m.kind).toBe('audio');

    await drainJobs(); // runs audio.transcribe; with no GROQ_API_KEY it is a safe no-op
    const [row] = await q('SELECT kind, transcript FROM media WHERE id=$1', [m.id]);
    expect(row.kind).toBe('audio');
    expect(row.transcript).toBeNull();
  });

  it('attaches a voice note to a post, exposing its kind and transcript field', async () => {
    const a = await person();
    const m = await a.ok('POST', '/media/audio', wav());
    const p = await a.ok('POST', '/posts', { body: 'Nota de voz', media: [m.id] });
    expect(p.media[0].kind).toBe('audio');
    expect(p.media[0]).toHaveProperty('transcript');
  });

  it('rejects a non-audio file on the audio endpoint', async () => {
    const a = await person();
    const r = await a.call('POST', '/media/audio', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
    expect(r.status).toBe(415);
  });
});
