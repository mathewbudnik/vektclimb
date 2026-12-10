// K25: a rest timer per climb, kept on this device only. Time is always now minus a stored start time,
// so it stays right through a screen lock, the app going to the background, a reload or the app being killed.
export type TimerState = { startedAt: number | null; carriedMs: number; restMs: number | null };
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const MAX_MS = 6 * 60 * 60 * 1000;
export const REST_PRESETS_MS = [180_000] as const;
export const IDLE: TimerState = { startedAt: null, carriedMs: 0, restMs: null };
export const timerKey = (climbId: string): string => `vekt.timer.${climbId}`;

export const isRunning = (s: TimerState): boolean => s.startedAt !== null;
export const isIdle = (s: TimerState): boolean => s.startedAt === null && s.carriedMs === 0 && s.restMs === null;

/** carriedMs + max(0, now - startedAt), capped at MAX_MS. */
export function elapsedMs(s: TimerState, now: number): number {
  const run = s.startedAt === null ? 0 : Math.max(0, now - s.startedAt);
  return Math.min(MAX_MS, s.carriedMs + run);
}

/** null when not a rest; else max(0, restMs - elapsed). */
export function remainingMs(s: TimerState, now: number): number | null {
  return s.restMs === null ? null : Math.max(0, s.restMs - elapsedMs(s, now));
}

/** From idle or paused: startedAt = now (carriedMs and restMs kept). Already running: unchanged. */
export function start(s: TimerState, now: number): TimerState {
  return isRunning(s) ? s : { ...s, startedAt: now };
}

const isPreset = (n: number): boolean => (REST_PRESETS_MS as readonly number[]).includes(n);

/** A fresh countdown: { startedAt: now, carriedMs: 0, restMs }. Throws if restMs isn't in REST_PRESETS_MS. */
export function startRest(now: number, restMs: number): TimerState {
  if (!isPreset(restMs)) throw new Error(`Not a rest preset: ${restMs}`);
  return { startedAt: now, carriedMs: 0, restMs };
}

/** Running: carriedMs = elapsedMs(s, now), startedAt = null. Not running: unchanged. */
export function pause(s: TimerState, now: number): TimerState {
  return isRunning(s) ? { ...s, startedAt: null, carriedMs: elapsedMs(s, now) } : s;
}

/** m:ss below an hour, h:mm:ss from an hour; input in ms, clamped to [0, MAX_MS]; `up` rounds seconds up (countdown). */
export function clockText(ms: number, round: 'down' | 'up' = 'down'): string {
  const clamped = Number.isNaN(ms) ? 0 : Math.min(MAX_MS, Math.max(0, ms));
  const secs = round === 'up' ? Math.ceil(clamped / 1000) : Math.floor(clamped / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const ss = String(secs % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Anything not exactly valid (see Rulings), or a running timer older than MAX_MS, is IDLE. Never throws. */
export function parseTimer(raw: string | null, now: number): TimerState {
  if (raw === null) return IDLE;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return IDLE;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return IDLE;
  const get = (k: string): unknown => (Object.hasOwn(v as object, k) ? (v as Record<string, unknown>)[k] : undefined);
  if (get('v') !== 1) return IDLE;
  const startedAt = get('startedAt');
  const carriedMs = get('carriedMs');
  const restMs = get('restMs');
  if (startedAt !== null && !(isNum(startedAt) && startedAt > 0)) return IDLE;
  if (!isNum(carriedMs) || carriedMs < 0 || carriedMs > MAX_MS) return IDLE;
  if (restMs !== null && !(isNum(restMs) && isPreset(restMs))) return IDLE;
  if (startedAt !== null && Math.abs(now - startedAt) > MAX_MS) return IDLE;
  return { startedAt, carriedMs, restMs };
}

export const serializeTimer = (s: TimerState): string => JSON.stringify({ v: 1, ...s });

/** localStorage, or null when even reading the global throws (older private modes). */
export function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Storage with a per-page-session memory in front; every storage call is try/catch. */
export function timerStore(storage: StorageLike | null): {
  read(climbId: string, now: number): TimerState;
  write(climbId: string, s: TimerState): void;
} {
  const memory = new Map<string, TimerState>();
  const attempt = (fn: (st: StorageLike) => void): void => {
    if (!storage) return;
    try {
      fn(storage);
    } catch {
      /* private mode or full: the memory copy carries on */
    }
  };
  return {
    read(climbId, now) {
      const key = timerKey(climbId);
      const held = memory.get(key);
      if (held) return held;
      let stored: string | null = null;
      attempt((st) => {
        stored = st.getItem(key);
      });
      const s = parseTimer(stored, now);
      if (stored !== null && isIdle(s)) attempt((st) => st.removeItem(key));
      if (!isIdle(s)) memory.set(key, s);
      return s;
    },
    write(climbId, s) {
      const key = timerKey(climbId);
      if (isIdle(s)) {
        memory.delete(key);
        attempt((st) => st.removeItem(key));
      } else {
        memory.set(key, s);
        attempt((st) => st.setItem(key, serializeTimer(s)));
      }
    },
  };
}
