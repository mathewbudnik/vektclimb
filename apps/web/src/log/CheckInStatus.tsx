// The app checks in by itself when the browser already allows location, and shows where that stands.
// Only ask() may raise the browser's permission prompt; opening the app never does.
import type { CheckInResponse } from "@vekt/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useGym } from "../gym/GymContext";
import { useMe } from "../session";
import {
  keepCheckedIn,
  localDay,
  nextAttemptDue,
  stateFrom,
  type CheckInState,
  type LocationPermission,
} from "./checkIn";
import { getFix } from "./useLogQueue";

const schemas = () => import("@vekt/shared");

type Ctx = { state: CheckInState; gymName: string; ask: () => void };
const CheckInContext = createContext<Ctx>({
  state: "unknown",
  gymName: "",
  ask: () => {},
});

export const useCheckIn = () => useContext(CheckInContext);

async function readAnswer(res: Response): Promise<CheckInResponse | null> {
  if (!res.ok) return null;
  const [body, api] = await Promise.all([res.json(), schemas()]);
  return api.CheckInResponseSchema.parse(body);
}

async function getCheckIn(gym: string): Promise<CheckInResponse | null> {
  const res = await fetch(`/api/checkin?gym=${encodeURIComponent(gym)}`, {
    credentials: "same-origin",
  });
  return readAnswer(res);
}

async function postCheckIn(
  gym: string,
  geo: NonNullable<Awaited<ReturnType<typeof getFix>>>,
): Promise<CheckInResponse | null> {
  const res = await fetch("/api/checkin", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ gym, geo }),
  });
  return readAnswer(res);
}

/** Never raises a prompt. A missing or throwing Permissions API counts as "not asked yet". */
async function readPermission(): Promise<LocationPermission> {
  if (typeof navigator === "undefined" || !navigator.geolocation)
    return "unsupported";
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "prompt";
  }
}

export function CheckInProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const { slug, info } = useGym();
  const signedIn = Boolean(me.data?.profileComplete);
  const [state, setState] = useState<CheckInState>("unknown");
  const lastAttempt = useRef<number | null>(null);
  const stored = useRef<{ state: CheckInState; day: string } | null>(null);
  const busy = useRef(false);

  const apply = useCallback((next: CheckInState) => {
    const today = localDay(new Date());
    const kept = keepCheckedIn(stored.current, next, today);
    stored.current = { state: kept, day: today };
    setState(kept);
  }, []);

  const run = useCallback(
    async (forceAsk: boolean) => {
      if (busy.current) return;
      busy.current = true;
      try {
        lastAttempt.current = Date.now();
        const permission = await readPermission();
        let answer: CheckInResponse | null = null;
        if (
          permission === "granted" ||
          (forceAsk && permission !== "unsupported" && permission !== "denied")
        ) {
          const fix = await getFix();
          if (fix) answer = await postCheckIn(slug, fix);
          // A refused or failed prompt: learn the permission afresh.
          apply(stateFrom(fix ? "granted" : await readPermission(), answer));
          return;
        }
        answer = await getCheckIn(slug);
        apply(stateFrom(permission, answer));
      } catch {
        // Offline or a bad answer: keep what is shown and try again at the next trigger.
      } finally {
        busy.current = false;
      }
    },
    [slug, apply],
  );

  const attempt = useCallback(() => {
    if (!signedIn || !nextAttemptDue(lastAttempt.current, Date.now())) return;
    void run(false);
  }, [signedIn, run]);

  // A new gym or sign-in starts over; the stored check-in belonged to the other gym.
  useEffect(() => {
    stored.current = null;
    lastAttempt.current = null;
    setState("unknown");
    attempt();
  }, [slug, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") attempt();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [attempt]);

  const ask = useCallback(() => {
    if (signedIn) void run(true);
  }, [signedIn, run]);

  const value = useMemo(
    () => ({ state, gymName: info.name, ask }),
    [state, info.name, ask],
  );
  return (
    <CheckInContext.Provider value={value}>{children}</CheckInContext.Provider>
  );
}

/** One quiet line: where the check-in stands. Nothing while unknown. */
export function CheckInStatus() {
  const { state, gymName, ask } = useCheckIn();
  if (state === "unknown") return null;
  const label =
    state === "checked_in"
      ? `Checked in at ${gymName}`
      : state === "location_off"
        ? "Location is off. Allow it in your browser settings."
        : "Not checked in";
  return (
    <p
      data-checkin={state}
      className="flex items-center gap-2 text-[13px] leading-[1.35] text-fg-muted"
    >
      <span>{label}</span>
      {state === "can_ask" && (
        <button type="button" className="vekt-chip text-[13px]" onClick={ask}>
          Check in
        </button>
      )}
    </p>
  );
}
