# Auto pool: plan a reset from the gym's curve, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping a zone in Plan a day fills its climbs from the gym's grade curve automatically. Setters then claim a whole stretch from the pool in one tap.

**Architecture:**
- A pure `autoPlan()` in the web app turns a `SetterDay`, the zones being reset and their sizes into the existing `Counts`, so Save, pending sets, the board and its warnings are unchanged.
- The Plan a day card shows the pool instead of the grid, which becomes the exception.
- The Targets screen gains a standing-vs-target "Gym curve".
- The board gains "Take my stretch".
- The live Plastic sync fills VEKT's gym targets once, when VEKT has none.

**Tech Stack:** React 19, TanStack Query, Tailwind, Hono + D1, zod, vitest (no DOM).

**Spec:** `docs/superpowers/specs/2026-12-09-setter-auto-pool-design.md`

## Global Constraints

- **Owner's answers (2026-12-09):**
  - Each zone keeps a low-to-high grade spread, and any shortfall waits for the next reset.
  - Only a setter's regrade (the climb's VEKT grade) moves the curve. Climber consensus never does.
- **Counts:** never hard-code climb counts or stretch size. Use the wall's live count, its `stretchSize` and the stepper.
- **Rope walls:** keep today's grid and prefill (`prefillOf`), unchanged.
- **No targets:** a gym with no gym targets keeps today's behaviour (`prefillOf`) and shows "No gym curve yet. Set one in Targets." with a link.
- **Scope:** only touch `apps/web/src/setter/`, `apps/worker/src/setter/`, `apps/worker/src/sync/` and `apps/worker/src/plastic/` (Task 5 only), `packages/shared/src/setter*.ts`, `docs/STATUS.md` and the design doc. No climber screens and no migrations.
- **Plastic is read-only:** only GraphQL queries through the existing client. Never refresh the token by hand.
- **Copy:** plain and specific. No "due" or "overdue". Use the curly apostrophe ’.
- **Tests:** run `npm run typecheck`, `npx vitest run --root apps/web --maxWorkers=2` and `npx vitest run --root apps/worker --maxWorkers=2`. Restore `docs/screenshots` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --` after test runs.
- **Process:** never start dev servers, and never dispatch subagents.
- **Commits:** add the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- **A zone whose need sits in one grade** (the gym is 4 short at V4, zone of 6): the zone still gets at most `cap` of any grade, and V4 gets as many as the cap allows. (Task 1)
- **Ungraded climbs (V?) standing:** they count toward neither a grade nor the curve total, as `expectedOf` treats "none". Planned climbs are always graded. (Task 1)
- **A colour whose grade range doesn't cover a needed grade:** it is never chosen for that grade. If no colour covers the grade, the climb takes the least-used colour overall. It is never dropped, because the count must still add up to the zone's size. (Task 1)
- **A hand-edited card:** it is never overwritten when another zone is added or removed. Its climbs count as standing for the auto cards. (Task 2)
- **Take my stretch on a pool with fewer climbs than the stretch:** it takes what there is, and says "Took 3. The pool is empty." (Task 4)

---

### Task 1: `autoPlan`, the pool from the curve (pure)

**Files:** Create `apps/web/src/setter/autoPlan.ts` and `apps/web/src/setter/autoPlan.test.ts`.

**Interfaces:**
- Consumes:
  - `SetterDay` (`packages/shared/src/setter.ts`): its `walls[].live`, `walls[].targets`, `walls[].wallOrder`, `targets`, `colors` (`gradeStart`/`gradeEnd`/`family`/`sort`)
  - `expected()` from `@vekt/shared`
  - `Counts` and `countsOf` from `./plan`
- Produces:
  - `sizeOf(w: DayWall): number`: `w.live.length`, else the non-stripped climbs of `w.otherPending`, else `w.stretchSize`
  - `capOf(size: number): number`, which is `Math.ceil(size / 8)` (6 climbs → 1 of each grade, 12 → 2)
  - `autoPlan(day: SetterDay, auto: string[], sizes: Record<string, number>, fixed: Record<string, Counts>): { counts: Record<string, Counts>; need: Record<string, number>; after: Record<string, number> }`
    - `auto`: boulder wall ids to fill
    - `fixed`: the other planned walls (hand-edited or pending), which count at their planned grades
    - `need`: the want − standing per grade, before this fill. Keys are "0".."17"; only positive entries are kept.
    - `after`: climbs per grade across the gym once the day is set, for `gaps()`

**Algorithm (the part the signature doesn't fix):**
1. **Standing** per grade: the `live` climbs of every wall that is neither in `auto` nor in `fixed`, plus the `fixed` counts. Grades come from `c.grade`, and null is skipped.
2. **Walls with their own targets.** An `auto` wall whose `targets` have any weight fills its grades with `expected(w.targets, size)`, using the same colour rule as step 5. Its counts then join standing, and it leaves the gym fill.
3. Work out the gym's curve:
   - N = the sum of the remaining auto sizes
   - want = `expected(day.targets, gradedStanding + N)`
   - deficit[g] = want[g] − standing[g], which can go negative
   - A grade with no target weight has a deficit of −∞ (never picked) unless every grade is capped.
4. **Deal.** Walk the auto walls round-robin in `wallOrder`, one climb per turn, until each has its size.
   - On a wall's turn, pick the grade with the largest deficit among those the wall holds fewer than `capOf(size)` of.
   - Ties go to the larger target weight, then the lower grade.
   - Then subtract 1 from that grade's deficit.
   - If every targeted grade is at the cap, raise that wall's cap by 1 and pick again.
5. **Colours, per wall.** Go through the wall's grades low to high. Each climb's colour is the first in this order:
   - (a) the colour's range covers the grade (a null start or end is open);
   - (b) it isn't used on this wall yet;
   - (c) its count at that grade gym-wide is smallest, counting standing and what this day has given so far;
   - (d) its family differs from the previous climb's on this wall (neutral matches anything);
   - (e) `sort`, then id.

   If no colour passes (a), drop (a). If none passes (b), drop (b).

**Tests (`autoPlan.test.ts`):** build a small `SetterDay` with 4 colours (a red warm V0–V12, a blue cool, a purple cool with no range, and a black neutral) and targets `{0:2,1:3,2:4,3:6,4:7,5:6,6:4,7:3,8:2}`.
- **`sizeOf`:** a wall with 6 live climbs gives 6. An empty wall with a 4-climb pending set elsewhere gives 4. An empty wall with neither gives `stretchSize`.
- **One zone with a V4 need:** standing is short four V4s, and the 6-climb zone gets exactly 1 V4 and 6 different grades. This is "keeps the spread".
- **A 12-climb zone:** it gets at most 2 of any grade.
- **Two zones:** both are dealt in, and each zone's grades span low to high (each holds one of V0–V2 and one of V6–V8 when the curve has room).
- **Own targets:** a wall with own targets `{0:1,1:1}` and size 2 gets V0 and V1, whatever the gym needs.
- **Colours:** with red only covering V0–V2, no V5 is red. Each zone's colours are all different when it has 4 or fewer climbs. Two neighbouring climbs in grade order are not both warm when a cool colour is free.
- **Fixed counts:** a hand-edited wall's V3s are subtracted from the need (fewer V3s are dealt).
- **Ungraded climbs:** standing "none" climbs don't change `want`.
- **Totals:** `need` is positive-only. The `counts` totals equal the sizes.

- [ ] Write the tests. Run them: they fail (no module).
- [ ] Implement. Run the web suite: pass. Commit `feat(setter): autoPlan fills a reset from the gym's grade curve`.

### Task 2: Plan a day fills the card from the curve

**Files:** Modify `apps/web/src/setter/PlanScreen.tsx`. Create `apps/web/src/setter/plan/AutoCard.tsx`. Test in `apps/web/src/setter/plan/autoCard.test.tsx`.

**Interfaces:**
- Consumes: `autoPlan` and `sizeOf` (Task 1), `gaps` from `@vekt/shared`, `GradeDot`, `CountGrid`.
- `AutoCard` props: `{ wall: DayWall; size: number; onSize(n): void; counts: Counts; colors: SetterColor[]; need: Record<string, number>; after: Record<string, number>; targets: GradeTargets | null; edited: boolean; onEdit(): void; onRefill(): void; children: ReactNode }`. `children` is the grid, shown only after "Change counts".

**Behaviour:**
- **State in PlanScreen:**
  - `auto: Set<string>`: walls filled from the curve and untouched
  - `sizes: Record<string, number>`
- **Adding and removing walls:**
  - Adding a boulder wall (`toggle`) on a gym with targets puts it in `auto` with `sizes[id] = sizeOf(w)`.
  - Whenever `auto`, `sizes` or the other walls' counts change, recompute every auto wall's counts in one `autoPlan(day, [...auto], sizes, fixedOfTheRest)` call.
  - Rope walls and gyms with no targets keep `prefillOf`.
- **Hand edits:** a grid edit on an auto wall removes it from `auto` (`edited` is true). "Refill from curve" puts it back.
- **Already-planned walls:** walls with a pending set already on this date start as not auto, so their saved counts stand.
- **Card header:**
  - "{wall name} · {n} climbs", with − and + buttons (aria-labels "Fewer climbs" and "More climbs", min 1, max 40)
  - then the pool chips: one `GradeDot` per climb, sorted by grade, then colour sort
- **Reason line:** "Refills V4 (3 short), V5 and V7." It lists the grades this wall got that had need > 0, in grade order. A grade gets "(n short)" when n ≥ 2, and the list is joined with commas and "and". When no grade had need: "The gym is on its curve. These follow its shape."
- **After line:** "Gym after this day: on target." or the joined `gaps(targets, after)` texts ("2 short at V9").
- **Buttons:**
  - "Change counts" shows the grid.
  - On an edited card, an "Edited" mark and "Refill from curve".
- **No targets:** the card shows "No gym curve yet. Set one in Targets." (linked to `/setter/$gym/targets`) and the grid as today.

**Tests (`autoCard.test.tsx`, `renderToStaticMarkup`):**
- The header reads "Zone 6 · 6 climbs".
- 6 chips render.
- The reason line for need `{4:3,5:1,7:1}` with grades V4, V5, V7 present reads "Refills V4 (3 short), V5 and V7."
- An edited card shows "Refill from curve" and no auto reason.
- The grid is hidden until `showGrid`. Render it with a `showGrid` prop for the test.

- [ ] Write the tests and see them fail. Implement. Run the suites. Commit.

### Task 3: The Gym curve on Targets

**Files:** Modify `apps/web/src/setter/TargetsScreen.tsx`. Test in the existing `apps/web/src/setter/targets.test.ts` or a new `targetsCurve.test.tsx`.

**Behaviour:**
- **The data:** today's live boulder climbs per grade. Read them from the existing day read (`useSetterDay(slug, today)`, summing `walls[].live` on boulder walls). Do not add a worker route.
- **The heading:** change the gym chart's heading to "Gym curve".
- **The chart:** draw standing bars per grade with each target's tick, scaled by `expected(targets, gradedStanding)`, reusing the chart parts the screen already has. Under it, show `gaps()`'s lines, or "On target."
- **"Use today’s spread":** a button for admins when the gym has no target weight. It fills the form's weights from the standing counts, capped at 99, and the admin still presses Save.

**Tests:**
- A pure helper `standingOf(day, kindOf): Record<string, number>`: it counts only boulder walls' live climbs and skips null grades.
- "Use today’s spread" weights equal the standing counts, capped at 99.

- [ ] Write the tests and see them fail. Implement. Run the suites. Commit.

### Task 4: Take my stretch

**Files:** Modify `apps/web/src/setter/board/board.ts` (pure `pickStretch`), the board's stretch UI in `BoardScreen.tsx` / `WallBoard.tsx`, and `board.test.ts`.

**Interfaces:**
- `pickStretch(day: SetterDay, wall: DayWall, stretch: number): string[]` returns up to `wall.stretchSize` pool climb ids, in position order. The pool comes from `poolOf`. The choice:
  1. Take climbs with all different grades, spread by taking alternately from the low and high ends of the sorted pool.
  2. Keep their colours all different.
  3. Order them so no warm pair sits next to another warm, using the colours' `family`; neutral fits anywhere.
  4. Use `wouldWarn` to prefer choices that add no warning.

  Fewer than `stretchSize` in the pool → return them all.
- UI: on an open stretch, or one the caller holds with no climbs yet, a "Take my stretch" button.
  - It claims the stretch if it isn't held: `POST /sets/:id/stretches/:n/claim`.
  - It then takes each picked climb with `POST /climbs/:id/take { stretch, pos }`, pos 1..k, one after another.
  - It reports "Took 4." or "Took 3. The pool is empty."
  - On an error it stops and shows the existing failure line.

**Tests:**
- A pool of 8 (grades V1–V8, 4 warm and 4 cool) with stretchSize 4 gives 4 ids, 4 different grades, 4 different colours and no adjacent warm pair.
- A pool of 3 gives 3.
- A pool where two climbs share a grade never takes both while another grade is left.

- [ ] Write the tests and see them fail. Implement. Run the suites. Commit.

### Task 5: Fill VEKT's gym targets from Plastic once

**Files:**
- `apps/worker/src/plastic/client.ts`: add a `gradeTargets` query constant and a fetch function, read-only, built like `fetchGymMap`.
- `apps/worker/src/sync/scheduled.ts`, or the sync step that already holds a query for the gym.
- Tests in the existing sync test file's setup.

**Behaviour:**
- On a sync turn, if the gym's `setter_gyms.grade_targets_json` is null (or has no weight above 0), read Plastic's `gradeTargets` for that gym.
- Map Plastic's `grade_id` to VEKT's 0..17 the way the sync already maps climb grades. Find that mapping in `plastic/` or `sync/`, and don't invent one.
- Store the counts (capped at 99) as the gym targets.
- Never overwrite targets VEKT already has.
- A failure is logged and skipped, and the rest of the sync goes on.

**Tests:**
- With null targets, a fake query returning `[{grade_id: <V4's id>, target: 38}]` stores `{ "4": 38 }`.
- With targets already set, nothing is written.
- A failed query leaves the sync result unchanged.

- [ ] Write the tests and see them fail. Implement. Run the suites. Commit. Update STATUS (one in-progress row for `claude/setter-auto-pool`) and mark the design doc "built".
