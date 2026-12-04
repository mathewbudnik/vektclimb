import { describe, expect, it } from "vitest";
import { canTake, fixAtGym, nextAttemptDue, reduceCheckIn, shouldApply, stateFrom, tappedAtFor } from "./checkIn";

const res = (state: "checked_in" | "not_at_gym" | "closed") => ({
  state,
  day: "2026-12-03",
});

describe("nextAttemptDue", () => {
  it("is due when never attempted", () =>
    expect(nextAttemptDue(null, 1000)).toBe(true));
  it("is not due at 4 min 59 s", () =>
    expect(nextAttemptDue(0, 299_000)).toBe(false));
  it("is due at 5 min", () => expect(nextAttemptDue(0, 300_000)).toBe(true));
});

describe("stateFrom", () => {
  it("prompt gives can_ask", () =>
    expect(stateFrom("prompt", null)).toBe("can_ask"));
  it("prompt with not_at_gym stays can_ask", () =>
    expect(stateFrom("prompt", res("not_at_gym"))).toBe("can_ask"));
  it("denied gives location_off", () =>
    expect(stateFrom("denied", null)).toBe("location_off"));
  it("unsupported gives location_off", () =>
    expect(stateFrom("unsupported", null)).toBe("location_off"));
  it("checked_in wins whatever the permission", () => {
    for (const p of ["granted", "prompt", "denied", "unsupported"] as const)
      expect(stateFrom(p, res("checked_in"))).toBe("checked_in");
  });
  it("granted with not_at_gym or closed is not_checked_in", () => {
    expect(stateFrom("granted", res("not_at_gym"))).toBe("not_checked_in");
    expect(stateFrom("granted", res("closed"))).toBe("not_checked_in");
  });
  it("granted with null is unknown", () =>
    expect(stateFrom("granted", null)).toBe("unknown"));
});

describe('shouldApply', () => {
  it('applies the current generation', () => expect(shouldApply(3, 3)).toBe(true));
  it('drops a stale generation', () => expect(shouldApply(2, 3)).toBe(false));
});

describe('reduceCheckIn', () => {
  const stored = { day: '2026-12-03' };
  it('a checked_in answer stores its day', () => {
    expect(reduceCheckIn(null, 'checked_in', res('checked_in'))).toEqual({ state: 'checked_in', stored });
  });
  it('survives not_at_gym and closed with the same day', () => {
    expect(reduceCheckIn(stored, 'not_checked_in', res('not_at_gym')).state).toBe('checked_in');
    expect(reduceCheckIn(stored, 'not_checked_in', res('closed')).state).toBe('checked_in');
  });
  it('survives a failed request', () => {
    expect(reduceCheckIn(stored, 'unknown', null)).toEqual({ state: 'checked_in', stored });
  });
  it('a response with a different day replaces it', () => {
    expect(reduceCheckIn(stored, 'not_checked_in', { state: 'not_at_gym', day: '2026-12-04' })).toEqual({ state: 'not_checked_in', stored: null });
  });
  it('a reset (null stored) takes the next state', () => {
    expect(reduceCheckIn(null, 'can_ask', null)).toEqual({ state: 'can_ask', stored: null });
  });
});

describe("canTake", () => {
  it("is true today when checked in, with or without a position at the gym", () => {
    expect(canTake("checked_in", "today", false)).toBe(true);
    expect(canTake("checked_in", "today", true)).toBe(true);
  });
  it("is true today at the gym and no check-in", () =>
    expect(canTake("not_checked_in", "today", true)).toBe(true));
  it("is false today with neither a check-in nor a position at the gym", () => {
    expect(canTake("not_checked_in", "today", false)).toBe(false);
    expect(canTake("can_ask", "today", false)).toBe(false);
    expect(canTake("unknown", "today", false)).toBe(false);
  });
  it("is false for yesterday, whatever the state", () => {
    expect(canTake("checked_in", "yesterday", true)).toBe(false);
    expect(canTake("not_checked_in", "yesterday", true)).toBe(false);
  });
});

describe("tappedAtFor", () => {
  const now = new Date(2026, 11, 3, 15, 30).getTime();
  it("is now for today", () => expect(tappedAtFor("today", now)).toBe(now));
  it("is local midnight minus 60 s for yesterday", () =>
    expect(tappedAtFor("yesterday", now)).toBe(new Date(2026, 11, 3).getTime() - 60_000));
});

describe("fixAtGym", () => {
  const gym = { lat: 29.7712244, lng: -95.3774621 };
  it("is true for a position at the gym", () =>
    expect(fixAtGym({ lat: 29.7712, lng: -95.3774, accuracy: 20 }, gym)).toBe(true));
  it("is false for a position about 12 km away", () =>
    expect(fixAtGym({ lat: 29.8792, lng: -95.3774, accuracy: 20 }, gym)).toBe(false));
  it("is false without a position", () => expect(fixAtGym(null, gym)).toBe(false));
});
