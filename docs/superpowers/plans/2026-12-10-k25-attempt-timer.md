# K25 Attempt timer on the climb page: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The climb page gets a small timer for resting between tries. The climber can:
1. **Start** a stopwatch, **Pause** it, **Resume** it and **Reset** it.
2. Tap **Rest 3:00** to start a three-minute countdown. At zero it reads `Rest over`, and the phone buzzes once if the page is on screen and the device can vibrate.

The time shown is always worked out from a stored start time. It stays correct after the screen locks, the app goes to the background, the tab is hidden, the page reloads or the app is killed. Each climb has its own timer, saved on the device under `vekt.timer.<climbId>`. The timer never logs a send, never counts a try and never calls the server.

**Architecture:**
- **Client only.** There is no migration, no worker change, no shared-schema change and no new dependency.
- **A pure core, `apps/web/src/climb/timer.ts`.** Every function takes `now` (ms since epoch) and, where it needs one, a storage object as arguments. All five Review Focus tests run against this file, with no DOM.
  - **State:** `{ startedAt: number | null; carriedMs: number; restMs: number | null }`.
  - **Elapsed time:** `carriedMs + max(0, now − startedAt)` while running, capped at `MAX_MS`.
  - **Rest:** the same clock with `restMs` set. The time left is `max(0, restMs − elapsed)`.
  - **No tick counting.** A tick count is never stored or summed.
- **One component, `apps/web/src/climb/ClimbTimer.tsx`.**
  - It reads the stored state in an effect after mount, so the server-markup tests never touch `localStorage`.
  - While the timer runs, a 500 ms interval does nothing except set `now = Date.now()`. A `visibilitychange` listener does the same when the page comes back into view.
- **One line in `apps/web/src/climb/ClimbScreen.tsx`** (the K3 climber page, **not** `apps/web/src/setter/ClimbScreen.tsx`). It goes in `Body`, right after `Actions`, on the same `!p || p.live` condition, keyed by climb id.

**Tech Stack:** React 19, Vitest (pure tests; web component tests use `renderToStaticMarkup` and `vi.mock`, because the repo has no DOM test library), and Playwright with `page.clock` (already used in `e2e/shell.spec.ts` and `e2e/tv-shots.spec.ts`, Playwright ^1.65).

**Spec:**
- `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`, §11 K25 (:699): "**Attempt timer** on the climb page. Optional; last in the climber tier." Done when: "A rest timer runs and survives a screen lock". Waits on: K3 (done, `docs/STATUS.md` :52).
- The same spec, §7.1 (:566-571): core screens are game-free. From K3 on, each item is also checked in the Android emulator (:639).
- `docs/research/kaya/gap-check-2026-12-10.md`, :19:
  - Kaya has an "Attempt or rest timer on the climb page" (Attempt Timer, a PRO Performance feature). The note cites research note 01 §B9 and a 2021 blog list entry whose URL returned 404.
  - The note says boulderers time their rests between tries, calls it the owner's call, and marks it **K25 (optional), size S**.
- No Kaya server is called. Kaya's own timer behaviour is not known beyond that row, so nothing here copies it.

## What exists today (read before starting)

**The climb page (`apps/web/src/climb/ClimbScreen.tsx`)**
- `Body` renders, in this order: `Head`, then an offline or retired note, then `Actions` (only when `!p || p.live`), `ListsGate`, `RatingPanel`, `Details`, `ClimbComments`, `ReportGate` and `MissingClimbLink`.
- `Actions` already holds the **+ Try** count (`TryStrip`). It is kept on the server through `useTry` and `climb_tries`.
- The page stays mounted when the route's `id` changes. That is why the timer needs `key={c.id}`.
- `ClimbScreen.test.tsx` renders `ClimbView` with `renderToStaticMarkup` and mocks the data hooks. Any render-time read of `localStorage` or `document` there would throw, or pass by accident.

**Storage on the device**
- The repo pattern is a key in `localStorage`, with every access wrapped in `try/catch` and a safe default on failure:
  - `replay/lastVisit.ts`: `vekt.lastVisit.<gym>`, with an `asMs` guard for finite and positive numbers;
  - `map/mapViewStorage.ts`;
  - `design/haptics.ts`: `vekt.sound.click`.
- Tests stub `localStorage` with `vi.stubGlobal` and a `Map` (`replay/lastVisit.test.ts`).
- There is no shared storage helper. K25 does not add one, because `timer.ts` takes its storage as an argument.

**Haptics, sound and motion**
- `design/haptics.ts` exports `haptic(kind)`:
  - it calls `navigator.vibrate` only when the function exists and the page has had a user tap;
  - it does nothing on iOS WKWebView, which has no `navigator.vibrate`;
  - it needs no permission.
- `playClick` is the opt-in click (`vekt.sound.click`), default off.
- Reduced motion is handled in CSS (`styles/tokens.css` :252, :632) and with `useReducedMotion` from `motion/react`.

**Resume after a lock**
- Several places re-render on `document.visibilitychange`: `log/CheckInStatus.tsx` :153-159, `health/sync.ts` :79 and the helix components.
- `@capacitor/app` is installed and used only by `native/backButton.ts`, for the Android back button.

**Buttons and focus**
- `.vekt-chip` has `min-height: 44px` (`styles/tokens.css` :386-392). The Flash button on the same page uses `vekt-chip px-3 text-[14px]`.
- The global `:focus-visible` ring sits outside the box (`outline-offset: 2px`), and the climb page scrolls inside `overflow-y-auto`. `lists/styles.ts` exports `FOCUS`, which puts the ring inside the box (`focus-visible:outline-offset-[-2px]`).

## Rulings (each can be vetoed; each has one place in the code to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Where the time comes from | `Date.now()` at the moment of reading, minus a stored `startedAt`. Never `performance.now()`, and never a count of interval ticks. | WebViews and browsers stop timers while the screen is locked or the tab is hidden; Android and iOS suspend the WebView. A tick count loses that time, while the stored start time doesn't. `performance.now()` restarts from zero on a reload or when the app is killed, so it can't be stored. | If the device clock is changed while the timer runs, the reading jumps by the same amount (clamped at 0 when the clock goes back). That is acceptable for a rest timer. |
| Clock moved backwards | Any running stretch with `now < startedAt` counts as **0**. `carriedMs` is never reduced. Pausing at such a moment adds 0. | The display must not go negative or show `-0:05`. | Time already run before the change is kept. The stretch since the change starts from 0. |
| `@capacitor/app` resume events | **Not used.** The `visibilitychange` listener plus the 500 ms interval are enough. | The time is worked out from the clock, so a resume event has nothing to fix. The WebView fires `visibilitychange` on resume on both platforms, and the interval catches the case where it doesn't. Plugin listeners would mean native wiring for no gain. | At worst, the first frame after unlock shows the old time for up to 500 ms. |
| Storage key and format | `vekt.timer.<climbId>` (spec'd), holding `JSON.stringify({ v: 1, startedAt, carriedMs, restMs })`. **Reset and idle remove the key**: nothing is stored for a climb with no timer. | One key per climb gives two climbs two timers with no shared state. Removing the key on reset stops keys piling up. | Keys stay behind for climbs whose timer was never reset. They are bounded by the stale rule below. |
| Stale and hostile values | `parseTimer(raw, now)` returns `IDLE` for anything that is not exactly valid: non-JSON, not a plain object, `v !== 1`, `startedAt` not `null` and not a finite number > 0, `carriedMs` not a finite number in `[0, MAX_MS]`, or `restMs` not `null` or in `REST_PRESETS_MS`. A running timer whose `startedAt` is more than `MAX_MS` before `now`, **or more than `MAX_MS` after `now`**, also reads as `IDLE`. The second case catches a far-future value that would otherwise sit at `0:00` for good. A small step back of the clock is still handled by the clamp. `readTimer` then removes the bad key (best-effort). `MAX_MS = 6 h`. Extra keys are ignored. | Storage can hold anything: a bad build, another tab, a hand edit or a browser extension. Six hours is longer than any session in the gym, so an old timer from a past visit reads as cleared. | A climber who leaves a timer running for more than 6 h sees it cleared. While the page stays open past 6 h, the display stops at `6:00:00`. |
| Storage unavailable or full | `timerStore(storage)` keeps a `Map` in memory for the page session. **Write:** set the memory value (or delete it on idle), then try `localStorage` and ignore any throw. **Read:** the memory entry if there is one, else `localStorage` (a throw counts as `null`). `browserStorage()` returns `null` if reading `globalThis.localStorage` throws (older Safari private mode). | In private mode or when storage is full, the timer still works while the climber moves between climbs. Only a reload loses it. | After a reload in private mode, the timer is gone. That is acceptable. |
| Rest preset | **One preset: `Rest 3:00`** (`REST_PRESETS_MS = [180_000]`). There is no picker and no custom time. | The spec asks for "a rest timer". Three minutes is a common rest between hard boulder tries, and one button keeps the item small. | A climber who wants 2 or 5 minutes uses the stopwatch. A picker later means adding values to the allow-list and buttons. |
| Alert at zero | When the time left goes from above zero to `0` **while the page is on screen and the timer is mounted**, call `haptic('commit')` once for that `startedAt`, with a ref as the guard. There is no sound, no Notification permission, no local notification and no Wake Lock. The display reads `0:00` and `Rest over`, and the state stays (Reset or Start clears it). | Locked phones don't run page JavaScript, so a buzz at zero from the background would need local notifications (a permission and a plugin). The spec's bar is that the timer survives a lock, and it does: on return it reads the right time or `Rest over`. `haptic()` is already guarded and permission-free. | No buzz on iOS, and no buzz on a locked phone. The climber looks at the screen. A local-notification alert is a later item. |
| Attempt counter | **Not built.** The timer has no attempts-this-session count. | The page already has **+ Try** with a count kept on the server (`TryStrip`, `climb_tries`). A second local count would show a different number on the same screen. The brief allowed skipping it for this reason. | None. Tries are already counted. |
| The timer and logging | The timer never calls `log`, `useTry` or any fetch, and it doesn't read or change the try count or the sent state. Logging a send doesn't stop or reset the timer. | It is a stopwatch, not a logger. Keeping it separate means it can't send anything by mistake. | A climber who wants a fresh timer after a send taps Reset. |
| Display format | `m:ss` under an hour, `h:mm:ss` from an hour up (for example `0:00`, `2:59`, `59:59` and `1:00:00`). The stopwatch rounds down to whole seconds. The countdown rounds **up**, so it shows `3:00` at start and `0:00` only at zero. Digits use `tabular-nums`. | The brief said mm:ss, but a timer left running through a lock can pass an hour, and `60:00` reads worse than `1:00:00`. | None. |
| Where on the page | In `Body`, directly after `Actions`, with the same condition: `{!p \|\| p.live ? <ClimbTimer key={c.id} climbId={c.id} /> : null}`. That puts it under **+ Try** and Project, works offline (`p === null`), and hides it on a retired climb. | It sits next to the try count it goes with. The `key` resets component state when the page moves to another climb. | A signed-out visitor also sees it. That is harmless (it is device-only), and it is how Kaya's timer reads in the gap check. |
| Copy (exact) | Section `aria-label="Rest timer"`. Heading `Timer` (15 px semibold, like the `Sends` heading). Buttons: `Start`, `Pause`, `Resume`, `Reset`, `Rest 3:00`. Status line under the time: nothing when idle or running the stopwatch, `Paused` when paused (a stopwatch or a rest), `Resting` during a running countdown, `Rest over` at zero. Accessible names: Start `Start the timer`, Rest `Start a 3 minute rest`, Reset `Reset the timer`. | Plain, game-free and specific. No XP, streak, "due", "session score" or "attempt timer" jargon. | None. |
| Screen readers | The time sits in `role="timer"` (implicitly `aria-live="off"`), so it is not read out every second. The status line is `role="status"`, so `Rest over` is announced once. | A changing number must not flood a screen reader. | None. |
| Look | A plain block inside the page's `px-4` column: the heading, the time at 28 px semibold `tabular-nums`, the status line (13 px `text-fg-muted`), and then one row of buttons. Every button is `vekt-chip px-3 text-[14px]` plus `FOCUS` from `lists/styles`, so it is at least 44 px tall and its focus ring sits inside the box. No icons, no new tokens and no ring or progress art. | The page's existing parts (Flash chip, Sends heading). The inset ring is needed because the page scrolls in an overflow container. | None. |
| Reduced motion | There is no animation. The digits change in place with no transition, so reduced motion needs nothing extra. | Nothing moves that could need slowing down. | None. |
| Interval | 500 ms, and only while the timer is running. It is cleared on pause, on reset and on unmount. | 500 ms keeps the seconds digit from skipping when a frame lands late. A stopped timer uses no CPU. | Negligible battery use while it runs. |

## Global Constraints

- Done when (spec): a rest timer runs and survives a screen lock. That is checked in the Android emulator (a real lock and unlock) and in Playwright with `page.clock`.
- **Shared surface, minimal edit.** `apps/web/src/climb/ClimbScreen.tsx` gets exactly one import line and one JSX line. No edits under `apps/web/src/design/`, `apps/web/src/styles/`, `apps/web/src/setter/`, `apps/worker/` or `packages/shared/`. The tab bar and tokens are untouched.
- **Client only.** There is no new fetch, no new query key, no migration, no worker route and no new npm dependency (no Capacitor plugin).
- Game-free, 18+, plain wording: use only the strings in Rulings → Copy.
- No Kaya server calls. No paid services.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/web src/climb/timer.test.ts` (one file), then `npx vitest run --root apps/web` (all)
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/climb-timer.spec.ts --project=mobile`, then `--project=desktop`

## Review Focus

Each has a pure test in `apps/web/src/climb/timer.test.ts` (Task 1). A reviewer should read these first.

1. **Time across a suspend, never a tick count.**
   - `start(IDLE, t0)`, then `elapsedMs(s, t0 + 3_600_000)` is `3_600_000`, and `clockText(…)` is `'1:00:00'`.
   - The same through storage: write at `t0`, make a **new** `timerStore` on the same backing map (a reload or app kill), then read at `t0 + 3_600_000`. It is still running and reads `1:00:00`.
   - A Rest started at `t0` and read at `t0 + 10 min` has `remainingMs === 0`, and the text is `0:00`, not negative.
   - Pause at `t0 + 90 s`, then read at `t0 + 1 h`: the time is still `1:30`.
2. **Device clock moved backwards.**
   - Started at `t0`, read at `t0 − 60_000`: elapsed is `0`. `parseTimer` keeps that state, because one minute ahead is within `MAX_MS`.
   - With `carriedMs = 30_000`, running from `t0`, read at `t0 − 5_000`: elapsed is `30_000`, never less.
   - `pause(s, t0 − 5_000)` keeps `carriedMs` at `30_000`.
   - A Rest read before its start: the time left is `180_000`, not more.
3. **Corrupted or hostile storage.** `parseTimer` returns `IDLE` for every one of these, without throwing:
   - `null`, `''`, `'NaN'`, `'"text"'`, `'[]'`, `'null'`, `'{'`, `'42'`;
   - `{"v":2,…}`, `{"startedAt":"123",…}`, `{"startedAt":-5,…}`, `{"startedAt":1e400,…}` (parses to `Infinity`), `{"carriedMs":-1,…}`, `{"carriedMs":1e308,…}`, `{"restMs":999,…}`;
   - a running timer started 7 h before `now`;
   - a running timer whose `startedAt` is 7 h after `now`, or `9e15`;
   - `{"__proto__":{"startedAt":1}}`.

   A valid value with an extra key parses. `readTimer` removes the key for each bad value. `clockText` never returns `NaN`, `Infinity` or `-`, including for a huge input, which is capped at `MAX_MS`.
4. **Two climbs, two timers.**
   - Start `c1` at `t0`. Start and pause `c2` at `t0 + 10 s` / `t0 + 40 s`. Read both at `t0 + 60 s`: `c1` shows `1:00` and is running, `c2` shows `0:30` and is paused.
   - Reset `c1`: the `vekt.timer.c1` key is gone, and `c2` is unchanged.
   - Keys are exactly `vekt.timer.c1` and `vekt.timer.c2`.
   - A climb id with odd characters (`'a/b c'`) gets its own key, with no collision with `'a'`.
5. **Storage unavailable or full.**
   - A store whose `getItem`, `setItem` and `removeItem` all throw: write `c1` running, and read it back from the same store with the right time.
   - A store whose `setItem` throws `QuotaExceededError` while `getItem` works and returns `null`: the read still returns the written state (memory wins).
   - `timerStore(null)` (from `browserStorage()` when the `localStorage` getter throws) works from memory.
   - Reset removes the memory entry too.

Also checked (Task 2): the existing `ClimbScreen.test.tsx` passes unchanged, and three new cases:
- the live page's markup has `data-climb-timer`, `0:00`, `Start` and `Rest 3:00`, and no `NaN`;
- a retired climb has no `data-climb-timer`;
- the offline state still shows it.

---

### Task 1: The pure timer core and its tests

**Files:**
- Create: `apps/web/src/climb/timer.ts`, `apps/web/src/climb/timer.test.ts`

**Interfaces** (`timer.ts`; every export is pure except the two storage wrappers, which only touch the storage object passed in):
```ts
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
export function elapsedMs(s: TimerState, now: number): number;
/** null when not a rest; else max(0, restMs - elapsed). */
export function remainingMs(s: TimerState, now: number): number | null;
/** From idle or paused: startedAt = now (carriedMs and restMs kept). Already running: unchanged. */
export function start(s: TimerState, now: number): TimerState;
/** A fresh countdown: { startedAt: now, carriedMs: 0, restMs }. Throws if restMs isn't in REST_PRESETS_MS. */
export function startRest(now: number, restMs: number): TimerState;
/** Running: carriedMs = elapsedMs(s, now), startedAt = null. Not running: unchanged. */
export function pause(s: TimerState, now: number): TimerState;
/** m:ss below an hour, h:mm:ss from an hour; input in ms, clamped to [0, MAX_MS]; `up` rounds seconds up (countdown). */
export function clockText(ms: number, round?: 'down' | 'up'): string;
/** Anything not exactly valid (see Rulings), or a running timer older than MAX_MS, is IDLE. Never throws. */
export function parseTimer(raw: string | null, now: number): TimerState;
export const serializeTimer = (s: TimerState): string => JSON.stringify({ v: 1, ...s });

/** localStorage, or null when even reading the global throws (older private modes). */
export function browserStorage(): StorageLike | null;
/** Storage with a per-page-session memory in front; every storage call is try/catch. */
export function timerStore(storage: StorageLike | null): {
  read(climbId: string, now: number): TimerState; // memory first, else parse storage; a bad stored value is removed
  write(climbId: string, s: TimerState): void; // idle → delete and removeItem; else set and setItem
};
```
- The validation in `parseTimer` uses `typeof x === 'number' && Number.isFinite(x)` and reads fields with `Object.hasOwn` on a value that is checked as a plain object (`typeof === 'object'`, not `null`, not an array). It never spreads the parsed value into the state.
- Nothing stores a displayed or elapsed number. The store holds only `startedAt`, `carriedMs` and `restMs`, and every number on screen comes from `elapsedMs` or `remainingMs` at the current `now`.

- [ ] **Step 1: Failing tests (RED).** Write `timer.test.ts` with the five Review Focus groups above as `describe` blocks, using exactly the cases listed. Also add:
  - a `clockText` table: `0 → '0:00'`, `999 → '0:00'`, `999 up → '0:01'`, `179_001 up → '3:00'`, `59_999 → '0:59'`, `3_599_999 → '59:59'`, `3_600_000 → '1:00:00'`, `-5 → '0:00'`, `NaN → '0:00'`, `1e15 → '6:00:00'`;
  - `start` on a paused state keeps `carriedMs` (resume);
  - `start` on a running state is unchanged;
  - `startRest(now, 5)` throws.

  The backing store in the tests is a `Map` wrapped as `StorageLike`, plus throwing variants. No `vi.stubGlobal` is needed except for one `browserStorage()` case: stub a `localStorage` getter that throws (`Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('denied') }, configurable: true })`, restored in `afterEach`), and expect `null`.
- [ ] **Step 2: Run, confirm RED:** `npx vitest run --root apps/web src/climb/timer.test.ts`. It fails because the module is not found.
- [ ] **Step 3: Implement** `timer.ts` to the interface above. There is no React and no `document` in this file.
- [ ] **Step 4: GREEN:** the same command, then `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(climb): rest timer core, time from a stored start (K25)`. `git diff --stat HEAD~1` shows only the two new files.

---

### Task 2: `ClimbTimer` on the climb page, end to end, the check a climber would do, STATUS

**Files:**
- Create: `apps/web/src/climb/ClimbTimer.tsx`, `apps/web/e2e/climb-timer.spec.ts`
- Modify: `apps/web/src/climb/ClimbScreen.tsx` (one import, one JSX line), `apps/web/src/climb/ClimbScreen.test.tsx` (three cases), `docs/STATUS.md`

**Interfaces:**
- `ClimbTimer.tsx`:
  ```tsx
  // K25: the rest timer on the climb page. Device-only: it never logs, never counts a try, never calls the server.
  export function ClimbTimer({ climbId }: { climbId: string }) // no return annotation (React 19 has no global JSX namespace), like the file's other components
  ```
  - There is one store for the whole page session, a module-level singleton: `let store: ReturnType<typeof timerStore> | null = null; const getStore = () => (store ??= timerStore(browserStorage()));`. It is called **only** inside effects and click handlers, never during render or at module load, so `renderToStaticMarkup` never touches `localStorage`.
  - It must be one singleton. `key={c.id}` remounts the component on every climb, so a store made per instance would lose its memory, and with it the private-mode ruling.
  - State: `const [s, setS] = useState<TimerState>(IDLE)` and `const [now, setNow] = useState(0)`.
  - Effect on `[climbId]`: `setS(getStore().read(climbId, Date.now()))` and `setNow(Date.now())`.
  - Effect on `[s.startedAt]`: while running, `setInterval(() => setNow(Date.now()), 500)`. Always add a `visibilitychange` listener that does `setNow(Date.now())` when `document.visibilityState === 'visible'`. Clean both up.
  - `act(next)`: `getStore().write(climbId, next)`, then `setS(next)`, then `setNow(Date.now())`. The buttons call `act(start(s, Date.now()))`, `act(pause(s, Date.now()))`, `act(IDLE)` and `act(startRest(Date.now(), REST_PRESETS_MS[0]))`.
  - Buzz: a `useRef<number | null>` holds the `startedAt` already buzzed for. An effect on `[now]`: if `s.restMs !== null`, `isRunning(s)`, `remainingMs(s, now) === 0`, `document.visibilityState === 'visible'`, the ref differs from `s.startedAt`, and the previous render's time left was above 0, then `haptic('commit')` and set the ref.
    - "The previous render was above 0" is another ref. On the first read after a return from lock it starts as `null`, so returning to a rest that ended while locked does **not** buzz.
  - Render, as Rulings → Look and Copy:
    - `<section data-climb-timer aria-label="Rest timer" className="flex flex-col gap-1 px-4 pt-4">`;
    - the heading;
    - `<p role="timer" className="text-[28px] font-semibold tabular-nums">`, holding `clockText(remaining ?? elapsed, remaining === null ? 'down' : 'up')`;
    - `<p role="status" className="min-h-5 text-[13px] text-fg-muted">`;
    - a `flex flex-wrap gap-2 pt-1` button row.

    The buttons by state:
    - idle: `Start` and `Rest 3:00`;
    - running: `Pause` and `Reset`;
    - paused: `Resume` and `Reset`;
    - rest at 0: `Reset` and `Rest 3:00`;
    - a paused rest: `Resume` and `Reset`, with the status `Paused` and the time left frozen.

    Every button is `type="button"`, has `className={\`vekt-chip px-3 text-[14px] ${FOCUS}\`}` and calls `onPointerDown={() => pressFeedback('tick')}`. On the server render (`now === 0`, `IDLE`), the markup reads `0:00` with `Start` and `Rest 3:00`.
- `ClimbScreen.tsx`, the only edits:
  ```tsx
  import { ClimbTimer } from './ClimbTimer';
  // in Body, directly after the Actions line:
  {!p || p.live ? <ClimbTimer key={c.id} climbId={c.id} /> : null}
  ```

- [ ] **Step 1: Failing tests (RED).** In `ClimbScreen.test.tsx`, add three cases using the file's existing `mockState` and `page()` helpers:
  1. A live page renders `data-climb-timer`, `0:00`, `Start` and `Rest 3:00`, with no `NaN` or `Infinity`. The string `Timer` comes after `data-climb-actions` in the markup.
  2. `page({ live: false })` has no `data-climb-timer`.
  3. The offline state still shows `data-climb-timer`.

  Run `npx vitest run --root apps/web src/climb/ClimbScreen.test.tsx` and confirm cases 1 and 3 fail.
- [ ] **Step 2: Implement** `ClimbTimer.tsx` and the two lines. `git diff apps/web/src/climb/ClimbScreen.tsx` shows exactly two added lines.
- [ ] **Step 3: Web suite and `npm run typecheck`: green.** `git diff --stat` shows nothing under `apps/web/src/design/`, `apps/web/src/styles/`, `apps/web/src/setter/`, `apps/worker/` or `packages/shared/`. Also `grep -n "fetch\|useQuery\|useMutation\|useTry\|log(" apps/web/src/climb/ClimbTimer.tsx` finds nothing.
- [ ] **Step 4: e2e** `climb-timer.spec.ts`: mock the climb page as `missing-climb.spec.ts` does (`mockFeed`, `mockProfile`, `**/api/gyms/sst`, `**/api/climbs/c1` and a second `**/api/climbs/c2`). Call `await page.clock.install({ time: T0 })` before `goto`, then `await page.clock.pauseAt(T0 + 1_000)` once the page is drawn. A paused clock keeps real time from leaking into the assertions, and `runFor` and `setSystemTime` still work on it. (`e2e/shell.spec.ts` :142 and `e2e/tv-shots.spec.ts` :31 use `install` and `runFor`. Neither reloads, so reloading with a fake clock is new here.) Collect console errors as that spec does.
  - **Stopwatch.** Open `/climb/c1` and tap `Start`. Run `page.clock.runFor(5_000)`: the time reads `0:05`. Tap `Pause`, then `runFor(60_000)`: it still reads `0:05`, and the status reads `Paused`. Tap `Resume`.
  - **A screen lock, simulated.** Run `page.clock.setSystemTime(T0 + 3_600_000)` (this fires no timers, like a frozen WebView). Then dispatch the resume:

    ```ts
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    ```

    The time reads `1:00:0x` (match `/^1:00:0\d$/`).
  - **Reload stands in for the app being killed.** `page.reload()`. If the fake clock did not survive the reload (check: `await page.evaluate(() => Date.now())` is far from `T0 + 3_600_000`), call `page.clock.setSystemTime(T0 + 3_600_000)` again before asserting. The time still reads `1:00:..` and is running. The `localStorage` key `vekt.timer.c1` holds `"v":1`.
  - **Rest.** Tap `Reset`: the key is gone. Tap `Rest 3:00`: the time reads `3:00` and the status reads `Resting`. `runFor(180_000)`: the time reads `0:00` and the status reads `Rest over`.
  - **Two climbs.** Start `c1`, go to `/climb/c2`: it reads `0:00` and is idle. Start it, go back to `/climb/c1`: `c1` is still running with its own time.
  - **No server traffic from the timer.** Record every request to `**/api/**` after the page has loaded, then tap through all of the above. No new `POST`, `PUT` or `DELETE` appears, and no request to `/api/climbs/c1/tries` or `/api/log`.
  - **Console.** Errors are empty (the `Failed to load resource` filter is as in `missing-climb.spec.ts`).

  Run `--project=mobile`, then `--project=desktop`, then put the screenshots and fixture back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 5: Verification rule (CLAUDE.md).** `preview_start` the local app. Open a live climb from a wall-sheet row at 390 px.
  1. Tap Start, wait 10 s, tap Pause, then Resume.
  2. Switch to another tab for 30 s, come back, and see the time include those 30 s.
  3. Reload: the time is kept.
  4. Tap Reset, then Rest 3:00, and watch it count down. Open a second climb: it has its own idle timer.
  5. Tab to each button with the keyboard: the focus ring sits inside the button and is not clipped.
  6. Turn on reduced motion in DevTools (emulated): nothing changes, because nothing animates.
  7. Check desktop width too. The console must be clean. Screenshot at 390 px the timer running, and the `Rest over` state.
- [ ] **Step 6: Android emulator (spec :639).**
  1. Run the local worker (`npm run dev` in `apps/worker`, port 8787). Then, in `apps/web`, run `npm run android:local && npx cap run android` (or open `apps/web/android` in Android Studio and run it on the emulator). Sign in with the preview sign-in and seed test values, never real credentials.
  2. Start Rest 3:00, lock the emulator (power button), wait at least 60 s, then unlock. The time left is lower by the time spent locked, not frozen.
  3. Start the stopwatch, send the app to the background with Home for 60 s, then reopen it: the time includes the 60 s.
  4. Kill the app from Recents, reopen it, and go back to the climb: the timer is still running.
  5. Screenshot after the unlock.

  If the emulator can't run, write **"Android not verified"** and why in the commit body and in STATUS.
- [ ] **Step 7: STATUS row** under K24, in the same format: "K25 rest timer on the climb page: Start / Pause / Resume / Reset and a 3:00 rest countdown, per climb, kept on the device only (`vekt.timer.<climbId>`, time from a stored start so it survives a screen lock, backgrounding, reload and app kill; one buzz at zero only while on screen; no server, no migration; never logs or counts a try)". Add the branch, the session, and the verification state.
- [ ] **Step 8: Commit** `feat(climb): rest timer on the climb page (K25)`. Then commit `docs: K25 status` separately if STATUS was not in the same commit. Do not push.

## Out of scope

- An attempts-this-session counter. **+ Try** already counts tries on the server.
- Alerts while the phone is locked: local notifications, Notification permission, sound, or a Capacitor plugin.
- Wake Lock (keeping the screen on).
- Custom rest lengths or a preset picker.
- Syncing timers across devices, or storing them on the server.
- Saving timer history or rest stats (Kaya's PRO analytics, which the spec §9 drops).
- Starting the timer automatically on **+ Try** or on a logged send.
