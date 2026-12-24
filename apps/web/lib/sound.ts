// Gentle in-app notification chimes, generated with the Web Audio API so no audio file ships.
// The chosen tone lives on the device (localStorage); it plays when a new alert arrives while the
// app is open. Background push alerts use the operating system's own sound instead.
export type Tone = 'soft' | 'bell' | 'bubble' | 'off';
export const TONES: Tone[] = ['soft', 'bell', 'bubble', 'off'];
const KEY = 'nx-tone';

export const getTone = (): Tone => {
  try { const t = localStorage.getItem(KEY) as Tone | null; return t && TONES.includes(t) ? t : 'soft'; } catch { return 'soft'; }
};
export const setTone = (t: Tone) => { try { localStorage.setItem(KEY, t); } catch { /* private mode */ } };

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try { ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); return ctx; } catch { return null; }
}

const NOTES: Record<Exclude<Tone, 'off'>, { f: number; at: number }[]> = {
  soft: [{ f: 659.25, at: 0 }, { f: 880, at: 0.12 }],   // a calm rising two-note
  bell: [{ f: 987.77, at: 0 }, { f: 1318.5, at: 0.09 }], // a bright little bell
  bubble: [{ f: 523.25, at: 0 }, { f: 784, at: 0.06 }],  // a quick, soft pop
};

/** Play the given (or saved) tone: a short, quiet chime with a soft envelope so it never startles. */
export function playTone(tone: Tone = getTone()) {
  if (tone === 'off') return;
  const ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const now = ac.currentTime;
  for (const n of NOTES[tone]) {
    const o = ac.createOscillator(), g = ac.createGain(), s = now + n.at;
    o.type = 'sine';
    o.frequency.value = n.f;
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(0.13, s + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.32);
    o.connect(g).connect(ac.destination);
    o.start(s);
    o.stop(s + 0.34);
  }
}
