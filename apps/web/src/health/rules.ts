// Which VEKT sessions go to Apple Health, and when (spec 2026-12-06-apple-health-design §4). Pure: no Capacitor here.
import type { GymSlug, PlayerSession, SessionDetail } from '@vekt/shared';

const MIN = 60_000;
/** Shorter than this isn't written (the session page's MIN_VISIT_MINUTES). */
const MIN_MS = 10 * MIN;
/** A session counts as over this long after its last send or check-in sighting. */
const SETTLE_MS = 60 * MIN;
/** Turning it on also writes the session that ended up to a day before. */
const BACKFILL_MS = 24 * 60 * MIN;

/** Own workouts this recent are re-checked for a Watch workout that arrived later. */
export const RETRACT_MS = 48 * 60 * MIN;

/** On the phone only (Preferences). `written` is keyed by sync id. `skipped: 'watch'`: another climbing workout covers it, so VEKT wrote none. */
export type Ledger = {
  on: boolean;
  since: number;
  written: Record<string, { start: number; end: number; version: number; skipped?: 'watch' }>;
};

/** A climbing workout in Health that VEKT's phone sync didn't write: the VEKT Watch, Apple's Workout app, any other app. It wins. */
export const isOtherWorkout = (w: { syncId?: string }): boolean => !w.syncId?.startsWith('vekt:');
export const EMPTY_LEDGER: Ledger = { on: false, since: 0, written: {} };

export type Window = { start: number; end: number };
export type Due = Window & { syncId: string; version: number; gym: GymSlug };

/** First send or check-in to last send or check-in. */
export const windowOf = (s: Pick<PlayerSession, 'start' | 'end' | 'seenFrom' | 'seenTo'>): Window => ({
  start: Math.min(s.start, s.seenFrom ?? s.start),
  end: Math.max(s.end, s.seenTo ?? s.end),
});

/** Per account, so two climbers on one phone never replace each other's workouts. */
export const syncIdOf = (userId: string, gym: string, day: string): string => `vekt:${userId}:${gym}:${day}`;

export function dueWorkouts(sessions: PlayerSession[], userId: string, ledger: Ledger, now: number): Due[] {
  if (!ledger.on) return [];
  const due: Due[] = [];
  for (const s of sessions) {
    const w = windowOf(s);
    if (w.end - w.start < MIN_MS || now - w.end < SETTLE_MS || w.end < ledger.since - BACKFILL_MS) continue;
    const syncId = syncIdOf(userId, s.gym, s.day);
    const prev = ledger.written[syncId];
    if (prev && prev.start === w.start && prev.end === w.end) continue;
    due.push({ syncId, gym: s.gym, ...w, version: (prev?.version ?? 0) + 1 });
  }
  return due;
}

/** The window to read heart rate in for a session page: the one written to Health, else the page's own times. */
export function heartWindow(d: Pick<SessionDetail, 'id' | 'startAt' | 'minutes'> & { climbs: { at: number }[] }, ledger: Ledger): Window | null {
  const written = ledger.written[`vekt:${d.id}`];
  if (written) return { start: written.start, end: written.end };
  const times = [d.startAt, ...d.climbs.map((c) => c.at), ...(d.minutes != null ? [d.startAt + d.minutes * MIN] : [])];
  const w = { start: Math.min(...times), end: Math.max(...times) };
  return w.end - w.start < MIN_MS ? null : w;
}
