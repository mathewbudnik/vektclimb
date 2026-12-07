// Writes finished VEKT sessions to Apple Health (spec 2026-12-06-apple-health-design §4). Runs on the phone at start,
// each time the app comes back, and when the switch is turned on. It only reads from the worker; nothing from Health goes back.
import { gymInfo, type PlayerSession } from '@vekt/shared';
import { isNative } from '../native/platform';
import { healthStatus, requestHealth, saveWorkout, type HealthStatus } from './bridge';
import { readLedger, writeLedger } from './ledger';
import { dueWorkouts } from './rules';

const getJson = async <T,>(path: string): Promise<T | null> => {
  const res = await fetch(path, { credentials: 'same-origin' });
  return res.ok ? ((await res.json()) as T) : null;
};

async function run(now: number): Promise<number> {
  let ledger = await readLedger();
  if (!ledger.on || (await healthStatus()) !== 'authorized') return 0;
  const me = await getJson<{ id: string }>('/api/me');
  if (!me?.id) return 0;
  const data = await getJson<{ sessions: PlayerSession[] }>('/api/me/sessions');
  if (!data) return 0;
  let written = 0;
  for (const w of dueWorkouts(data.sessions, me.id, ledger, now)) {
    await saveWorkout({ ...w, brand: gymInfo(w.gym).name });
    // Re-read so a switch turned off meanwhile stays off; save after each write so a crash never writes twice.
    const fresh = await readLedger();
    ledger = { ...fresh, written: { ...fresh.written, [w.syncId]: { start: w.start, end: w.end, version: w.version } } };
    await writeLedger(ledger);
    written += 1;
  }
  return written;
}

let inFlight: Promise<number> | null = null;

/** How many workouts were written. Never throws: Health is a side effect, not something to show an error for. */
export const syncHealth = (now: number = Date.now()): Promise<number> => {
  inFlight ??= run(now)
    .catch(() => 0)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
};

/** Turns the switch on (asking HealthKit the first time) or off. Answers the status the switch should show. */
export async function setHealthOn(on: boolean, now: number = Date.now()): Promise<HealthStatus> {
  const ledger = await readLedger();
  if (!on) {
    await writeLedger({ ...ledger, on: false });
    return healthStatus();
  }
  const status = await requestHealth();
  if (status !== 'authorized') return status;
  await writeLedger({ ...ledger, on: true, since: ledger.since || now });
  void syncHealth(now);
  return status;
}

export const installHealthSync = (): void => {
  if (!isNative()) return;
  void syncHealth();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncHealth();
  });
};
