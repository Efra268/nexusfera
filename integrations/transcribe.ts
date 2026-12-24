/**
 * Speech-to-text for voice notes, via Groq's OpenAI-compatible Whisper endpoint.
 * Best-effort: with no GROQ_API_KEY it returns null, so a voice note is still stored and played,
 * just without subtitles until a key is configured.
 */
export type Transcript = { text: string; lang: string | null };

export async function transcribe(bytes: Uint8Array, mime: string): Promise<Transcript | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key || process.env.WHISPER_MODEL === 'off') return null;
  const base = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
  const model = process.env.WHISPER_MODEL || 'whisper-large-v3';
  const ext = mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : mime.includes('mp4') ? 'm4a' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart], { type: mime }), `audio.${ext}`);
  form.append('model', model);
  form.append('response_format', 'verbose_json');
  try {
    const r = await fetch(`${base}/audio/transcriptions`, {
      method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) { console.error('[transcribe] groq', r.status); return null; }
    const j = await r.json() as { text?: string; language?: string };
    const text = (j.text ?? '').trim();
    return text ? { text: text.slice(0, 8000), lang: j.language ?? null } : null;
  } catch (e) { console.error('[transcribe] groq', (e as Error).message); return null; }
}
