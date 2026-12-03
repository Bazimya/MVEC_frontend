// A short, soft two-note chime made with the browser's own audio (no sound file to ship).
// Browsers only allow sound after the person has touched the page; until then a play is
// quietly skipped (the bell still tilts and the badge still shows).
const KEY = 'ikiguzi_sound_muted';

export const isMuted = () => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
export const setMuted = (muted) => {
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* storage unavailable: stays unmuted for this visit */ }
};

let ctx = null;
let lastAt = 0;

/** Plays the chime once. Never throws; does nothing when muted or not yet allowed. */
export function playChime() {
  if (isMuted()) return false;
  const now = Date.now();
  // A burst of notifications makes one sound, not a stutter.
  if (now - lastAt < 1500) return false;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state !== 'running') return false; // no user gesture yet: autoplay is blocked
    const t = ctx.currentTime;
    [[880, 0], [1318.5, 0.14]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.12, t + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.4);
    });
    lastAt = now;
    return true;
  } catch {
    return false;
  }
}
