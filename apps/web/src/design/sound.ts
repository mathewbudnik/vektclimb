// The capture's sounds (owner, 2026-12-29; sources in sounds/README.md). Web Audio, which an iPhone mutes with its silent switch and
// mixes with whatever music is playing. A phone only allows sound after a touch and keeps its speaker awake while a context runs, so
// the context is made on the first touch, woken when a finger lands on a climb, and put back to sleep when nothing has played.
import pickUrl from './sounds/pick.flac?url';
import sendUrl from './sounds/send.flac?url';
import takeUrl from './sounds/take.flac?url';

const URLS = { send: sendUrl, pick: pickUrl, take: takeUrl };
export type SoundName = keyof typeof URLS;

/** Semitones each climb's pop is moved by: small steps round one note, never a scale (the order the owner picked it in, 2026-12-29). */
const WANDER = [0, -1, 0.5, 0, -0.5, 1, -1.5, 0, 0.5, -1];
/** The speed to play the `i`th climb's pop at. */
export const pickRate = (i: number): number => 2 ** (WANDER[i % WANDER.length]! / 12);
/** Seconds into `take` that its hit lands: the climbs snapping together come before it. */
export const TAKE_LEAD = 0.135;
/** A sound that could not start within this long is dropped: late is worse than silent. */
const LATE_MS = 120;
const SLEEP_MS = 6000;

let ctx: AudioContext | null = null;
/** The phone has let sound out once; from then on it can be woken without a touch. */
let unlocked = false;
let sleep: ReturnType<typeof setTimeout> | undefined;
const files: Partial<Record<SoundName, ArrayBuffer>> = {};
const ready: Partial<Record<SoundName, AudioBuffer>> = {};

const decode = (name: SoundName) => {
  const bytes = files[name];
  if (!ctx || !bytes || ready[name]) return;
  ctx.decodeAudioData(bytes.slice(0)).then((b) => { ready[name] = b; }, () => {});
};

function wake(): void {
  try {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      for (const name of Object.keys(URLS) as SoundName[]) decode(name);
    }
    if (ctx.state !== 'running') ctx.resume().then(() => { unlocked = true; }, () => {});
    clearTimeout(sleep);
    sleep = setTimeout(() => { ctx?.suspend().catch(() => {}); }, SLEEP_MS);
  } catch {
    // No Web Audio: stay silent.
  }
}

/** Gets the sounds ready while the Territory map is up. Returns what undoes it. */
export function armSounds(): () => void {
  for (const name of Object.keys(URLS) as SoundName[]) {
    if (files[name]) continue;
    // No check of the status: the iPhone app serves these files without one. Anything that is not sound fails to decode.
    fetch(URLS[name]).then((r) => r.arrayBuffer()).then((b) => { files[name] = b; decode(name); }).catch(() => {});
  }
  // iPhones count a finger lifting, not landing, as the touch that allows sound, and not after a drag: try until one works.
  const up = () => { if (!unlocked) wake(); };
  const down = (e: Event) => { if (ctx && (e.target as Element | null)?.closest?.('[data-climb-id]')) wake(); };
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointerdown', down, true);
  return () => {
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('pointerdown', down, true);
    clearTimeout(sleep);
    sleep = setTimeout(() => { ctx?.suspend().catch(() => {}); }, SLEEP_MS);
  };
}

/** Plays a sound now, at `rate` times its speed. Returns what cuts it short. Silent when it is not ready. */
export function playSound(name: SoundName, rate = 1): () => void {
  const c = ctx;
  const buffer = ready[name];
  if (!c || !buffer || document.hidden) return () => {};
  const asked = performance.now();
  let cut = false;
  let quiet = () => {};
  const start = () => {
    if (cut || c.state !== 'running' || performance.now() - asked > LATE_MS) return;
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buffer;
    src.connect(gain).connect(c.destination);
    src.playbackRate.value = rate;
    src.start();
    quiet = () => {
      gain.gain.setTargetAtTime(0, c.currentTime, 0.02);
      src.stop(c.currentTime + 0.12);
    };
  };
  const running = c.state === 'running';
  wake();
  if (running) start();
  else c.resume().then(start, () => {});
  return () => { cut = true; quiet(); };
}
