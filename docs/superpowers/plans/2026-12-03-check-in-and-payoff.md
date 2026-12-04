# Check-in and payoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A send takes a piece when the climber was checked in at the gym that day and logs it the same day; taking a piece pays extra XP; the after-logging screen says so in the approved words.

**Architecture:** The worker records one visit row per player, gym and gym-local day, from a new check-in endpoint and from any log whose position passes the gym check. The log route decides "counts for territory" from that row instead of from the position at the tap. Capture XP is written to `xp_ledger` from the diffs `GymRoom.applyAscents` already returns. The web app checks in when it opens or returns to the foreground, shows the state, and reads the new reasons.

**Tech Stack:** Cloudflare Worker (Hono, D1, Durable Object `GymRoom`), Vitest with `node:sqlite` (`apps/worker/test/d1.ts`), React 19, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-log-and-payoff-design.md` (approved 2026-12-03). Umbrella: `docs/superpowers/specs/2026-12-03-one-game-design.md`, rule 1 for the XP values.

## Starting point

- Work in a new worktree cut from `refs/heads/claude/identity-pass-64072c`, not from `multi-gym`. That branch already has wall and piece names (`552c947`) and the centre Log button (`227867d`).
- That branch's worktree also holds **uncommitted** changes to `TickMoment.tsx`, `Payoff.tsx`, `takeLine.ts`, `WallSheet.tsx`, `Map.tsx`, `router.tsx` and four e2e specs. They belong to another session. Do not start until the owner has had them committed on that branch or said to leave them out. Task 6 edits `takeLine.ts` and `TickMoment.tsx` and will conflict otherwise.
- The two spec files are uncommitted in the main checkout. Copy them into the worktree at the same paths as the first step of Task 1 and commit them with it.

## Where this plan departs from the spec

- **The piece changing ink on the map.** The spec's sketch puts it at the top of the after-logging screen. On this branch the map already plays that reaction (`Payoff.tsx`, `logReaction.ts`) before the screen appears, so the plan does not draw it a second time.
- **"See the map" and "Done".** The screen keeps its single `Continue` button. A log starts from a piece's sheet on the map, so `Continue` already returns to the map on that piece.
- **A batch across several pieces.** A batch is logged from one piece's sheet, so it concerns one piece. The spec's "one line per piece" rule has nothing to act on yet.

- **A send proven at the tap keeps today's 24-hour window.** If the send's own position passes the gym check and the gym was open when it was tapped, it counts whenever the queue syncs within the existing 24 hours, even past midnight. The spec's same-day deadline is applied to sends that rely on a check-in. Without this, a climber with no signal at the wall would lose a piece they take today.
- **A fourth check-in wording.** When the browser has not yet been asked for location (or forgets between visits, as Safari on iPhone can), the line reads `Not checked in` with a `Check in` button. `Location is off` is kept for a refusal.

## Global Constraints

- No deploy, push, merge, remote D1 migration or `--apply`. Local commits only, one per task, as each task's last step says.
- Never read `apps/worker/.dev.vars`. No secrets in code or reports.
- Never drop a `data-*` attribute an existing Playwright spec asserts on.
- A visit row stores no coordinates.
- "Day" always means the gym's local calendar day, from `gyms.timezone`, formatted `YYYY-MM-DD`.
- A check-in is recorded only while the gym is open (`isOpenAt`).
- A send counts for territory when either: (a) a visit exists for the gym-local day of the send **and** it is logged on that same gym-local day; or (b) the send's own position passes the gym check and the gym was open at the tap, within the existing 24-hour limit.
- XP values: first send of a climb 10 (unchanged, `cfg.xpPerSend`); taking a piece +15; taking the last piece of a wall +30. Repeats pay 0.
- Copy for a saved send with no check-in or an earlier day, exactly: `Saved. Walls need a check-in at the gym the same day.`
- The check-in line's exact labels: `Checked in at {gym name}`; `Not checked in`; `Not checked in` with a `Check in` button when the browser has not been asked; `Location is off. Allow it in your browser settings.` when it was refused.
- Words: "piece" is a row of `walls` (a Plastic zone). "Wall" is a row of `regions`. Use `withThe()` and the names table from `552c947`; never print a zone id.
- Game feel (DESIGN.md, 2026-12-03): copy states facts, no exclamation marks, no new celebration, no bounce.

## Review Focus

1. **A log sent between closing time and midnight.** The climber checked in at 19:00, the gym closed at 23:00, they log at 23:30. It must count. (Task 2)
2. **A log sent just after midnight for a send before midnight.** `tappedAt` is 23:50, the request arrives at 00:05. It must save as `stale`, pay XP, take nothing. (Task 2)
3. **The app opened outside a closed gym.** No visit is recorded, and a log that evening is `unverified`. (Tasks 1 and 2)
4. **A retried offline queue.** The same `clientId`s posted twice must return the same XP, capture bonus included, and write no second ledger row. (Task 3)
5. **Location permission not yet granted.** The app must not raise the browser's permission prompt on open. It shows `Not checked in` with a `Check in` button, and only that button asks. (Tasks 4 and 5)
6. **No signal at the wall.** The check-in call fails and the queue syncs after midnight. A send tapped at the gym while it was open must still count. (Task 2)
7. **The phone promises a piece the server will not give.** With no check-in, or with Yesterday chosen, the map must not show `You took …` before the server answers. (Task 5)

---

### Task 1: Visits table and the check-in route

**Files:**
- Create: `apps/worker/migrations/0024_visits.sql`, `apps/worker/src/visits.ts`, `apps/worker/src/routes/checkin.ts`, `apps/worker/test/checkin.test.ts`
- Modify: `apps/worker/src/db/schema.ts` (add `visits`), `apps/worker/src/index.ts` (mount `/api/checkin`), `packages/shared/src/api.ts` (schemas below), `apps/worker/src/routes/export.ts` (add `visits` to the export), `apps/worker/src/routes/privacy.ts` or wherever account deletion removes a player's rows (delete their visits), and the matching `export-route.test.ts` / `privacy-route.test.ts`

**Interfaces:**
- Produces, table `visits`: `user_id TEXT NOT NULL`, `gym_id TEXT NOT NULL`, `local_day TEXT NOT NULL`, `first_seen INTEGER NOT NULL`, `last_seen INTEGER NOT NULL`, primary key `(user_id, gym_id, local_day)`.
- Produces, `apps/worker/src/visits.ts`:
  - `localDay(ms: number, timeZone: string): string` returns `YYYY-MM-DD`.
  - `recordVisit(db: D1Database, userId: string, gym: { id: string; timezone: string }, hours: OpenHours, now: number): Promise<boolean>` upserts the row and returns `true`; returns `false` and writes nothing when `!isOpenAt(now, gym.timezone, hours)`.
  - `visitStatement(db, userId, gymId, day, now): D1PreparedStatement` the same upsert as a statement, for the log route's batch.
  - `hasVisit(db: D1Database, userId: string, gymId: string, day: string): Promise<boolean>`.
- Produces, `packages/shared/src/api.ts`:
  - `CheckInRequestSchema = z.object({ gym: <same regex as LogRequestSchema.gym>, geo: GeoFixSchema })`
  - `CheckInResponseSchema = z.object({ state: z.enum(['checked_in', 'not_at_gym', 'closed']), day: z.string() })` and types `CheckInRequest`, `CheckInResponse`.
- Produces, routes: `POST /api/checkin` (body `CheckInRequest`) and `GET /api/checkin?gym=<slug>`, both answering `CheckInResponse`, both `Cache-Control: no-store`, both behind `requirePlayer`.

- [ ] **Step 1: Copy the two spec files into the worktree** at `docs/superpowers/specs/`.

- [ ] **Step 2: Write the failing tests** in `apps/worker/test/checkin.test.ts`. Reuse the seed, `AT_GYM`, `FAR`, `HOURS`, `NOW` and the signed-in request helper from `test/log.test.ts` (copy the helper; do not import from a test file).

```ts
it('at the gym while open: checked_in, and one visits row with no coordinates', …)
// POST {gym:'sst', geo: AT_GYM} at NOW → 200 {state:'checked_in', day:'2026-11-18'}
// select * from visits → 1 row: local_day '2026-11-18', first_seen NOW, last_seen NOW
// the row's column names are exactly user_id, gym_id, local_day, first_seen, last_seen

it('a second check-in the same day moves last_seen only', …)
// second POST at NOW + HOUR → still 1 row, first_seen NOW, last_seen NOW + HOUR

it('far from the gym: not_at_gym, nothing written', …)   // geo: FAR → 0 rows
it('at the gym while closed: closed, nothing written', …)  // Wed 03:00 Chicago → 0 rows
it('GET reports today\'s state without a position', …)     // after a check-in → checked_in; before → not_at_gym
it('is 401 without a session, 404 for an unknown gym, 400 on a bad body', …)
it('localDay follows the gym\'s timezone across UTC midnight', …)
// localDay(Date.UTC(2026,10,19,5,30), 'America/Chicago') === '2026-11-18'
```

Add to `export-route.test.ts`: the export contains `visits: [{ gym, localDay, firstSeen, lastSeen }]` for the player. Add to the deletion test: the player's `visits` rows are gone.

- [ ] **Step 3: Run them and see them fail.** Run: `npm test -w apps/worker -- checkin export-route privacy-route`. Expected: FAIL (no such table `visits`, 404 on `/api/checkin`).

- [ ] **Step 4: Implement** the migration, `visits.ts`, the route, the schema entry, the export field and the deletion. `POST` answers `closed` before it looks at the position.

- [ ] **Step 5: Run the tests.** Run: `npm test -w apps/worker`. Expected: all pass.

- [ ] **Step 6: Commit.** `git commit -m "feat(checkin): one visit per player, gym and day; check-in route"`

### Task 2: The log route decides territory from the visit

**Files:**
- Modify: `apps/worker/src/routes/log.ts`, `packages/shared/src/api.ts` (comment on `LOG_REASONS` only; the list is unchanged), `apps/worker/test/log.test.ts`

**Interfaces:**
- Consumes: `localDay`, `hasVisit`, `visitStatement`, `isOpenAt` from Task 1.
- Produces: the same `LogResponse`. Reasons keep their names and change meaning as below.

The rule, in `processLog`, per send. `sendDay = localDay(effectiveAt, tz)`, `today = localDay(now, tz)`:

1. `provenAtTap` = `geoStatus === 'verified'` and `isOpenAt(effectiveAt, …)`. When true, add `visitStatement(…, sendDay, effectiveAt)` to the batch (once per distinct day in the request) and the send counts under rule (b). The position sent with a send is the one taken at the tap (`useLogQueue.tsx` attaches it when the send is queued); confirm that before relying on it, and if it is taken at sync time, stop and report.
2. `visited` = a visit row exists for `sendDay` (one `hasVisit` query per distinct day in the request).
3. First reason that applies:
   - `stale` when `effectiveAt < now - maxBackdateHours`, **or** when `!provenAtTap` and `sendDay !== today`
   - `old_set` when the set has ended (unchanged)
   - `outside_hours` when `!provenAtTap`, `!visited`, `geoStatus === 'verified'` and the gym is closed at `effectiveAt`
   - `unverified` when `!provenAtTap` and `!visited`
   - `ungraded`, then `held` (unchanged)
4. `counts`, XP and everything after are unchanged.

- [ ] **Step 1: Write the failing tests** in `log.test.ts`, in a new `describe('check-in decides territory')`. Insert visits directly with SQL.

```ts
it('checked in earlier, logging from far away the same day: counts, no reason', …)
// visits row for '2026-11-18'; send {geo: FAR, tappedAt: NOW} → countsForTerritory true, reason undefined, points 100
it('checked in, logging with no position at all: counts', …)            // geo: null
it('checked in, logging after closing but before midnight: counts', …)   // now = Wed 23:30 Chicago, tappedAt = now
it('no visit, far away: unverified, 0 points, still +10 XP', …)
it('a verified tap while open records the visit and counts', …)          // no prior row; after: 1 visits row for today
it('Review Focus: tapped at the gym while open, synced after midnight with no visit row: counts, and a visit is written for the day of the tap', …)
// tappedAt = Wed 21:00 with geo AT_GYM, now = Thu 07:00 → countsForTerritory true; visits has local_day '2026-11-18'
it('send before midnight, request after midnight: stale, XP paid, takes nothing', …)
// visit for 11-18; tappedAt = Wed 23:50, now = Thu 00:05 → reason 'stale', countsForTerritory false, xp 10
it('yesterday\'s visit does not cover today', …)                         // visit for 11-17 only, send today from FAR → unverified
it('a verified tap outside a closed gym with no visit: outside_hours, and no visit is written', …)
```

Update the existing tests whose meaning changed: "outside_hours beats unverified" and "stale wins over every other reason" keep passing with the order above; any existing test that expects `unverified` for a far-away tap still does, because it has no visit.

- [ ] **Step 2: Run and see the new tests fail.** Run: `npm test -w apps/worker -- log`. Expected: the nine new tests FAIL, the rest pass.

- [ ] **Step 3: Implement the rule above** in `processLog`. Rewrite the reason-order comment and the `LOG_REASONS` doc comment to match.

- [ ] **Step 4: Run.** `npm test -w apps/worker`. Expected: all pass.

- [ ] **Step 5: Commit.** `git commit -m "feat(log): a same-day check-in decides whether a send takes territory"`

### Task 3: XP for taking a piece and a wall

**Files:**
- Modify: `packages/engine/src/config.ts` (add `captureXp: { piece: 15, wall: 30 }` to `GymConfig` and `DEFAULT_CONFIG`), `apps/worker/src/db/schema.ts` (`xpLedger.kind` enum gains `'capture'` and `'capture_wall'`; `xp_ledger.kind` has no SQL CHECK, so no migration), `apps/worker/src/routes/log.ts`, `apps/worker/test/log.test.ts`
- Modify: `apps/worker/src/routes/sessions.ts` line 47, which sums `kind = 'send'` XP per ascent: include `capture` and `capture_wall` so a session's XP matches what the climber was shown, with a test in the sessions route's test file. Leave `league.ts` line 24 alone: it sums all XP and counts sends, both still correct.
- Check: every place that lists `xp_ledger` kinds by name (grep `'bounty'` in `apps/worker/src` and `packages/shared/src`) and add the two kinds where a kind is labelled or typed.

**Interfaces:**
- Consumes: `LayerDiff[]` returned by `GymRoom.applyAscents` (`{ before, after, flipped }`, `after.holder?.userId`, the layer's unit and tier).
- Produces: `accepted[].xp` now includes any capture XP tied to that ascent. No new response field.

Rule, after step 5 of `processLog` (the `applyAscents` call):

- Consider only pieces on which this request has a counting, non-repeat ascent that is not held. A diff on any other piece pays nothing, whoever it flips to.
- For each such piece with a diff where `flipped` and `after.holder?.userId === userId`: pay `cfg.captureXp.piece`, kind `capture`, `ref_id` = the id of the first such ascent on that piece in this request.
- A held send that flips a piece later, when its hold clears, pays no capture XP. This is accepted for now.
- Then, for each wall (region) that contains such a piece: if the player now holds every piece layer of that wall at that tier (read from `GymRoom.getState`), pay `cfg.captureXp.wall`, kind `capture_wall`, same `ref_id`.
- Insert with `WHERE NOT EXISTS` on `(kind, ref_id)` so a second run pays nothing.
- A `GymRoom` failure pays nothing and does not fail the log, as today.
- The replay query in step 1 of `processLog` sums `xp` over kinds `send`, `capture` and `capture_wall` for the ascent, so a retried queue reports the same number.
- Add the capture XP to the matching `accepted` entry's `xp` before returning.

- [ ] **Step 1: Write the failing tests.** The suite's `env.GYM_ROOM` is a stub that records calls in `applied`; extend the stub so a test can set the diffs `applyAscents` returns and the layers `getState` returns.

```ts
it('taking a piece pays 15 on top of the send: xp 25, one capture row', …)
it('a send that takes nothing pays 10 and writes no capture row', …)
it('taking the last piece of a wall pays 15 + 30: xp 55', …)
it('two sends on one piece in a batch: the bonus is on the first only (25 and 10)', …)
it('Review Focus: the same queue posted twice returns 25 again and writes no second row', …)
it('GymRoom throwing pays the send XP only and the log still succeeds', …)
it('a diff that flips a piece this request did not send on pays nothing', …)
it('a held send pays no capture XP', …)
```

- [ ] **Step 2: Run and see them fail.** `npm test -w apps/worker -- log`. Expected: the eight new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** `npm test -w apps/worker && npm test -w packages/engine`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -m "feat(xp): 15 for taking a piece, 30 for the last piece of a wall"`

### Task 4: The web app checks in

**Files:**
- Create: `apps/web/src/log/checkIn.ts`, `apps/web/src/log/checkIn.test.ts`, `apps/web/src/log/CheckInStatus.tsx`
- Modify: the app's provider tree where `LogQueueProvider` is mounted (mount `CheckInProvider` beside it)

**Interfaces:**
- Consumes: `POST`/`GET /api/checkin` and `CheckInResponse` from Task 1; `getFix()` from `useLogQueue.tsx`.
- Produces:
  - `type CheckInState = 'checked_in' | 'not_checked_in' | 'can_ask' | 'location_off' | 'unknown'`
  - `nextAttemptDue(lastAttemptAt: number | null, now: number): boolean` true when `lastAttemptAt` is null or at least 5 minutes old.
  - `stateFrom(permission: 'granted' | 'prompt' | 'denied' | 'unsupported', res: CheckInResponse | null): CheckInState` — `prompt` gives `can_ask`; `denied` and `unsupported` give `location_off`; a response of `checked_in` gives `checked_in` whatever the permission; `granted` with `checked_in` gives `checked_in`; `granted` with `not_at_gym` or `closed` gives `not_checked_in`; `granted` with `null` gives `unknown`.
  - `CheckInProvider`, `useCheckIn(): { state: CheckInState; gymName: string; ask: () => void }`. `ask` is the only code path that may raise the browser's permission prompt.
  - `<CheckInStatus />` renders one line with `data-checkin={state}` and the exact label from Global Constraints; nothing while `unknown`. In `can_ask` it renders `Not checked in` and a button `Check in` that calls `ask`. In `location_off` there is no button.

Behaviour: on mount, on `visibilitychange` to visible, and when the selected gym changes, if `nextAttemptDue`: read `navigator.permissions.query({ name: 'geolocation' })`; only when `granted`, call `getFix()` and `POST`; otherwise `GET` once to learn whether today is already checked in (a log earlier may have recorded it) and keep `can_ask` or `location_off` unless the answer is `checked_in`. A `checked_in` answer for today is kept until the local day changes; it is never downgraded by a later `not_at_gym`.

- [ ] **Step 1: Write the failing unit tests** for `nextAttemptDue` (null, 4 min 59 s, 5 min) and `stateFrom` (every row of the mapping above, plus: a stored `checked_in` is not downgraded by `not_at_gym`).
- [ ] **Step 2: Run and see them fail.** `npm test -w apps/web -- checkIn`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the three files and mount the provider.
- [ ] **Step 4: Run.** `npm test -w apps/web`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -m "feat(checkin): the app checks in on open and shows its state"`

### Task 5: Show the check-in state; log an earlier day

**Files:**
- Modify: `apps/web/src/screens/Map.tsx` (the status line beside the view switch), `apps/web/src/map/WallSheet.tsx` (above the `Log N` button), `apps/web/src/log/useLogQueue.tsx` (accept a `when`), `apps/web/e2e/log-anywhere.spec.ts`
- Create: `apps/web/e2e/check-in.spec.ts`

**Interfaces:**
- Consumes: `useCheckIn`, `<CheckInStatus />` from Task 4.
- Produces: `canTake(state: CheckInState, when: 'today' | 'yesterday', hasFreshFix: boolean): boolean` in `checkIn.ts`: true when `when === 'today'` and (`state === 'checked_in'` or `hasFreshFix`). `hasFreshFix` is `cachedFix() !== null`. When false, the log's `PayoffRun` carries `line: null` and the map plays no flip or claim, only the plain log reaction; the server's answer on the after-logging screen is then the first thing that says what happened. Unit-test all four combinations.
- Produces: the log sheet's `When` control, two chips with `data-log-when="today"` (default, pressed) and `data-log-when="yesterday"`. With `yesterday`, each queued send's `tappedAt` is the device's local midnight today minus 60 000 ms. The chip resets to `today` when the sheet closes.

- [ ] **Step 1: Write the failing Playwright spec** `check-in.spec.ts`, at 390 × 844 and 1280 × 800, using the browser context's `geolocation` and `permissions` options and the suite's existing sign-in helper:

```ts
test('location granted at the gym: "Checked in at Silver Street" on the map and in the log sheet', …)
// expect(page.locator('[data-checkin="checked_in"]')).toHaveText('Checked in at Silver Street')
test('location granted far away: "Not checked in"', …)
test('Review Focus: permission not yet granted: "Not checked in" with a Check in button, and no permission prompt until it is pressed', …)
// context without the geolocation permission; assert navigator.geolocation.getCurrentPosition was not called on load
// (stub it with addInitScript and count calls); pressing "Check in" calls it once
test('Review Focus: no check-in and far away: the map shows no "You took" line before the server answers', …)
// expect(page.locator('[data-payoff-line]')).toHaveCount(0)
test('checked in, then far away: a logged climb still takes the piece', …)
// check in at the gym, setGeolocation to far away, log one climb → the take line is shown and no [data-tick-note]
test('Yesterday: the send is saved and the screen says walls need a same-day check-in', …)
```

- [ ] **Step 2: Run and see it fail.** First find how the e2e suite's local D1 gets its migrations (read `playwright.config.ts` and the worker's dev script). If it does not apply them itself, apply `0024` to the **local** D1 only, with the repo's local migration command and never with `--remote`. Then `npx playwright test check-in`. Expected: FAIL, no `[data-checkin]`.
- [ ] **Step 3: Implement.** On a phone the map's status line is one line: when it would overflow, the check-in label wins over the existing status text only in `location_off`; otherwise it sits after it.
- [ ] **Step 4: Run** `npx playwright test check-in log-anywhere log map shell`. Expected: all pass.
- [ ] **Step 5: Commit.** `git commit -m "feat(log): check-in state on the map and log sheet; log yesterday's climbs"`

### Task 6: The after-logging screen says it in the approved words

**Files:**
- Modify: `apps/web/src/log/takeLine.ts`, `apps/web/src/log/takeLine.test.ts`, `apps/web/src/log/TickMoment.tsx`, the e2e spec that asserts the tick moment's note

Read `TickMoment.tsx`, `takeLine.ts` and `takeLine.test.ts` as they are at the worktree's base commit before changing them. This task was written from an uncommitted draft of those files; where the committed code differs, keep its structure and apply only the wording and rendering rules below.

**Interfaces:**
- Consumes: `accepted[].reason`, `.kind`, `.xp` from the log response (Tasks 2 and 3).
- Produces: `noteFor(reasons: (LogReason | undefined)[], kinds: LogAccepted['kind'][]): string | null` exported from `takeLine.ts`.

`noteFor` returns, first match:

| When | Line |
|---|---|
| every send is `unverified`, `stale` or `outside_hours` | `Saved. Walls need a check-in at the gym the same day.` |
| every send is a `repeat` | `You've sent this one.` when one, `You've sent these.` when several |
| otherwise | today's wording for `old_set`, `ungraded`, `held`, unchanged; `null` when none applies |

`takeLine` keeps its lines. Two change to the design's wording: still behind becomes `{Piece}: {Holder} leads by {n} {send|sends}`, and holding with a rival becomes `You still hold {Piece}, now {n} {send|sends} ahead of {Rival}`.

In `TickMoment.tsx`: `[data-tick-note]` renders `noteFor(…)` in `text-fg-muted`, in the place the take line occupies when there is one. The XP tile shows the summed `xp` (capture XP is already inside it) and renders even when the sum is 0, without a `+`. `[data-tick-level]` and `[data-tick-pass]` always render once the response is in. No new element, tile or animation.

- [ ] **Step 1: Write the failing unit tests** in `takeLine.test.ts`: one per row of the `noteFor` table (with exact strings), a mixed batch (one counted, one unverified) returns `null`, and the two reworded `takeLine` lines with n = 1 and n = 2.
- [ ] **Step 2: Run and see them fail.** `npm test -w apps/web -- takeLine`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test -w apps/web && npx playwright test`. Expected: all pass; update only assertions whose text this task changed.
- [ ] **Step 5: Commit.** `git commit -m "feat(tick): the after-logging screen states what the send did, in the approved words"`

### Task 7: Check it the way a climber would

**Files:** none changed unless the check finds a fault. Screenshots go in `docs/screenshots/check-in-2026-12-03/`.

- [ ] **Step 1:** Apply migration `0024` to the **local** D1 only. Start the worker and the web app with `preview_start` (`worker`, then `dev` from `.claude/launch.json`).
- [ ] **Step 2:** At 390 px and at desktop width, in Light and in Dark, walk these and screenshot the end state of each. Use the branch's `/locate.html` page or Playwright's geolocation option to set the position; say which was used.
  1. Open the app at the gym: the map shows `Checked in at Silver Street`.
  2. Move the position far away, press Log, log one climb on a piece someone else holds with enough sends to take it: the screen leads with `You took …`, the XP tile reads 25 or more, level and Divisions rows show.
  3. Sign in as a second seeded player with no check-in, far away, log one climb: the grey line reads `Saved. Walls need a check-in at the gym the same day.` and the XP tile reads 10.
  4. Log the same climb again: `You've sent this one.`, XP tile 0 with no `+`.
  5. With location permission not yet granted: `Not checked in` and the `Check in` button; no prompt on load.
  6. In walk 3, also confirm the map showed no `You took …` line before the screen appeared.
- [ ] **Step 2b:** Safari on a real iPhone is not covered by any of this. Report it as "not verified on iPhone" and list what the owner should try on their phone: open the app at the gym, see whether it checks in without a tap, and whether it does again on the next visit.
- [ ] **Step 3:** Read the browser console and the worker log for errors in each walk. Fix what is found, re-run that task's tests, and repeat the walk.
- [ ] **Step 4:** Report: what was checked, the screenshots, and anything not verified with the reason.
