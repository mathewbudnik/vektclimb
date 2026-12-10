// Pure rules for the check-in line; the provider in CheckInStatus.tsx does the I/O.
import { DEFAULT_CONFIG, isGeoVerified } from "@vekt/engine";
import type { CheckInResponse, GeoFix } from "@vekt/shared";

export type CheckInState =
  "checked_in" | "not_checked_in" | "can_ask" | "location_off" | "unknown";
export type LocationPermission =
  "granted" | "prompt" | "denied" | "unsupported";

const RETRY_MS = 5 * 60_000;

/** True when no attempt has been made yet, or the last one was at least 5 minutes ago. */
export const nextAttemptDue = (
  lastAttemptAt: number | null,
  now: number,
): boolean => lastAttemptAt === null || now - lastAttemptAt >= RETRY_MS;

export function stateFrom(
  permission: LocationPermission,
  res: CheckInResponse | null,
): CheckInState {
  if (res?.state === "checked_in") return "checked_in";
  if (permission === "prompt") return "can_ask";
  if (permission === "denied" || permission === "unsupported")
    return "location_off";
  return res ? "not_checked_in" : "unknown";
}

/**
 * The answer of an attempt that tried for a position. With one, POST it. Without one while location is
 * allowed (the position timed out), GET still says whether today is already checked in. A refused or
 * dismissed prompt asks nothing: the permission alone decides the line.
 */
export async function answerFor(
  permission: LocationPermission,
  fix: GeoFix | null,
  post: (fix: GeoFix) => Promise<CheckInResponse | null>,
  get: () => Promise<CheckInResponse | null>,
): Promise<CheckInResponse | null> {
  if (fix) return post(fix);
  return permission === 'granted' ? get() : null;
}

/** After a request that threw or was not ok: keep the line that shows; with none yet, Not checked in rather than nothing. */
export const shownAfterFailure = (shown: CheckInState): CheckInState => (shown === 'unknown' ? 'not_checked_in' : shown);

/**
 * The words of the check-in line. `compact` is the map's caption under the gym's name, so it doesn't repeat
 * the name; the log sheet names the gym and says what to do about location. `unsupported`: the browser has no
 * location at all (only the sheet tells it apart).
 */
export function checkInLabel(
  state: CheckInState,
  { gymName, compact, unsupported }: { gymName: string; compact: boolean; unsupported: boolean },
): string | null {
  if (state === 'unknown') return null;
  if (state === 'checked_in') return compact ? 'Checked in' : `Checked in at ${gymName}`;
  if (state !== 'location_off') return 'Not checked in';
  if (compact) return 'Location is off';
  return unsupported ? 'Location is not available in this browser.' : 'Location is off. Allow it in your browser settings.';
}

/** A run's result counts only if no gym switch, sign-in change or tap has started a newer generation. */
export const shouldApply = (runGeneration: number, currentGeneration: number): boolean => runGeneration === currentGeneration;

/** What is stored about today's check-in: the gym's own calendar day, as the server reported it. */
export type StoredCheckIn = { day: string } | null;

/**
 * Folds one answer into the stored check-in. A checked_in for day D stays until a successful answer
 * carries another day; not_at_gym, closed and a failed request (res null) never downgrade it.
 */
export function reduceCheckIn(
  stored: StoredCheckIn,
  next: CheckInState,
  res: CheckInResponse | null,
): { state: CheckInState; stored: StoredCheckIn } {
  if (res?.state === 'checked_in') return { state: 'checked_in', stored: { day: res.day } };
  if (stored && (res === null || res.day === stored.day)) return { state: 'checked_in', stored };
  return { state: next, stored: null };
}

/** Which day a LOG is for: 'today', or an earlier calendar day as YYYY-MM-DD in the gym's zone. */
export type LogWhen = 'today' | string;

const DAY_MS = 86_400_000;
/** How far back a send may be dated: one inside the You window of 84 days, so it always shows there (the server refuses older with bad_day). */
export const LOG_BACK_DAYS = 83;

/** The calendar day (YYYY-MM-DD) `ms` falls on in `tz`. */
const dayIn = (ms: number, tz: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

/** A calendar day moved by `n` days. Dates are noon UTC, so no zone or DST can shift the result. */
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** The gym's local today, whatever zone the phone is in. */
export const gymToday = (tz: string, now: number = Date.now()): string => dayIn(now, tz);

/** The picked day, or today when it falls before the earliest day now allowed (a newer climb marked after the pick). */
export const clampWhen = (when: LogWhen, min: string): LogWhen => (when !== 'today' && when < min ? 'today' : when);

/** The `day` sent with a log: undefined for today (the send then behaves as before), else the picked day. */
export const dayFor = (when: LogWhen, tz: string, now: number = Date.now()): string | undefined =>
  when === 'today' || when === gymToday(tz, now) ? undefined : when;

/** The earliest day the picker offers: the later of the climb's set start day and 83 days back. */
export const earliestDay = (setAt: number | null, tz: string, now: number = Date.now()): string => {
  const back = addDays(gymToday(tz, now), -LOG_BACK_DAYS);
  const set = setAt === null ? back : dayIn(setAt, tz);
  return set > back ? set : back;
};

/** True when the position is one the server would accept as at the gym (the same check as POST /api/checkin). */
export const fixAtGym = (fix: GeoFix | null, gym: { lat: number; lng: number }): boolean =>
  isGeoVerified(fix, gym, DEFAULT_CONFIG);

/**
 * A log takes territory only for today, and only when the gym has seen the climber (a check-in) or a position
 * just read puts the phone at the gym while it is open (`closed`: the last check-in answer said closed).
 */
export const canTake = (state: CheckInState, when: LogWhen, atGym: boolean, closed: boolean): boolean =>
  when === 'today' && (state === 'checked_in' || (atGym && !closed));
