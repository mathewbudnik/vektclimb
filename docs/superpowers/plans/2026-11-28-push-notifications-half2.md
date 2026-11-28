# C2 Push Notifications, Half 2: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three pieces of the push spec are still missing; this plan adds them.
- Tapping a wall-taken push opens that wall's sheet.
- Climbers are asked once, at the right moment, to turn push on.
- A wall-taken push arrives seconds after the take, not up to 10 minutes later.

**Architecture:**
- **Deep link.** The push URL carries `&wall=<id>`. The map opens that wall's sheet once, then drops the param from the URL.
- **The ask.** A device-local policy (localStorage) decides when to ask. A small sheet opens after the tick moment's **Continue** and reuses `usePush().enable()` and `InstallSteps`.
- **The instant nudge.** The log route runs the existing per-player sweep for the players who just lost a wall, inside `waitUntil`. The sweep changes from "record" to "claim", so the cron and the nudge can never send the same item twice.

**Tech Stack:** Cloudflare Worker + D1 (Hono), Vite + React 19 + TanStack Router, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-push-notifications-design.md` (approved 27 Nov; half 1 is on `multi-gym`; this plan builds "Half 2").

## Global Constraints

- **Hard rules (CLAUDE.md):** never deploy, push, or run a remote migration; local D1 only; no secrets in the repo; commit only the task's files, by explicit path.
- **No new migration.** The ask state lives on the device and nothing new goes in the database. A migration added on another branch therefore can't collide with this work.
- **Spec anti-goals:**
  - No prompt during logging or the tick moment itself. The ask comes after **Continue**, never before.
  - Never ask on first open, before the climber has done anything.
  - No push names anyone the inbox wouldn't.
  - Quiet hours and the throttles apply to the nudge exactly as they do to the cron.
- **Ask copy (spec):** heading "Get told when someone takes your wall". Buttons **Turn on** and **Not now**.
- **Ask policy (spec):**
  - Ask once, after Continue on a "Climb logged!".
  - **Not now** hides the ask until the climber logs again at least 7 days later.
  - After a second **Not now**, the climber is never asked again.
- **iPhone Safari, not installed** (`state === 'install-needed'`): the sheet shows `InstallSteps` and never calls the permission prompt.
- **Browser permission denied** (`denied`): never ask, never re-prompt.
- **Verification rule:**
  - Click every visible change through at 390 px and at desktop.
  - Save screenshots to `docs/screenshots/c2/` with a `half2-` prefix.
  - A real push tap can be checked in desktop Chrome. iPhone delivery is reported as "not verified".
- **Files other sessions are changing.** Keep edits there small and say in the task report exactly which lines changed:
  - `gemini-v2` will touch `apps/web/src/map/*` and `apps/worker/src/gym-room.ts`. This plan does not touch `gym-room.ts`. It touches `apps/web/src/map/` only if Task 2 needs it (it should not; the change lives in `screens/Map.tsx`).

## Review Focus

1. **One wall vs many.** "Ana took the Cave and 2 more" must open the map at that gym with no sheet. Only a push about exactly one wall carries `&wall=` (Task 1 test).
2. **A `wall` id the map doesn't know.** The id may be an area (region) unit, a wall that's gone, or a wall at a different gym than the payload. The map opens with nothing selected and no error (Task 2 test).
3. **Back after the deep link.** The param is removed with `replace`, so reload and Back don't reopen the sheet over and over (Task 2 e2e).
4. **Cron and nudge race.** Both sweeps see the same fresh item, but only the sweep whose insert into `push_sent` changes a row sends it (Task 4 test).
5. **Storage blocked** (private window). The ask policy reads "never asked" and the write fails quietly. The sheet may then show again on a later Continue, but it must never throw (Task 3 unit test).

---

### Task 1: The push URL opens the wall

**Files:**
- Modify: `apps/worker/src/push/compose.ts` (`urlOf`, the `composePushes` call site)
- Test: `apps/worker/test/push-compose.test.ts`

**Interfaces:**
- Consumes: `SourcedItem.wallId` (string | null) from `apps/worker/src/inbox/items.ts`. Groups reach `composePushes` already thinned to the newest take per wall (`newestPerWall` in `sweep.ts`).
- Produces: wall-taken payload URL `/?gym=<slug>&wall=<wallId>` when the push covers exactly one item with a non-null `wallId`; otherwise `/?gym=<slug>` as today. Every other kind is unchanged.

- [ ] **Step 1: Write the failing tests** in `push-compose.test.ts`:
  - `it('one taken wall opens its sheet: /?gym=sst&wall=<id>')` asserts `payload.url === '/?gym=sst&wall=w1'`.
  - `it('several taken walls open the map without a sheet')` asserts `payload.url === '/?gym=sst'` for a group of 3.
  - `it('a wall id is URL-encoded')`: a `wallId` of `'a b&c'` gives `'/?gym=sst&wall=a%20b%26c'`.
- [ ] **Step 2: Run** `cd apps/worker && npx vitest run test/push-compose.test.ts`. Expect the 3 new tests to FAIL.
- [ ] **Step 3: Implement.** `urlOf(kind, gymSlug, group)` builds the wall URL with `encodeURIComponent`.
- [ ] **Step 4: Run** the same file, then `npx vitest run test/push-sweep.test.ts`. Expect all to PASS (the sweep tests read `url`, so check they still agree).
- [ ] **Step 5: Commit** `apps/worker/src/push/compose.ts apps/worker/test/push-compose.test.ts` with the message `feat(push): a single taken wall's push opens its sheet`.

### Task 2: The map opens a wall from `?wall=`

**Files:**
- Create: `apps/web/src/map/wallParam.ts`, holding pure helpers. It's a new file, so it can't conflict with gemini-v2's edits to existing files.
- Test: `apps/web/src/map/wallParam.test.ts`
- Modify: `apps/web/src/screens/Map.tsx` (one effect next to `const [selected, setSelected]`)
- Test: `apps/web/e2e/notifications.spec.ts` (new test)

**Interfaces:**
- Produces:
  - `wallFromSearch(search: unknown): string | null`. It returns the `wall` param when it's a non-empty string, otherwise `null`.
  - `withoutWallParam(search: Record<string, unknown>): Record<string, unknown>`. It's the same search object minus `wall`, with every other param (including `gym`) kept.
- Behavior in `MapScreen`:
  - Once `gym.data` has loaded and the URL has `wall`, the effect does two things:
    - When `gym.data.walls` contains that id, it calls `setSelected(id)`. An unknown id selects nothing.
    - Either way, it calls `router.navigate({ to: pathname, search: withoutWallParam(search), replace: true })`.
  - It runs once per distinct `wall` value. Mirror the pattern `GymContext.tsx` uses for `withoutGymParam`.

- [ ] **Step 1: Write the failing unit tests** in `wallParam.test.ts`:
  - `wallFromSearch({ wall: 'w1', gym: 'sst' })` returns `'w1'`.
  - `wallFromSearch({ wall: '' })`, `wallFromSearch({ wall: 3 })` and `wallFromSearch(null)` each return `null`.
  - `withoutWallParam({ gym: 'sst', wall: 'w1', x: '1' })` returns `{ gym: 'sst', x: '1' }`.
- [ ] **Step 2: Run** `cd apps/web && npx vitest run src/map/wallParam.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement** `wallParam.ts` and the `Map.tsx` effect.
- [ ] **Step 4: Run** the unit test again. Expect PASS.
- [ ] **Step 5: Write the e2e** in `notifications.spec.ts`. Use the stubbed gym payload that `map.spec.ts` already uses.
  - `test('?wall= opens that wall\'s sheet once and leaves the URL', ...)`:
    - Go to `/?gym=sst&wall=<a wall id in the fixture>`.
    - Expect the wall sheet heading with that wall's name.
    - Expect `page.url()` to have no `wall=` but still have `gym=sst`.
    - Close the sheet, reload, and expect no sheet.
  - `test('an unknown ?wall= opens the map with nothing selected', ...)`: expect no wall sheet and no console error.
- [ ] **Step 6: Run** `npx playwright test e2e/notifications.spec.ts`. Expect PASS on the desktop and mobile projects.
- [ ] **Step 7: Commit** `apps/web/src/map/wallParam.ts apps/web/src/map/wallParam.test.ts apps/web/src/screens/Map.tsx apps/web/e2e/notifications.spec.ts` with the message `feat(map): ?wall= opens that wall's sheet once`.

### Task 3: The ask after Continue

**Files:**
- Create: `apps/web/src/push/askPolicy.ts` and `apps/web/src/push/askPolicy.test.ts`
- Create: `apps/web/src/push/PushAskSheet.tsx`
- Modify: `apps/web/src/screens/Map.tsx` (`onContinue`, plus render the sheet)
- Test: `apps/web/e2e/notifications.spec.ts` (new tests)
- Screenshots: `docs/screenshots/c2/half2-ask-{390,1280}.png` and `half2-ask-install-390.png`

**Interfaces:**
- Consumes: `usePush(): { state, checked, enable, busy }` from `push/usePush.ts`; `InstallSteps` from `push/InstallSteps.tsx`; `useMe()` from `session`.
- Produces:
  - `type AskRecord = { notNow: number; lastAt: number; done: boolean }`. It's stored as JSON under the localStorage key `vekt.pushAsk`, read through a wrapped `try`, following the `gym/storage.ts` pattern.
  - `readAsk(): AskRecord`. It returns `{ notNow: 0, lastAt: 0, done: false }` when storage is missing, invalid or blocked.
  - `shouldAsk(rec: AskRecord, now: number): boolean`. It's false when `done` is set or `notNow >= 2`. With `notNow === 1` it's true only once `now - rec.lastAt >= 7 * 24 * 3_600_000`. With `notNow === 0` it's true.
  - `recordNotNow(now: number): void`. It sets `notNow + 1` and `lastAt = now`.
  - `recordDone(): void`. It sets `done = true`.
  - `PushAskSheet({ state, busy, onTurnOn, onNotNow }: { state: 'ready' | 'install-needed'; busy: boolean; onTurnOn(): void; onNotNow(): void })`.
- **When the sheet opens.** In `Map.tsx`, `onContinue` opens it only when all of these hold:
  - the player is signed in (`me.data`);
  - `checked` is true;
  - `state` is `'ready'` or `'install-needed'`;
  - `shouldAsk(readAsk(), Date.now())` is true.
  Any other state (`on`, `denied`, `unsupported`, or not checked yet) never opens it.
- **What the buttons do.**
  - **Turn on:** `recordDone()`, then `await enable()`, then close. Whatever the browser answers, the ask is done, because a denied permission is final in Settings.
  - **Not now**, and the install variant's **Got it:** `recordNotNow(Date.now())`, then close.
- **Look.** Use the same sheet pattern as `gym/GymFirstRun.tsx`: bottom sheet, focus trapped, Escape counts as **Not now**.
  - Heading: "Get told when someone takes your wall".
  - Ready variant: one supporting line, then **Turn on** (primary) and **Not now**.
  - Install variant: `InstallSteps`, then **Got it**.
  - Supporting copy is the builder's call, in DESIGN.md's voice.

- [ ] **Step 1: Write the failing unit tests** in `askPolicy.test.ts`:
  - `shouldAsk({notNow:0,lastAt:0,done:false}, T)` is `true`.
  - With `{notNow:1,lastAt:T}`, `shouldAsk` is `false` at `T + 7d - 1` and `true` at `T + 7d`.
  - `{notNow:2}` gives `false`, and so does `{done:true}`.
  - `readAsk()` returns the empty record when `localStorage.getItem` throws (stub it to throw) and when the stored JSON is invalid.
  - `recordNotNow` twice gives `notNow: 2`.
- [ ] **Step 2: Run** `cd apps/web && npx vitest run src/push/askPolicy.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement** `askPolicy.ts`, then `PushAskSheet.tsx`, then the `Map.tsx` wiring.
- [ ] **Step 4: Run** the unit tests. Expect PASS.
- [ ] **Step 5: Write the e2e** in `notifications.spec.ts`. Reuse the push stubs this file already has, and the log flow `log.spec.ts` uses to reach the tick moment.
  - `test('the ask opens after Continue, not before, and Turn on subscribes', ...)`:
    - Log a climb.
    - Expect the tick moment visible and no "Get told when someone takes your wall".
    - Click Continue and expect the sheet.
    - Click Turn on and expect the subscribe POST and the sheet closed.
    - Log again, click Continue, and expect no sheet.
  - `test('Not now hides it for 7 days, and a second Not now ends it', ...)`:
    - Click Not now.
    - Log again on the same day: no sheet.
    - Move the clock forward 7 days (`page.clock`), log, and the sheet shows.
    - Click Not now, move another 7 days forward, log: no sheet.
  - `test.describe('on an iPhone in Safari')` → `test('the ask shows the Home Screen steps and never prompts', ...)`:
    - The sheet shows "Add VEKT to your Home Screen".
    - `Notification.requestPermission` is not called. Spy on it with `addInitScript`.
  - `test('a denied browser is never asked', ...)`: no sheet after Continue.
  - In the `shots` describe, add the three `half2-ask` screenshots.
- [ ] **Step 6: Run** `npx playwright test e2e/notifications.spec.ts e2e/log.spec.ts`. Expect PASS on both projects, with the tick moment's existing tests unchanged.
- [ ] **Step 7: Commit** the five source/test files plus the three screenshots, by explicit path, with the message `feat(push): ask once after the tick moment's Continue`.

### Task 4: The instant nudge for a taken wall

**Files:**
- Modify: `apps/worker/src/push/sweep.ts`. Change "record" to "claim", and export `pushSweepFor`.
- Modify: `apps/worker/src/routes/log.ts`. Add one block after step 5 (Live state).
- Test: `apps/worker/test/push-sweep.test.ts` and `apps/worker/test/log.test.ts`

**Interfaces:**
- Produces:
  - `pushSweepFor(env: Env, userIds: string[], now: number): Promise<number>`, exported from `sweep.ts`.
    - It runs the same per-player sweep as the cron, for those ids only.
    - It only picks players who have a subscription and aren't deleted, using the same `SELECT` as `pushSweep` with `AND p.id IN (...)`.
    - It catches and logs every per-player error.
    - It does not prune.
- **Claim instead of record.** Each `push_sent` row is inserted with `INSERT OR IGNORE` in one `db.batch`. An item is fresh for this sweep only if its statement's `meta.changes === 1`. The quiet-hours league hold stays as it is: held items are never inserted.
- **The log route.** After `applyAscents`:
  - Read `SELECT DISTINCT user_id FROM layer_events WHERE gym_id = ? AND type = 'lost' AND prev_user_id = ? AND at >= ?`, bound to `gym.id`, `userId` and `now - 60_000`.
  - When there are rows, call `x.waitUntil(pushSweepFor(x.env, ids, Date.now()))`.
  - Add `waitUntil: (p: Promise<unknown>) => void` to `Ctx`, built in the handler from `c.executionCtx.waitUntil`. Don't import Hono context into `processLog`.
  - Hono's `c.executionCtx` getter throws when a test calls the app with no execution context. In that case, fall back to `(p) => void p.catch(console.error)`.
  - The `log.test.ts` test passes its own `{ waitUntil, passThroughOnException }` as the third argument to `app.fetch`, so it can await the promise.
  - The route's response must never wait on, or fail because of, the nudge. Wrap it in try/catch with `console.error`.

- [ ] **Step 1: Write the failing tests.**
  - In `push-sweep.test.ts`:
    - `it('two sweeps racing over the same fresh item send it once')`: start `pushSweep(f.env, NOW)` and `pushSweepFor(f.env, ['me'], NOW)` together with `Promise.all`, after a `lost` row. Expect `sendPush` called exactly once.
    - `it('pushSweepFor sweeps only the named, subscribed players')`: `me` and `ana` are both subscribed and both lost a wall. `pushSweepFor(env, ['me'], NOW)` sends only to `me`'s endpoint.
    - `it('pushSweepFor respects quiet hours and the wall throttle')`:
      - At 23:00 Chicago, nothing is sent.
      - At 12:00, a second take of the same wall within 60 minutes is not sent.
  - In `log.test.ts`:
    - `it('a take nudges the loser\'s push sweep')`: `ana` holds a wall and is subscribed with a baseline, and `me` logs a take. Expect `waitUntil` called once, and after awaiting the promise it was given, `sendPush` was called for `ana`'s endpoint with body `'Mat took <wall>'`. Mock `../src/push/webpush` as `push-sweep.test.ts` does.
    - `it('a log that takes nothing schedules no nudge')`.
- [ ] **Step 2: Run** `cd apps/worker && npx vitest run test/push-sweep.test.ts test/log.test.ts`. Expect the new tests to FAIL.
- [ ] **Step 3: Implement** the claim change, `pushSweepFor`, and the log-route block.
- [ ] **Step 4: Run** the full suite, `npx vitest run`, and `npm run typecheck` at the repo root. Expect all PASS.
- [ ] **Step 5: Check it locally.**
  - Run the local cron receiver as half 1 did (`docs/screenshots/c2/real-push-check.md`).
  - Log a take as a second test player in the browser pane.
  - Confirm that the first player's endpoint receives the push within seconds, and that the next cron sweep (`/cdn-cgi/handler/scheduled`) sends nothing more.
  - Append what you saw to `real-push-check.md`.
- [ ] **Step 6: Commit** `apps/worker/src/push/sweep.ts apps/worker/src/routes/log.ts apps/worker/test/push-sweep.test.ts apps/worker/test/log.test.ts docs/screenshots/c2/real-push-check.md` with the message `feat(push): a taken wall pushes within seconds`.
