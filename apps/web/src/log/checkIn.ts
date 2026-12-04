// Pure rules for the check-in line; the provider in CheckInStatus.tsx does the I/O.
import type { CheckInResponse } from "@vekt/shared";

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

/** A checked_in stored for today stays; a later answer never downgrades it. A new day starts fresh. */
export function keepCheckedIn(
  stored: { state: CheckInState; day: string } | null,
  next: CheckInState,
  today: string,
): CheckInState {
  return stored?.state === "checked_in" && stored.day === today
    ? "checked_in"
    : next;
}

/** The device's local calendar day, YYYY-MM-DD. */
export function localDay(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
