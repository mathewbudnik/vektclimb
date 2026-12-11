import { describe, expect, it } from "vitest";
import { answerFor, canTake, checkInLabel, fixAtGym, nextAttemptDue, reduceCheckIn, shouldApply, shownAfterFailure, stateFrom, dayFor, earliestDay, gymToday, clampWhen } from "./checkIn";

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
    expect(canTake("checked_in", "today", false, false)).toBe(true);
    expect(canTake("checked_in", "today", true, false)).toBe(true);
  });
  it("is true today at the gym and no check-in", () =>
    expect(canTake("not_checked_in", "today", true, false)).toBe(true));
  it("is false today with neither a check-in nor a position at the gym", () => {
    expect(canTake("not_checked_in", "today", false, false)).toBe(false);
    expect(canTake("can_ask", "today", false, false)).toBe(false);
    expect(canTake("unknown", "today", false, false)).toBe(false);
  });
  it("is false for any picked day, whatever the state", () => {
    expect(canTake("checked_in", "2026-12-02", true, false)).toBe(false);
    expect(canTake("not_checked_in", "2026-12-02", true, false)).toBe(false);
  });
  it("is false at the gym while it is closed and not checked in", () =>
    expect(canTake("not_checked_in", "today", true, true)).toBe(false));
  it("is true while closed when already checked in today", () =>
    expect(canTake("checked_in", "today", true, true)).toBe(true));
});

describe("answerFor (one attempt that tried for a position)", () => {
  const post = async () => res("checked_in");
  it("posts the position when there is one", async () =>
    expect(await answerFor("granted", { lat: 1, lng: 2, accuracy: 10 }, post, async () => res("not_at_gym"))).toEqual(res("checked_in")));
  it("location allowed but no position (a timeout), GET not_at_gym: not_checked_in", async () => {
    const answer = await answerFor("granted", null, post, async () => res("not_at_gym"));
    expect(stateFrom("granted", answer)).toBe("not_checked_in");
  });
  it("location allowed but no position, GET checked_in: checked_in", async () => {
    const answer = await answerFor("granted", null, post, async () => res("checked_in"));
    expect(stateFrom("granted", answer)).toBe("checked_in");
  });
  it("a refused or dismissed prompt asks nothing: the permission decides", async () => {
    let asked = 0;
    const get = async () => (asked++, res("not_at_gym"));
    expect(stateFrom("denied", await answerFor("denied", null, post, get))).toBe("location_off");
    expect(stateFrom("prompt", await answerFor("prompt", null, post, get))).toBe("can_ask");
    expect(asked).toBe(0);
  });
});

describe("shownAfterFailure (the request threw or was not ok)", () => {
  it("keeps a checked_in that is showing", () =>
    expect(shownAfterFailure("checked_in")).toBe("checked_in"));
  it("keeps any other line that is showing", () =>
    expect(shownAfterFailure("can_ask")).toBe("can_ask"));
  it("with nothing shown yet: not_checked_in", () =>
    expect(shownAfterFailure("unknown")).toBe("not_checked_in"));
});

describe("checkInLabel", () => {
  const at = (compact: boolean, unsupported = false) => ({ gymName: "Silver Street", compact, unsupported });
  it("says nothing while unknown", () => {
    expect(checkInLabel("unknown", at(true))).toBeNull();
    expect(checkInLabel("unknown", at(false))).toBeNull();
  });
  it("checked in: the map's caption sits under the gym's name, so only the sheet names it", () => {
    expect(checkInLabel("checked_in", at(true))).toBe("Checked in");
    expect(checkInLabel("checked_in", at(false))).toBe("Checked in at Silver Street");
  });
  it("not checked in, with or without the Check in button", () => {
    for (const compact of [true, false]) {
      expect(checkInLabel("not_checked_in", at(compact))).toBe("Not checked in");
      expect(checkInLabel("can_ask", at(compact))).toBe("Not checked in");
    }
  });
  it("location off: short on the map, whatever the reason", () => {
    expect(checkInLabel("location_off", at(true))).toBe("Location is off");
    expect(checkInLabel("location_off", at(true, true))).toBe("Location is off");
  });
  it("location off in the sheet: refused says where to allow it, unsupported says so", () => {
    expect(checkInLabel("location_off", at(false))).toBe("Location is off. Allow it in your browser settings.");
    expect(checkInLabel("location_off", at(false, true))).toBe("Location is not available in this browser.");
  });
});

describe("the gym's day", () => {
  // 03:30 UTC on 4 Dec is still 3 Dec in Houston (CST, UTC-6) and already 4 Dec in Houston's east.
  const now = Date.UTC(2026, 11, 4, 3, 30);
  it("today follows the gym's zone, not the device's", () => {
    expect(gymToday("America/Chicago", now)).toBe("2026-12-03");
    expect(gymToday("Asia/Tokyo", now)).toBe("2026-12-04");
  });
  it("clampWhen resets a picked day earlier than the allowed minimum to today, and keeps the rest", () => {
    expect(clampWhen("2026-11-01", "2026-11-20")).toBe("today");
    expect(clampWhen("2026-11-20", "2026-11-20")).toBe("2026-11-20");
    expect(clampWhen("2026-12-01", "2026-11-20")).toBe("2026-12-01");
    expect(clampWhen("today", "2026-11-20")).toBe("today");
  });
  it("dayFor is undefined for today, and for a picked day that is the gym's today", () => {
    expect(dayFor("today", "America/Chicago", now)).toBeUndefined();
    expect(dayFor("2026-12-03", "America/Chicago", now)).toBeUndefined();
  });
  it("dayFor passes an earlier day through", () => {
    expect(dayFor("2026-12-02", "America/Chicago", now)).toBe("2026-12-02");
    expect(dayFor("2026-12-03", "Asia/Tokyo", now)).toBe("2026-12-03");
  });
  it("earliestDay is the later of the set's start day and 83 days back", () => {
    const tz = "America/Chicago";
    expect(earliestDay(null, tz, now)).toBe("2026-09-11");
    expect(earliestDay(Date.UTC(2026, 10, 20, 18), tz, now)).toBe("2026-11-20");
    expect(earliestDay(Date.UTC(2025, 0, 1), tz, now)).toBe("2026-09-11");
  });
});

describe("fixAtGym", () => {
  const gym = { lat: 29.7712244, lng: -95.3774621 };
  it("is true for a position at the gym", () =>
    expect(fixAtGym({ lat: 29.7712, lng: -95.3774, accuracy: 20 }, gym)).toBe(true));
  it("is false for a position about 12 km away", () =>
    expect(fixAtGym({ lat: 29.8792, lng: -95.3774, accuracy: 20 }, gym)).toBe(false));
  it("is false without a position", () => expect(fixAtGym(null, gym)).toBe(false));
});
