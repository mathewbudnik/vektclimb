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
import { useGameOn } from "../gym/useGameOn";
import { useGym } from "../gym/GymContext";
import { useMe } from "../session";
import {
  answerFor,
  checkInLabel,
  nextAttemptDue,
  reduceCheckIn,
  shouldApply,
  shownAfterFailure,
  stateFrom,
  type CheckInState,
  type LocationPermission,
  type StoredCheckIn,
} from "./checkIn";
import { getFix } from "./useLogQueue";

const schemas = () => import("@vekt/shared");

/** `closed`: the last check-in answer said the gym is closed. `unsupported`: the browser has no location at all. */
type Ctx = { state: CheckInState; closed: boolean; unsupported: boolean; gymName: string; ask: () => void };
const CheckInContext = createContext<Ctx>({
  state: "unknown",
  closed: false,
  unsupported: false,
  gymName: "",
  ask: () => {},
});

export const useCheckIn = () => useContext(CheckInContext);

async function readAnswer(res: Response): Promise<CheckInResponse | null> {
  if (!res.ok) throw new Error(`/api/checkin → ${res.status}`); // like a network error: the line keeps what it shows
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
  // Check-in only gates territory: with the game off the app never tries one on its own.
  const gameOn = useGameOn();
  const signedIn = Boolean(me.data?.profileComplete);
  const [state, setState] = useState<CheckInState>("unknown");
  const [closed, setClosed] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const lastAttempt = useRef<number | null>(null);
  const stored = useRef<StoredCheckIn>(null);
  // Bumped by a gym or sign-in change and by every tap on Check in; an older run's result is dropped.
  const generation = useRef(0);

  const run = useCallback(
    async (forceAsk: boolean) => {
      const mine = generation.current;
      const current = () => shouldApply(mine, generation.current);
      const apply = (next: CheckInState, answer: CheckInResponse | null) => {
        const out = reduceCheckIn(stored.current, next, answer);
        stored.current = out.stored;
        setState(out.state);
      };
      try {
        lastAttempt.current = Date.now();
        let permission = await readPermission();
        if (!current()) return;
        setUnsupported(permission === "unsupported");
        if (permission === 'granted' || (forceAsk && permission === 'prompt')) {
          const fix = await getFix();
          if (!current()) return;
          // A refused or failed prompt: learn the permission afresh.
          permission = fix ? 'granted' : await readPermission();
          if (!current()) return;
          const answer = await answerFor(permission, fix, (f) => postCheckIn(slug, f), () => getCheckIn(slug));
          if (!current()) return;
          // Only POST knows the hours; a GET (no position) leaves what it said.
          if (fix) setClosed(answer?.state === "closed");
          apply(stateFrom(permission, answer), answer);
          return;
        }
        const answer = await getCheckIn(slug);
        if (!current()) return;
        apply(stateFrom(permission, answer), answer);
      } catch {
        // Offline or a bad answer: keep what is shown (or say something), and let the next trigger try again at once.
        if (!current()) return;
        lastAttempt.current = null;
        setState(shownAfterFailure);
      }
    },
    [slug],
  );

  const attempt = useCallback(() => {
    if (!signedIn || !gameOn || !nextAttemptDue(lastAttempt.current, Date.now())) return;
    void run(false);
  }, [signedIn, gameOn, run]);

  // A new gym or sign-in starts over; the stored check-in belonged to the other gym.
  useEffect(() => {
    generation.current += 1;
    stored.current = null;
    lastAttempt.current = null;
    setState("unknown");
    setClosed(false);
    attempt();
  // Deliberately keyed on slug and signedIn only: `attempt` changes with them, and listing it would also reset on its own identity changes.
  }, [slug, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") attempt();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [attempt]);

  const ask = useCallback(() => {
    if (!signedIn) return;
    generation.current += 1;
    void run(true);
  }, [signedIn, run]);

  const value = useMemo(
    () => ({ state, closed, unsupported, gymName: info.name, ask }),
    [state, closed, unsupported, info.name, ask],
  );
  return (
    <CheckInContext.Provider value={value}>{children}</CheckInContext.Provider>
  );
}

/**
 * One quiet line: where the check-in stands. Nothing while unknown. `compact`: the map's one-line caption under
 * the gym's name, with Check in as an underlined text button; otherwise the log sheet's line with a chip.
 */
export function CheckInStatus({ compact = false }: { compact?: boolean }) {
  const { state, unsupported, gymName, ask } = useCheckIn();
  const label = checkInLabel(state, { gymName, compact, unsupported });
  if (label === null) return null;
  if (compact)
    return (
      <p data-checkin={state} data-checkin-place="map" className="text-[12px] leading-4 font-normal whitespace-nowrap text-fg-muted">
        <span data-checkin-label>{label}</span>
        {state === "can_ask" && (
          <>
            {" · "}
            {/* 44 px tall for the thumb, reaching down past the bar; its margins give the line back its 16 px. */}
            <button
              type="button"
              onClick={ask}
              className="vekt-dim -mt-1 -mb-6 inline-flex h-11 items-start px-1 pt-1 align-top text-fg-muted underline underline-offset-2"
            >
              Check in
            </button>
          </>
        )}
      </p>
    );
  return (
    <p
      data-checkin={state}
      data-checkin-place="sheet"
      className="flex items-center gap-2 text-[13px] leading-[1.35] text-fg-muted"
    >
      <span data-checkin-label>{label}</span>
      {state === "can_ask" && (
        <button type="button" className="vekt-chip shrink-0 text-[13px]" onClick={ask}>
          Check in
        </button>
      )}
    </p>
  );
}
