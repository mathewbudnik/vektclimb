# Weekly goal and streak Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A climber sets a weekly goal (1–7 sessions). You's This week becomes one weekly module: ring, day strip, stats vs last week, and a tappable 12-week chart with the goal line and streak. The tick moment gets one row when a log meets the goal.

**Architecture:** The goal history lives in a new D1 table, `weekly_goals`, where each row starts on a Monday. A pure worker function `weeksOf()` derives 12 weeks of detail, the streak and the best streak from all of the player's ascents, exposed by `GET /api/me/weeks`. `PUT /api/me/goal` writes a goal row. The web replaces `WeekSummary` with `WeekModule` plus `GoalSheet`. The tick moment uses a pure shared helper `goalMetBy()`.

**Tech Stack:** Zod (`packages/shared`), Hono + D1 (`apps/worker`, vitest with the sqlite fixture), React 19 + TanStack Query + Tailwind (`apps/web`, vitest + Playwright).

**Spec:** `docs/superpowers/specs/2026-12-06-weekly-goal-streak-design.md`. The mockups are `docs/superpowers/specs/goal-streak/v2-light.png`, `v2-dark.png` and `v2.html`. The v2 hero's "best 9 weeks" is dropped per the spec.

## Global Constraints

- Weeks run Monday–Sunday. `weekStart` is the Monday as `YYYY-MM-DD`. "This Monday" comes from `mondayOf(localDay(homeTz, now))`, where `homeTz` is the `DEFAULT_GYM` timezone, with fallback `'America/Chicago'`, exactly as `routes/progress.ts` does it.
- A session is one (gym slug, gym-local day) with at least one ascent. A session's week is `mondayOf(session day)`.
- A goal is an integer from 1 to 7, or null (no goal). The goal for week W is the `weekly_goals` row with the greatest `week_start <= W`. With no such row there's no goal.
- A week is met when `sessions >= (goal ?? 1)`. A week with 0 sessions is never met.
- Streak: the run of consecutive met weeks ending this week if it's met, otherwise ending last week. Best streak: the longest such run ever.
- Look: Strava pass. Colours only through `var(--bar)`, `var(--indigo)` / `bg-indigo`, `var(--tile)`, `var(--hair)`, `var(--hair-strong)`, `var(--fg)` and `var(--fg-muted)`. Chivo ≤600. 13 px muted labels, 22 px semibold numbers. No emoji, confetti or cheering copy.
- Exact copy: "This week", "Set a goal", "Edit goal", "Week of 13 Oct", "Back to this week", "2 of 3 sessions", "Goal met", "6-week streak", "Climbed 8 weeks in a row", "+3 vs last week", "−2 vs last week", "same as last week", "vs week before" (picked past week), "Sessions, last 12 weeks", "Goal", "Weekly goal", "Sessions per week. A session is a day you log at a gym.", "You climbed 3 or more times in 8 of the last 12 weeks.", "Your streak counts the weeks you meet it.", "The new goal starts Monday 8 Dec. This week keeps 3.", "Save goal", "Remove goal", tick row label "Week goal", value "3 of 3 sessions", aside "7-week streak".
- Migration number: **0034** (beta-video holds 0033).
- Don't touch `apps/web/src/map/WallSheet.tsx`, climb rows or anything else beta-video owns.
- After any e2e run: `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.

## Review Focus

1. **A goal change mid-week.** The first-ever goal applies this week; any later change (including remove) applies from next Monday, and this week's goal and `met` never move. Tested in Task 2 (`weeksOf`) and Task 3 (route).
2. **A flush that jumps past the goal**, for example queued offline days going 2 → 4 with goal 3, still shows the tick row once. Ascents flushed late into an existing session don't. Tested in Task 1 (`goalMetBy`).
3. **A climber with no goal and the existing run:** the streak equals Progress's `currentRun` on the same ascents. Tested in Task 2.
4. **Gaps and the edges of history:** a week with 0 sessions in the middle breaks the streak, and history longer than 12 weeks still counts toward the streak and best. Tested in Task 2.
5. **Theme and width:** the chart scales to the 390 px phone and the desktop left rail, and reads in both themes. Checked in Task 7 (e2e at 390, then a manual click-through).

---

### Task 1: Shared schemas and `goalMetBy`

**Files:**
- Modify: `packages/shared/src/api.ts` (after the Progress block, near line 681)
- Create: `packages/shared/src/weeks.ts`, `packages/shared/src/weeks.test.ts`
- Modify: `packages/shared/src/index.ts` (export `./weeks`)

**Interfaces:**
- Produces in `api.ts`:
  - `WeekSessionSchema = z.object({ day: z.string(), gym: GymSlug custom, ascentIds: z.array(z.string()) })`
  - `WeekSchema = z.object({ weekStart, goal: int 1..7 nullable, sessions: int, met: boolean, sessionDays: z.array(WeekSessionSchema), sends: int, flashes: int, hardest: z.object({ grade: int, wall: string, day: string }).nullable() })`
  - `WeeksSchema = z.object({ goal: int nullable, nextGoal: z.object({ sessions: int 1..7 nullable, from: z.string() }).nullable(), streak: int, bestStreak: int, weeks: z.array(WeekSchema) })`
  - `GoalBodySchema = z.object({ sessions: z.number().int().min(1).max(7).nullable() })`
  - The types `Week`, `Weeks`, `WeekSession` and `GoalBody`.
- Produces in `weeks.ts`: `goalMetBy(weeks: Weeks, ascentIds: readonly string[]): boolean`.
  - Take `w = weeks.weeks.at(-1)`. Return false when `w.goal === null`.
  - Otherwise `before` is the number of `w.sessionDays` with at least one id not in `ascentIds`.
  - Return `before < w.goal && w.goal <= w.sessions`.

- [ ] **Step 1: Write failing tests** in `weeks.test.ts`, using a small `week()` builder:
  - `goal 3, sessions 3, new session's ids all in ascentIds → true`
  - `goal 3, sessions 4 (jumped 2→4 via two new sessions) → true`
  - `goal 3, sessions 3, ascentIds only add to an existing session → false`
  - `goal 3, sessions 3, ascentIds include a late earlier ascent of a session that also has other ids → false`
  - `goal null → false`, and `sessions 2 of goal 3 → false`
  - `WeeksSchema.parse` accepts a full sample, and `GoalBodySchema` rejects `0` and `8` but accepts `null`.
- [ ] **Step 2:** `npm test -w packages/shared -- weeks` → FAIL (missing module).
- [ ] **Step 3:** Implement the schemas and `goalMetBy`.
- [ ] **Step 4:** `npm test -w packages/shared` and `npm run typecheck -w packages/shared` → PASS.
- [ ] **Step 5:** Commit `feat(shared): weeks schema and goalMetBy`.

### Task 2: Migration and the pure `weeksOf`

**Files:**
- Create: `apps/worker/migrations/0034_weekly_goals.sql`. Use the exact SQL in the spec's Data section (column `user_id`), plus a header comment in the style of 0032.
- Create: `apps/worker/src/weeks.ts`, `apps/worker/test/weeks.test.ts`

**Interfaces:**
- Consumes: `Weeks` and `Week` from Task 1.
- Produces:
  - `export type WeekRow = { id: string; at: number; flash: boolean; grade: number | null; wall: string; slug: GymSlug; tz: string }`
  - `export type GoalRow = { weekStart: string; sessions: number | null }`
  - `export function weeksOf(rows: WeekRow[], goals: GoalRow[], now: number, homeTz: string): Weeks`. `nextGoal` is the row with `weekStart > thisMonday`, if any. `goal` is the goal in force this Monday.
  - `export function goalRowWeek(hasAnyGoalRow: boolean, now: number, homeTz: string): string`. Returns this Monday when there's no row yet, otherwise next Monday.

Copy `localDay`, `dayNumber`, `dayString` and `mondayOf` from `apps/worker/src/progress.ts`. It's fine to export them from `progress.ts` and import them instead; don't change their behaviour. Ordering inside a week: `sessionDays` go oldest first and `ascentIds` follow `at` order. `hardest` is the highest `grade` among the week's rows, ties going to the earliest, with `day` set to that ascent's gym-local day. Walk the weeks from the earliest of (first session week, first goal row) to this Monday.

- [ ] **Step 1: Write failing tests** with `NOW = Date.UTC(2026, 11, 3, 18)` (Thu 3 Dec, Chicago) and `tz 'America/Chicago'`:
  - `returns 12 weeks oldest first, last weekStart '2026-11-30'`
  - `two ascents same gym same day are one session; same day two gyms are two`
  - `goal 3 from 2026-11-02: weeks with 3+ sessions met, 2 not; streak counts back from last week while this week is short`
  - `this week met → streak includes it`
  - `no goal rows → met = sessions >= 1, and streak equals progressOf(sameRows).currentRun` (build `ProgressRow`s from the same data and import `progressOf`)
  - `a zero-session week mid-history breaks the run; bestStreak keeps the longer earlier run`
  - `a run starting 20 weeks ago still counts fully (streak 20 > 12 weeks returned)`
  - `goal row for next Monday: this week keeps the old goal, nextGoal = { sessions, from: '2026-12-07' }`
  - `sends/flashes/hardest per week: hardest { grade: 6, wall: 'Arch', day: '2026-12-02' }`
  - `goalRowWeek(false) = '2026-11-30'`, `goalRowWeek(true) = '2026-12-07'`
- [ ] **Step 2:** `npm test -w apps/worker -- weeks.test` → FAIL.
- [ ] **Step 3:** Implement `weeksOf` and `goalRowWeek`.
- [ ] **Step 4:** Run the same test, then `npm run typecheck -w apps/worker` → PASS.
- [ ] **Step 5:** Commit `feat(worker): weekly_goals table and weeksOf`.

### Task 3: Routes, export, purge

**Files:**
- Create: `apps/worker/src/routes/weeks.ts` (two Hono apps, or one app mounted twice; your call)
- Modify: `apps/worker/src/index.ts`. Mount `GET /api/me/weeks` and `PUT /api/me/goal` next to the `/api/me/progress` mount at line 96.
- Modify: `apps/worker/src/routes/export.ts`. Add `weeklyGoals: SELECT week_start AS weekStart, sessions, updated_at AS updatedAt FROM weekly_goals WHERE user_id = ? ORDER BY week_start`.
- Modify: `apps/worker/src/purge.ts:17-20`. Add `'weekly_goals'` to `OWN_TABLES`.
- Test: `apps/worker/test/weeks-route.test.ts`, plus updates to `apps/worker/test/export-route.test.ts` and `apps/worker/test/purge.test.ts`. Copy the preview-login `player()` helper from `progress-route.test.ts`.

**Interfaces:**
- Consumes: `weeksOf`, `goalRowWeek` (Task 2), `WeeksSchema` and `GoalBodySchema` (Task 1).
- Produces:
  - `GET /api/me/weeks` → `Weeks`, 401 when signed out, with `Cache-Control: private, no-store`. The ascents query is `routes/progress.ts`'s, plus `w.name AS wall` (join `walls w ON w.id = a.wall_id`), and it skips rows whose `slug` isn't a gym slug.
  - `PUT /api/me/goal` with body `GoalBody` → `Weeks` (the fresh state). It returns 400 `{ error: 'invalid', field: 'sessions' }` on a bad body. It upserts `(user_id, goalRowWeek(hasRow), sessions, now)` with `ON CONFLICT(user_id, week_start) DO UPDATE`.

- [ ] **Step 1: Write failing route tests:**
  - signed out → 401
  - new player → `{ goal: null, streak: 0, weeks.length 12 }`
  - first PUT 3 → `goal 3` this week and `nextGoal null`
  - a second PUT 2 → `goal 3`, `nextGoal { sessions: 2, from: next Monday }`
  - PUT null after that → `nextGoal { sessions: null, … }`
  - PUT 8 → 400
  - export includes `weeklyGoals`
  - purge removes `weekly_goals` rows
  - The output parses with `WeeksSchema`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -w apps/worker` (whole suite) and `npm run typecheck -w apps/worker` → PASS.
- [ ] **Step 5:** Commit `feat(worker): GET /api/me/weeks, PUT /api/me/goal, export and purge`.

### Task 4: Web data and the weekly module

**Files:**
- Create: `apps/web/src/sessions/useWeeks.ts`. Export `WEEKS_KEY = ['weeks']`, `useWeeks(enabled: boolean)` and `putGoal(sessions: number | null): Promise<Weeks>`. Model it on `useSessions.ts`.
- Create: `apps/web/src/sessions/weekCopy.ts`, `apps/web/src/sessions/weekCopy.test.ts`
- Create: `apps/web/src/sessions/WeekModule.tsx`
- Modify: `apps/web/src/screens/Profile.tsx:16,200`. Swap `WeekSummary` for `<WeekModule enabled />`.
- Modify: `apps/web/src/sessions/SessionsSection.tsx`. Remove `WeekSummary` and `WeeklyLine`, and their imports that become unused.
- Delete: `apps/web/src/sessions/thisWeek.ts`, `thisWeek.test.ts` (no other users).

**Interfaces (`weekCopy.ts`, all pure):**
- `rangeLabel(weekStart: string): string` → `'Mon 1 – Sun 7 Dec'`. Across months: `'Mon 27 Oct – Sun 2 Nov'`.
- `weekOfLabel(weekStart: string): string` → `'Week of 13 Oct'`
- `heroLine(w: Week, streak: number, picked: boolean): { title: string; sub: string }`. Examples:
  - goal: `{ '2 of 3 sessions', '6-week streak' }`
  - met: `{ '3 of 3 sessions', 'Goal met · 7-week streak' }`
  - no goal: `{ '2 sessions', 'Climbed 8 weeks in a row' }`
  - streak 0: the streak part is left out (`''` or just `'Goal met'`)
  - picked past week: no streak part.
- `delta(now: number, before: number, picked: boolean): string` → `'+3 vs last week'`, `'−2 vs last week'` (U+2212), `'same as last week'`, and `'… vs week before'` when picked.
- `sheetHint(weeks: Week[], n: number): string` → `'You climbed 3 or more times in 8 of the last 12 weeks.'` Use "1 time" when n is 1.
- `streakRun(weeks: Week[], streak: number): [from: number, to: number] | null`: the bar indexes to bracket. It ends at index 11 when this week is met, otherwise at 10.

**WeekModule layout** (the mockups are the reference):
- `<section data-week-module aria-label="This week">` with the band `border-t-8 border-tile px-4 pt-4 pb-4`.
- Header row: `h2` with the title, `rangeLabel` under it in 13 px muted, and a right-hand text link button (`data-goal-open`). In picked mode the title is `weekOfLabel`, the date range sits under it, and the link is "Back to this week" (`data-week-back`).
- Hero (`data-week-hero`):
  - SVG ring 64 px, stroke 7, track `var(--tile)`, arc `var(--bar)`, `n/g` text inside, `role="img"` and `aria-label="2 of 3 sessions"`. No ring when the shown week has no goal.
  - The title in 22 px semibold and the sub in 13 px muted.
- Day strip (`data-week-days`): 7 columns M T W T F S S.
  - Each dot is 30 px. A climbed day is `bg-indigo text-white` with a Remix `check` line icon from `design/icons` (add one if missing).
  - Today is a `ring-2 ring-fg`. A past day without a climb is `ring-1 ring-hair-strong`, a future day `ring-1 ring-hair`.
  - Each dot is labelled, for example `aria-label="Wednesday, climbed"`. Today comes from the last week plus the device date, clamped to that week.
- Stats `dl` (hairline top border): Sends, Flashes and Hardest (`V6`, or `–`). Under each sits a 12 px muted line: `delta(...)` for Sends and Flashes, and `"Arch, Wed"` for Hardest (weekday short of `hardest.day`). The comparison is against the previous week in `weeks`; for index 0 the line is left out. Attributes: `data-week-stat="sends|flashes|hardest"`.
- Chart (`data-week-chart`, hairline top border): the caption "Sessions, last 12 weeks". Then an SVG, `viewBox` width 358, that scales to the container width (`w-full h-auto`).
  - Gridlines at 0, 2 and 4 (and 6 when the max is over 5), with right-hand labels.
  - Bars are `<rect>`s inside a `<button>`-like `<g role="button" tabIndex=0 aria-label="Week of 13 Oct, 3 sessions, goal met">`, with Enter or Space to pick.
  - Fill: `var(--bar)` when met, `var(--hair-strong)` when not, and `color-mix(in srgb, var(--bar) 30%, var(--bg))` for the current unmet week.
  - The picked week gets a `var(--tile)` backdrop.
  - The dashed goal line is the current goal (`stroke var(--fg)`, `3 3`) with the label "Goal".
  - Under the bars: x labels every 4th week (`'15 Sep'`) and "This week".
  - The `streakRun` bracket and label ("7-week streak" / "8 weeks in a row") go above the bars.
- State: `picked: number` (default 11). The whole module renders `weeks[picked]`. "Back to this week" resets it.
- Loading shows nothing, like the old `WeekSummary`. An error shows a one-line "Couldn't load this week." with a Retry text button (`data-week-error`).

- [ ] **Step 1: Write failing tests** for each `weekCopy` function, with the exact strings above, in `weekCopy.test.ts`.
- [ ] **Step 2:** `npm test -w apps/web -- weekCopy` → FAIL.
- [ ] **Step 3:** Implement `weekCopy.ts`, `useWeeks.ts` and `WeekModule.tsx`, then wire it into Profile and delete the orphans.
- [ ] **Step 4:** `npm test -w apps/web` and `npm run typecheck -w apps/web` → PASS.
- [ ] **Step 5:** Commit `feat(you): weekly module with goal ring, day strip and 12-week chart`.

### Task 5: Goal sheet

**Files:**
- Create: `apps/web/src/sessions/GoalSheet.tsx`
- Modify: `apps/web/src/sessions/WeekModule.tsx` (open the sheet from `data-goal-open`)

**Interfaces:**
- Consumes: `putGoal` and `WEEKS_KEY` (Task 4), `Segmented` from `design/Segmented.tsx`, `sheetHint` (Task 4).
- Produces: `GoalSheet({ weeks, onClose }: { weeks: Weeks; onClose: () => void })`.

Follow the dialog pattern of `apps/web/src/push/PushAskSheet.tsx`: `role="dialog"`, `aria-modal`, a scrim that closes on tap, Esc to close, focus moving into the sheet and back to the opener. The sheet is bottom on a phone; at lg, use the same placement as PushAskSheet.

Contents:
- "Weekly goal" (17 px semibold) and the intro line.
- `Segmented` 1–7, labelled "Sessions per week", starting at `nextGoal?.sessions ?? goal ?? 3`.
- The `sheetHint` line (15 px), then the muted rule line, plus the "starts Monday" sentence when `weeks.goal !== null || weeks.nextGoal`. Its date is next Monday from `weeks.weeks.at(-1).weekStart + 7`.
- "Save goal" `vekt-cta w-full` (`data-goal-save`), and "Remove goal" as a text button (`data-goal-remove`) when a goal or next goal is set.
- On save: `putGoal`, then `setQueryData(WEEKS_KEY, result)`, then close. On failure: an inline `role="alert"` "Couldn't save. Try again." and the sheet stays open. Buttons are disabled while busy.

- [ ] **Step 1:** Add an e2e test now (it'll fail until the sheet exists). In the new `apps/web/e2e/goal-streak.spec.ts`, `test('set a goal from This week')`: mock `/api/me/weeks` (a no-goal fixture) and `PUT /api/me/goal` (respond with goal 3), open You, click `[data-goal-open]`, pick 3, click `[data-goal-save]`. Expect `[data-week-hero]` to contain "of 3 sessions" and the PUT body to equal `{ sessions: 3 }`.
- [ ] **Step 2:** `npx playwright test goal-streak` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same e2e → PASS, then run `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 5:** Commit `feat(you): weekly goal sheet`.

### Task 6: Tick moment row and cache refresh

**Files:**
- Modify: `apps/web/src/log/useLogQueue.tsx:149-155`. Add `qc.invalidateQueries({ queryKey: WEEKS_KEY })` with the comment `// the week's sessions and goal, for You and the tick row`.
- Modify: `apps/web/src/log/TickMoment.tsx`. Next to the `bests` lines (around line 145), add `const weeks = useWeeks(Boolean(accepted)).data;` and `const goalRow = weeks && accepted && goalMetBy(weeks, accepted.map((a) => a.ascentId)) ? weeks.weeks.at(-1)! : null;`. Render `<Row data-tick-goal="" label="Week goal" value={`${goalRow.sessions} of ${goalRow.goal} sessions`} aside={weeks.streak > 0 ? <span className={ASIDE}>{weeks.streak}-week streak</span> : undefined} />` after the division row and before the grade row.

The stale-data guard: the rows already wait for `accepted`. Since `useLogQueue` invalidates `WEEKS_KEY` on the flush, the data read is post-flush. `goalMetBy` is false on pre-log data anyway, because the new session's ascent ids aren't in it.

- [ ] **Step 1:** Add an e2e test in `goal-streak.spec.ts`: `test('a log that meets the goal shows one Week goal row')`. Copy the log flow from `apps/web/e2e/log.spec.ts`. Mock `/api/me/weeks` to return goal 3 with sessions 3, where the newest session's `ascentIds` equals the ascent id the mocked log response returns. Expect `[data-tick-goal]` to contain "3 of 3 sessions" and "-week streak". Add a variant where the ids don't match and expect the row count to be 0.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx playwright test goal-streak log`, then `npm test -w apps/web` → PASS. Restore the screenshots and the fixture.
- [ ] **Step 5:** Commit `feat(log): Week goal row when a log meets the weekly goal`.

### Task 7: E2E fixtures, existing specs, picked week, status

**Files:**
- Modify: `apps/web/e2e/profile.fixture.ts`. `mockProfile` also routes `**/api/me/weeks` to an exported `NO_WEEKS` fixture (12 empty weeks, `goal null`, `streak 0`). Export a `weeksFixture(...)` builder for specs.
- Modify: `apps/web/e2e/sessions.spec.ts:29`. Replace the `[data-weekly]` assertion: the sessions list doesn't own the week chart any more, so assert the cards only. The week chart is covered in `goal-streak.spec.ts`.
- Modify: `apps/web/e2e/goal-streak.spec.ts`. Add:
  - `test('picking a past week shows that week and Back returns')`: click the bar labelled "Week of …", expect `weekOfLabel` in the header and `[data-week-back]`, click back, expect "This week".
  - `test('goal module at 390 px light and dark has no console errors')`: set the viewport to 390×844, check both themes using the mechanism in `theme.spec.ts`, and assert the chart's bounding box width is ≤ 358 and > 300.
- Modify: `docs/STATUS.md`. Add an In progress row: "Weekly goal + streak on You (spec 2026-12-06-weekly-goal-streak-design.md) | `claude/goal-streak-5b8071` | PR open, not merged or deployed. Migration 0034 local only."

- [ ] **Step 1:** Write the e2e tests and fixture changes.
- [ ] **Step 2:** Run `npx playwright test goal-streak sessions profile dna division-ranks notifications identity-shots profile-shots` → all PASS (fix whatever the new `/api/me/weeks` call broke).
- [ ] **Step 3:** `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 4:** Run `npm run typecheck` and `npm test` at the root → PASS.
- [ ] **Step 5:** Commit `test(e2e): weekly module, goal sheet, picked week; STATUS`.

### After the tasks (controller, not a subagent)

Signed-in click-through against a local worker:
1. Copy `.dev.vars`, which holds `PREVIEW_LOGIN_KEY`, from the main checkout (gitignored, never printed).
2. Add launch.json entries `goal-worker` (`wrangler dev --local --persist-to <scratchpad>/d1 --port 8831`) and `goal-web` (`API_PROXY=http://localhost:8831`, port 5231).
3. Apply migrations with `--local` only, then sign in through `POST /api/auth/preview`.
4. Log climbs on several days (seed past ascents with SQL against the local D1 for history).
5. Set a goal, tap a week, and log the session that meets the goal.
6. Do all of that at 390 px and desktop, in light and dark, taking screenshots along the way.
