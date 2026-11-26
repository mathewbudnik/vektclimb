# Divisions Ladder and Zone Podiums Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nine league floors with Duolingo-style demotion, and weekly zone podiums that pay 30/20/10 XP into the closing week before promotion is decided.

**Architecture:**
- The ladder is config plus one demotion number in the engine.
- The engine gains a full ranking of sides per area (`ranked`), which the map payload carries, and `zonePodium` reads its top three.
- GymRoom, which already holds the scoring inputs, crews and previous holders, answers "who gets paid for week W", applying the guard and crews.
- The weekly close in `apps/worker/src/league.ts` calls GymRoom through an injected function, writes idempotent `podium` XP rows dated inside the closing week, and then ranks the groups as today.

**Tech Stack:** TypeScript, Vitest (engine; worker on the node:sqlite D1 shim), Hono, Zod, React 19, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-25-divisions-ladder-podiums-design.md` (amends `2026-11-25-divisions-league-design.md`)

## Global Constraints

- Floors, in order: `Bronze, Silver, Gold, Platinum, Diamond, Spectre, Jade, Sleepwalker, Alphane`.
- `upShare = [2/3, 1/2, 1/2, 1/3, 1/3, 1/4, 1/5, 1/6]`; `downShare = 1/6`, rounded down; no demotion from floor 0; groups of `smallGroup` (5) or fewer: top 1 up, nobody down.
- Podium XP per zone per tier per week: 1st **30**, 2nd **20**, 3rd **10**.
- A side places only if it holds at least one wall in the area. Places are not passed down when a side has nobody meeting the guard.
- Guard: paid only with a counted send (`counts_for_territory = 1`) in that area, at that tier (`tier_at_send`), with `weekStart <= effective_at < endsAt`.
- A crew's place pays the full amount to each member who meets the guard. Crew membership is read at close time.
- Standings are computed as at `endsAt`: only ascents with `effective_at < endsAt`, with fade at `endsAt`.
- Podium rows: `xp_ledger.kind = 'podium'`, `created_at = endsAt - 1`, `id = podium:{gymId}:{weekStart}:{regionId}:{tier}:{place}:{userId}`, `ref_id = podium:{gymId}:{weekStart}:{regionId}:{tier}:{place}`, written with `INSERT OR IGNORE`. No SQL migration.
- Order in a close: pay podiums, then rank and close groups.
- Copy:
  - week result: `2nd at Portside +20` (up to three lines, then `+N more`);
  - area view: `Pays Monday: 1st +30, 2nd +20, 3rd +10` and `Send here this week to collect`.
- Area names on screen go through `markerName` (as the area view's title does).
- No commits unless the owner asks (CLAUDE.md overrides the commit steps below). No deploy, push or remote D1.
- Badges stay placeholders. No badge art or per-league theme in this plan.

## Review Focus

1. **The close runs late** (cron missed, first read hours later): a send logged or backdated after `endsAt` must not change who placed. Test in Task 3.
2. **Two closes at once** (cron and a board read): each podium is paid exactly once, and ranks include it. Test in Task 4.
3. **A tie for 2nd or 3rd:** the sheet's order and the payout's order must be the same (earliest-held wall first, then id). Test in Task 2.
4. **Viewing last week's result after its podium rows exist**, for a player who placed in four zones: three lines, then `+1 more`, and veks equal to the sum including podiums. Test in Task 5.
5. **Nine floor names at 390 px:** "Sleepwalker" fits the slab label column, and the floor chips scroll rather than wrap or clip. Test in Task 7.

---

### Task 1: Nine floors and friendlier demotion

**Files:**
- Modify: `packages/engine/src/config.ts` (`DEFAULT_LEAGUE`)
- Test: `packages/engine/test/league.test.ts`
- Update fixtures and tests that name Sapphire or Ruby or assume a quarter drop:
  - `packages/shared/src/api.test.ts`
  - `apps/worker/test/league-route.test.ts`
  - `apps/worker/test/league.test.ts`
  - `apps/web/e2e/fixtures/league.ts`
  - `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Produces: `DEFAULT_LEAGUE.floors` (9 names), `moves(n, floor, L)` unchanged in signature.

- [ ] **Step 1: Write the failing tests** in `packages/engine/test/league.test.ts`

```ts
it('nine floors, Bronze to Alphane', () =>
  expect(DEFAULT_LEAGUE.floors).toEqual(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Sleepwalker', 'Alphane']));
it('a full group of 30 drops 5', () => expect(moves(30, 3, DEFAULT_LEAGUE).down).toBe(5));
it('a group of 12 drops 2', () => expect(moves(12, 3, DEFAULT_LEAGUE).down).toBe(2));
it('a group of 5 drops nobody', () => expect(moves(5, 3, DEFAULT_LEAGUE).down).toBe(0));
it('nobody drops out of Bronze', () => expect(moves(30, 0, DEFAULT_LEAGUE).down).toBe(0));
it('promotion counts in a group of 30', () =>
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => moves(30, f, DEFAULT_LEAGUE).up)).toEqual([20, 15, 15, 10, 10, 7, 6, 5, 0]));
```

- [ ] **Step 2:** `npx vitest run --root packages/engine test/league.test.ts` → FAIL (floors and down counts).
- [ ] **Step 3:** Set `DEFAULT_LEAGUE` to the Global Constraints values. Update the comment that sized `colW` only in Task 7, not here.
- [ ] **Step 4:** Same command → PASS. Then run the full suites:
  - engine: `npx vitest run --root packages/engine`
  - worker: `cd apps/worker && npx vitest run`
  - shared: `npx vitest run --root packages/shared`

  Update each test that fails because it named Sapphire or Ruby or expected a quarter drop, so it uses the new names and counts. Change expectations only, never the behaviour under test. List each changed test in the ledger.
- [ ] **Step 5:** All green. Commit only if the owner asked.

### Task 2: A full side ranking per area, and `zonePodium`

**Files:**
- Modify: `packages/engine/src/territory.ts`, `packages/engine/src/index.ts` (export), `packages/shared/src/api.ts` (`TerritorySchema` area gains `ranked`)
- Test: `packages/engine/test/territory.test.ts`

**Interfaces:**
- Produces:
  - `Territory['areas'][number].ranked: string[]`: every side with at least one wall held, best first, by:
    1. walls held, descending;
    2. on a tie at the top only, the previous holder first (the existing `winner` rule);
    3. earliest-held wall `reachedAt`, ascending;
    4. side id, ascending.

    `holder` must equal `ranked[0] ?? null`.
  - `zonePodium(area: { ranked: string[] }): Array<{ side: string; place: 1 | 2 | 3; xp: 30 | 20 | 10 }>`: the first three of `ranked`.
  - Shared: `ranked: z.array(z.string()).optional()`. It's optional so older cached payloads parse.

- [ ] **Step 1: Write the failing tests** (use the file's existing layer and wall helpers)

```ts
it('ranked lists every side holding a wall, most walls first; holder is ranked[0]', ...);
// three sides holding 3, 2 and 1 walls → ranked [a, b, c]; holder 'a'
it('a tie for 2nd goes to the side whose earliest wall was reached first, then by id', ...);
it('a side holding no walls is not ranked', ...);
it('the previous holder keeps 1st on a tie, and the rest follow by reachedAt', ...);
it('zonePodium pays 30, 20, 10 to the first three', () =>
  expect(zonePodium({ ranked: ['a', 'b', 'c', 'd'] })).toEqual([
    { side: 'a', place: 1, xp: 30 }, { side: 'b', place: 2, xp: 20 }, { side: 'c', place: 3, xp: 10 }]));
it('zonePodium with one side pays only 1st', () => expect(zonePodium({ ranked: ['a'] })).toHaveLength(1));
```

- [ ] **Step 2:** `npx vitest run --root packages/engine test/territory.test.ts` → FAIL.
- [ ] **Step 3:** Replace `winner` with a ranking function that sorts by the rule above. `holder = ranked[0] ?? null`. Every existing territory test must still pass unchanged. The podium amounts live in `zonePodium` as constants `[30, 20, 10]`. Add `ranked` to `TerritorySchema`.
- [ ] **Step 4:** Engine and shared suites green.

### Task 3: GymRoom answers "who is paid for this week"

**Files:**
- Modify: `apps/worker/src/gym-room.ts`
- Test: `apps/worker/test/gym-room.test.ts`

**Interfaces:**
- Consumes: Task 2's `territorySummary(...).areas[].ranked`, `zonePodium`.
- Produces: an RPC method on `GymRoom`:

```ts
type PodiumPayout = { userId: string; regionId: string; tier: Tier; place: 1 | 2 | 3; xp: number };
podiumAt(weekStart: number, endsAt: number, slug?: string): Promise<PodiumPayout[]>;
```

  Export `PodiumPayout` from `gym-room.ts`.

- [ ] **Step 1: Write the failing tests** (the file's FakeStorage and `migratedDb` setup):
  - `pays 30/20/10 to the three sides holding walls in an area at the week's end`
  - `a send with effective_at at or after endsAt changes nothing` (Review Focus 1)
  - `a side that placed but whose player sent there only last week is not paid, and 3rd is not passed down`
  - `a crew placing 1st pays each member who sent there that week, and not a member who didn't`
  - `standings use fade at endsAt, not at call time` (call `podiumAt` with a clock a day later; the result is the same as at endsAt)
- [ ] **Step 2:** `cd apps/worker && npx vitest run test/gym-room.test.ts` → FAIL (`podiumAt` is not a function).
- [ ] **Step 3: Implement `podiumAt`** inside `serial`. It must not write storage or broadcast.
  1. `bind`, `load`, then reload the context (`loadContext()`).
  2. Keep ascents with `effectiveAt < endsAt`.
  3. Call `scoreLayers({..., now: endsAt})`.
  4. Call `territorySummary` per tier with the current `prevHolders` and the crew map (reuse the crew read in `computeTerritory` by pulling it into a small helper).
  5. For each area and tier, run `zonePodium(area)`.
  6. Expand each placing side to its members (a crewless side is its own user).
  7. Keep the members who meet the guard: an ascent in the filtered context with `tierAtSend === tier`, `weekStart <= effectiveAt < endsAt`, on a wall whose region is this area.
- [ ] **Step 4:** Same command → PASS; full worker suite green.

### Task 4: The weekly close pays podiums first

**Files:**
- Modify:
  - `apps/worker/src/league.ts` (`closeWeek`, `ensureWeek`)
  - `apps/worker/src/db/schema.ts` (`xp_ledger.kind` enum adds `'podium'`)
  - `apps/worker/src/index.ts` (cron caller)
  - `apps/worker/src/routes/league.ts` (route caller)
- Test: `apps/worker/test/league.test.ts`

**Interfaces:**
- Consumes: Task 3's `PodiumPayout`, `GymRoom.podiumAt`.
- Produces:
  - `ensureWeek(db, gymId, now, podiums?: (weekStart: number, endsAt: number) => Promise<PodiumPayout[]>)`. When it's omitted, no podiums are paid (keeps existing tests and callers valid).
  - Both real callers pass `(w, e) => env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug)).podiumAt(w, e, slug)`. The cron loop selects `slug` alongside `id`.

- [ ] **Step 1: Write the failing tests** (the file's `setup`, with a stub `podiums`):
  - `a closing week pays podium XP before ranking, and it changes who goes up`: u1 has 40 send veks, u2 30 + a 20 podium. u2 ranks first, and `final_veks` is 50.
  - `podium rows are dated endsAt - 1 with the deterministic id and ref_id`
  - `ensureWeek run twice, or two in parallel, pays each podium once` (Review Focus 2: `Promise.all` of two calls)
  - `with no podiums function, the close behaves as before`
- [ ] **Step 2:** `cd apps/worker && npx vitest run test/league.test.ts` → FAIL.
- [ ] **Step 3: Write the payout step.** In `closeWeek`, before ranking, call `podiums(weekStart, endsAt)` and batch `INSERT OR IGNORE INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)` with the Global Constraints values.
  - A podiums call that throws must not close the week. Let it throw, so the next cron tick retries with the week still open (it's idempotent).
  - Wire both callers.
- [ ] **Step 4:** Same command → PASS; full worker suite green.

### Task 5: The week result lists your podiums

**Files:**
- Modify: `packages/shared/src/api.ts` (`lastResult` gains `podiums`), `apps/worker/src/routes/league.ts`, `apps/web/src/stack/WeekResult.tsx`
- Test: `apps/worker/test/league-route.test.ts`, `apps/web/src/stack/model.test.ts` (or a new `WeekResult.test.ts` for the pure line builder), `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Produces:
  - `lastResult.podiums: Array<{ place: 1 | 2 | 3; area: string; xp: number }>`. It's read from the viewer's `kind = 'podium'` rows in the last week's window, with `regionId` parsed from `ref_id` and the area named via a `regions` lookup. Order: best place first, then area name.
  - Web: `podiumLines(podiums): string[]`, a pure function giving at most three lines (`2nd at Portside +20`, using `markerName`) plus `+N more` when there are more.

- [ ] **Step 1: Write the failing tests.**
  - Route: a viewer with two podium rows last week gets both, best place first.
  - Unit: four podiums give three lines and `+1 more`; ordinals are `1st`, `2nd`, `3rd`.
  - E2E (mocked board): the result screen shows the lines under rank and veks (Review Focus 4).
- [ ] **Step 2:** Run the tests:
  - `cd apps/worker && npx vitest run test/league-route.test.ts`
  - `cd apps/web && npx vitest run`

  → FAIL.
- [ ] **Step 3:** Implement. Lines go under the existing rank and veks, in the muted text style already used there.
- [ ] **Step 4:** All three suites PASS.

### Task 6: The area view shows this week's podium

**Files:**
- Modify: `apps/web/src/map/GymSheet.tsx` (`AreaView`), `apps/web/src/map/territoryCopy.ts`
- Test: `apps/web/src/map/territoryCopy.test.ts`, `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Consumes: Task 2's `area.ranked` (absent on old payloads, which means show nothing new).
- Produces: `podiumRows(area, who): Array<{ place: string; name: string; xp: number; mine: boolean }>`, the first three of `ranked` named from `sides`.

- [ ] **Step 1: Write the failing tests.**
  - Unit: `podiumRows` names three sides with `1st +30 / 2nd +20 / 3rd +10`, and marks the viewer's own side.
  - E2E: open an area with two holders. The view shows two rows, `Pays Monday: 1st +30, 2nd +20, 3rd +10` and `Send here this week to collect`. The viewer's row uses your ink (indigo) and a rival uses rival red, per DESIGN.md.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement under the area line (`data-area-line`), above the wall list, as `<ol data-area-podium>`. No rows when `ranked` is empty or missing.
- [ ] **Step 4:** PASS.

### Task 7: Nine slabs and chips on Divisions

**Files:**
- Modify:
  - `apps/web/src/stack/Planes.tsx` (`colW` and the comment naming the longest floor);
  - `FloorPicker` in `apps/web/src/screens/Stack.tsx` (and its header comment, "five league floors");
  - `usePrefetchFloors` in `apps/web/src/stack/useLeague.ts`. It now prefetches only the viewer's floor and the floors either side of it, rather than all nine boards on open.
- Test: `apps/web/e2e/stack.spec.ts`, `apps/web/e2e/stack-shots.spec.ts`

- [ ] **Step 1: Write the failing e2e tests** at 390 px and 1920 px (mocked board with nine floors, viewer on Spectre):
  - nine slabs render;
  - the "Sleepwalker" label's bounding box sits inside the label column, not over a slab;
  - the chip row scrolls horizontally (its `scrollWidth > clientWidth`), and no chip wraps;
  - the stack and the board header both sit in the first viewport;
  - opening Divisions requests at most 3 floor boards (viewer on Spectre: floors 4, 5 and 6).
- [ ] **Step 2:** `npx playwright test apps/web/e2e/stack.spec.ts` → FAIL.
- [ ] **Step 3:** Size `colW` from the longest floor name. Measuring the label text is the implementer's choice over a fixed number. If the stack no longer fits, reduce the slab gap `g` before shrinking the plates. Chips get `overflow-x-auto` with no wrap, and the focused chip scrolls into view.
- [ ] **Step 4:** PASS; shots refreshed.

### Task 8: Check it like a climber

- [ ] **Step 1:** Run every suite:
  - engine and worker: `npx vitest run` in each;
  - web unit: `cd apps/web && npx vitest run`;
  - all e2e: `npx playwright test`.

  Every suite must be green.
- [ ] **Step 2:** Local data:
  - Reseed the demo league: `npm run demo:league` (local only).
  - Clear the local GymRoom cache so territory rebuilds with `ranked`: move `apps/worker/.wrangler/state/v3/do` to the scratchpad.
  - Restart the worker.
- [ ] **Step 3:** In the browser pane at 390 px and desktop:
  - open Divisions: nine slabs, chips scroll;
  - on the map, open an area: podium rows and the pay line;
  - force a week close locally (the demo tool's last week), open Divisions, and read the result screen's podium lines.

  Check the console is clean, and screenshot each end state to `docs/screenshots/divisions-podiums/`.
- [ ] **Step 4:** Send the screenshots. Commit only when the owner asks.
