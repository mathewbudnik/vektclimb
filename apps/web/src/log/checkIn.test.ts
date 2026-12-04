import { describe, expect, it } from "vitest";
import { keepCheckedIn, nextAttemptDue, stateFrom } from "./checkIn";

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

describe("keepCheckedIn", () => {
  it("keeps checked_in for the same day against a later not_checked_in", () => {
    expect(
      keepCheckedIn(
        { state: "checked_in", day: "2026-12-03" },
        "not_checked_in",
        "2026-12-03",
      ),
    ).toBe("checked_in");
  });
  it("keeps checked_in against can_ask and unknown the same day", () => {
    expect(
      keepCheckedIn(
        { state: "checked_in", day: "2026-12-03" },
        "can_ask",
        "2026-12-03",
      ),
    ).toBe("checked_in");
    expect(
      keepCheckedIn(
        { state: "checked_in", day: "2026-12-03" },
        "unknown",
        "2026-12-03",
      ),
    ).toBe("checked_in");
  });
  it("does not keep it on a new day", () => {
    expect(
      keepCheckedIn(
        { state: "checked_in", day: "2026-12-02" },
        "not_checked_in",
        "2026-12-03",
      ),
    ).toBe("not_checked_in");
  });
  it("passes the next state through when nothing is stored", () => {
    expect(keepCheckedIn(null, "can_ask", "2026-12-03")).toBe("can_ask");
  });
});
