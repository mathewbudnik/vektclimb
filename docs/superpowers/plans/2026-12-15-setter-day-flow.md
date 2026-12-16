# Setter day flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the setting day's map board into the flow the owner approved in the round 4 mock. Any setter picks
today's walls and starts the day. Setters take sections on a wall and give each boulder a grade (buttons) and a colour
(taps). Anyone marks boulders finished and swaps two by hold and drag. Each wall is published on its own, in its wall
colour, with no messages on screen.

**Architecture:** Three small worker changes open grade, colour, swap and finished to any setter of the gym and add a
one-write swap of everything. Pure web modules hold the day's numbers: the whiteboard counts, today's suggested walls
and when a wall is ready. `MapBoard.tsx` is reworked around them, with a new `StartDay` view for a day with nothing
planned. No migration.

**Tech Stack:** Cloudflare Worker + D1 (Hono routes, vitest), React 19 + TanStack Query, Tailwind, Playwright
click-through against the stateful mock.

**Spec:** `docs/superpowers/specs/2026-12-15-setter-day-flow-design.md`. The look and every interaction are in the
mock: `docs/prototypes/setter-day-flow-2026-12-15/r4/index.html#a` (`day.js` holds the gestures and cues). Open it next
to the work.

## Global Constraints

- Plastic and Kaya must not break. Nothing here writes to Plastic. Every route touched stays behind `requireStaff` and
  works only on pending sets of a VEKT-run gym.
- No deploy, push, merge or remote migration without the owner's yes. Commit on `claude/setter-map-board-068119` only.
- Unit tests: `npx vitest run --maxWorkers=2` (worker: `apps/worker`; web: `apps/web`). Stop dev servers after each
  check. Restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --` after test runs.
- Dark only. Remix icons. Button words at weight 500. No dropdowns, no pill walls, no indigo on the setter day.
- No toasts, captions, hint lines or help bubbles on the board. State shows on the thing itself.
- A wall action is a filled tile in `fillFor(slug, wallName)` (`apps/web/src/climbsheet/zoneTint.ts`) with text
  `ON_ACCENT`, 52 px tall, 16 px corners. Start the day uses the same tile in `#F2F2F3` with text `#121214`.
- Grades as separate buttons, never a stepper: V0 to V8 in one row of nine (54 px tall, 14 px corners, 19 px numerals,
  5 px gaps, the glass of `r6#c`), V9 to V13 as a small row of 30 px text buttons under it, right-aligned. Mock: `r6/index.html#a`.
- Hold to lift: 320 ms. Movement slop before the hold fires: 8 px (more than that is a pan).
- Phone first at 390 px; desktop must work.

## Review Focus

1. **A finger that drifts during the hold.** The map should pan and nothing should lift. Pinned in Task 7 (quick drag
   pans, no swap).
2. **Two setters change the same boulder at once.** The second write gets `stale`. The board re-reads and the boulder
   shows the winner's grade and colour, with no message. Pinned in Task 5 (stale write puts the chip back).
3. **Publishing a wall while another setter un-finishes a boulder on it.** `/sets/:id/publish` refuses `not_ready`; the
   tile goes away on re-read. Pinned in Task 8.
4. **A gym with no grade curve, or ropes not yet read.** `planFill` returns null. Start the day must not strip
   anything; it falls back to the existing "Plan this day" link. Pinned in Task 4.
5. **Strip fails after the plan saved.** The day exists and the board opens. The walls' old climbs are still up in
   VEKT, and a second Start isn't offered. Pinned in Task 4: a test asserts that the plan saves before the strip and
   that a failed strip leaves the plan in place.

---

### Task 1: Any setter edits and swaps a pending boulder; swap can trade everything

**Files:**
- Modify: `apps/worker/src/setter/swaps.ts` (holder checks in `POST /climbs/swap` and `PUT /climbs/:id/pair`; new `what: 'all'`)
- Modify: `packages/shared/src/setterSwaps.ts` (`SwapBodySchema.what`)
- Test: `apps/worker/test/setter-swaps.test.ts`

**Interfaces:**
- Produces: `SwapBodySchema.what: 'grade' | 'colour' | 'all'`. `'all'` trades `grade`, `color_id` and `status` in one
  batch (both rows, version guarded), with one `edited` notice per other holder. The wording follows the existing
  grade notice: `${who} swapped your ${colour} ${grade} on ${wall} with a ${colour2} ${grade2}`.
- Produces: `/climbs/swap` and `/climbs/:id/pair` accept any active staff of the gym on a pending set. The holder of a
  changed boulder who isn't the actor still gets the existing `edited` notice.

- [ ] **Step 1: Write the failing tests** in `setter-swaps.test.ts`:
  - Rewrite `gives 403 not_yours to a setter who holds neither` as `lets a setter who holds neither swap two climbs, and tells both holders`: expect 200, the grades traded, and one `edited` notice each for the two holders.
  - `swaps grade, colour and finished together with what: all`: climb A is (red, V3, status 5), B is (blue, V6, status 1); after the swap A is (blue, V6, 1) and B is (red, V3, 5), and both versions go up by 1.
  - `what: all refuses a stale version and changes neither`: expect 409 `stale`, both rows unchanged.
  - `lets any setter change a pair on someone else's pending climb` (pair route): expect 200, and an `edited` notice to the holder.
  - `still refuses someone who isn't staff of the gym`: expect 403 from `requireStaff`.
- [ ] **Step 2: Run** `cd apps/worker && npx vitest run --maxWorkers=2 test/setter-swaps.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Drop the `claimed_by` / admin checks in both routes; keep `requireStaff`, `not_pending`,
  `stale` and the rope-kind check. For `'all'`, write both rows' three columns in one `db.batch` with version guards,
  and check that both updates landed (`meta.changes === 1` each) before answering. Otherwise answer 409 `stale`. Then
  add `'all'` to the schema.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then run the full worker suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(worker): any setter edits and swaps a pending boulder; swap 'all' trades grade, colour and finished`.

### Task 2: Mark a boulder finished, alone

**Files:**
- Modify: `apps/worker/src/setter/swaps.ts` (new route `PUT /climbs/:id/finished`)
- Modify: `packages/shared/src/setterSwaps.ts` (`FinishedSchema`)
- Modify: `apps/web/src/setter/apiSwaps.ts` (`markFinished`)
- Test: `apps/worker/test/setter-finished.test.ts` (new; reuse `setter-fixture.ts`)

**Interfaces:**
- Produces: `FinishedSchema = z.object({ version: z.number(), finished: z.boolean() })`.
- Produces: `PUT /climbs/:id/finished` sets `status` to `SETTER_STATUS.COMPLETE` (5) when `finished`, else
  `SETTER_STATUS.NOT_SET` (1). It answers `SetterClimb`. Any staff may call it, on a pending set only.
- Produces (web): `markFinished(id: string, b: { version: number; finished: boolean }): Promise<SetterClimb>`.

- [ ] **Step 1: Write the failing tests:**
  - `marks a placed, graded, coloured climb finished, for any setter`: expect status 5 and version + 1.
  - `clears finished`: expect status 1.
  - `refuses finishing a climb with no colour, no grade or no place`: expect 409 `not_ready`, unchanged.
  - `refuses a current set`: expect 409 `not_pending`.
  - `refuses a stale version`: expect 409 `stale`.
  - `tells the holder when someone else finishes their climb`: one `edited` notice, text `${who} marked your red V4 on Zone 9 finished`.
- [ ] **Step 2: Run** `npx vitest run --maxWorkers=2 test/setter-finished.test.ts`. Expected: FAIL (404).
- [ ] **Step 3: Implement** the route next to `/climbs/:id/pair`, built the same way (version-guarded `UPDATE`, notice batch, `toClimb` answer). Add the schema and the web helper.
- [ ] **Step 4: Run** the new tests and the full worker suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(worker): PUT /climbs/:id/finished, open to any setter`.

### Task 3: The day's numbers (pure)

**Files:**
- Create: `apps/web/src/setter/board/whiteboard.ts`
- Test: `apps/web/src/setter/board/whiteboard.test.ts`

**Interfaces:**
- Consumes: `autoPlan(day, auto, sizes, fixed)` from `apps/web/src/setter/autoPlan.ts`; `DayWall` from `./mapSpots`.
- Produces:
  - `todayWalls(day: SetterDay, isRope: (id: string) => boolean): DayWall[]`: boulder walls whose `set?.status === 'pending'`.
  - `whiteboard(day: SetterDay, isRope: (id: string) => boolean): { left: Record<number, number>; over: Record<number, number>; stillNeeded: number; overPlan: number }`.
    Run `autoPlan` with `auto` = today's wall ids and `sizes` = each one's unstripped slot count, and sum the counts per
    grade. Subtract the today climbs that are taken (`stretch !== null`) and graded. A positive result goes in `left`, a
    negative one (as a positive number) in `over`. `stillNeeded` and `overPlan` are their sums. A gym without curve
    weight gives `{ left: {}, over: {}, stillNeeded: 0, overPlan: 0 }`.
  - `suggestToday(day: SetterDay, crew: number, isRope: (id: string) => boolean): string[]`: boulder walls with live
    climbs, oldest first (`ageDays` descending, null last). Add walls until the total of `live.length` is at least
    `4 * crew`.
  - `readyToPublish(w: DayWall): boolean`: a pending set where every unstripped climb has a `stretch`, a `grade`, a
    `colorId` and `status >= SETTER_STATUS.COMPLETE`, with at least one climb.
  - `wallState(w: DayWall, me: string): { open: number; mine: boolean; finished: number; total: number; ready: boolean }`: the pin's facts.

- [ ] **Step 1: Write the failing tests:**
  - `left` counts the curve's planned grades with nothing taken.
  - Painting a planned V3 slot as V6 lowers `left[6]` by one, and shows `over[6] = 1` once V6 was already met.
  - A published (current) wall drops out of today.
  - A rope wall never counts.
  - No curve gives all zeros.
  - `suggestToday` picks the oldest walls until they hold at least 4 × crew, never ropes.
  - `readyToPublish` is false with one unfinished, unplaced or uncoloured climb, and true when all are finished.
  - `wallState` counts open stretches and finished climbs.
- [ ] **Step 2: Run** `cd apps/web && npx vitest run --maxWorkers=2 src/setter/board/whiteboard.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `whiteboard.ts`.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): the setting day's whiteboard numbers, suggested walls, wall readiness`.

### Task 4: Pick today's walls and Start the day

**Files:**
- Create: `apps/web/src/setter/board/StartDay.tsx`
- Modify: `apps/web/src/setter/BoardScreen.tsx` (the "Nothing is planned" branch renders `StartDay` when the gym has a curve and ropes are read)
- Modify: `docs/prototypes/setter-whiteboard-2026-12-15/map-board-mock.mjs` (a `?empty` day with no sets; answer `PUT /gyms/:slug/day/:date` and `POST /climbs/strip` in memory, logging the order)
- Test: `apps/web/src/setter/board/StartDay.test.tsx`; the click-through in Task 9

**Interfaces:**
- Consumes: `suggestToday`, `planFill`, `planPayload`, `sizeOf`, `useSetterRopes` / `kindOf`.
- Produces: `startDay(slug: string, date: string, day: SetterDay, picked: string[], isRope): Promise<void>`. It saves
  the plan (`PUT /gyms/${slug}/day/${date}` with `walls` built from
  `planPayload(day, planFill(day, manual, new Set(picked), sizes, isRope).counts)` and `rev: day.rev`), and only then
  strips each picked wall's `live` ids (`POST /climbs/strip { ids }`, in chunks of 100).

- [ ] **Step 1: Write the failing tests** (`StartDay.test.tsx`, with `call` mocked):
  - `startDay saves the plan before it strips`: the call order is PUT, then the strips.
  - `strips only the picked walls' live climbs`.
  - `a failed strip leaves the saved plan and rejects`: no second PUT.
  - `renders the suggested walls lit and the white tile reading "Start the day · 3 walls · 34 climbs"`.
  - `with no curve, shows the existing "Plan this day" link and no Start tile`.
- [ ] **Step 2: Run** the test file. Expected: FAIL.
- [ ] **Step 3: Implement** `StartDay`.
  - It is a `GymFloorMap` in `mapFirst` mode with `focus` = the picked set.
  - Tapping a wall (`onWall`) toggles it.
  - `nameTag` shows the age in weeks (`Math.round(ageDays / 7)` + " wk").
  - The tile is fixed at the bottom. While working it reads the same and is disabled; on failure it shakes.
  - On success, invalidate `KEYS.day` so `BoardScreen` switches to `MapBoard`.
  - No caption text.
- [ ] **Step 4: Run** the tests. Expected: PASS. Then click through on the mock at 390 px.
- [ ] **Step 5: Commit** `feat(web): pick today's walls on the map and start the day`.

### Task 5: The wall: one row of boulders, sections, take and give back, the panel

**Files:**
- Modify: `apps/web/src/setter/board/MapBoard.tsx`
- Modify: `apps/web/src/setter/board/mapSpots.ts` (add `sectionsOf`, `slotFor`; delete `warmPairs`, `warmLine`, `dockLine`'s inputs and anything else this leaves unused)
- Create: `apps/web/src/setter/board/GradePanel.tsx`
- Modify: `apps/web/src/setter/GymFloorMap.tsx` (only if the focused wall's top loses its wall colour: keep the zone tint on the selected wall's cap)
- Test: `mapSpots.test.ts`, `GradePanel.test.tsx`, `MapBoard.test.tsx` (replace the `dockLine` tests)

**Interfaces:**
- Consumes: `whiteboard`, `wallState` (Task 3); `changePair`, `markFinished` (Task 2).
- Produces:
  - `sectionsOf(w: DayWall, spots: Spot[]): { n: number; holder: string | null; from: Spot; to: Spot }[]`: one per stretch, in wall order.
  - `slotFor(w: DayWall, grade: number | null): SetterClimb | undefined`: the pool slot to take for a painted grade. That is the first `poolOf(w)` slot planned at `grade`, else `poolOf(w)[0]`.
  - `GradePanel` props `{ spot: Spot; climb: SetterClimb | null; draftGrade: number | null; left: Record<number, number>; over: Record<number, number>; colors: SetterColor[]; holderInitials: string | null; busy: boolean; onGrade(g: number): void; onColour(c: SetterColor): void; onFinished(): void }`.

- [ ] **Step 1: Write the failing tests:**
  - `sectionsOf` gives one section per stretch with its holder.
  - `slotFor` prefers a slot planned at the grade.
  - `GradePanel` behaviour:
    - It renders V0 to V8 as large buttons and V9 to V13 as small ones, each with `data-g`.
    - Under a common grade: one dot per boulder still needed, at most three (`left[g] = 5` shows 3); one amber dot when `over[g] > 0`; none otherwise.
    - The picked grade is filled with the boulder's colour (white before a colour exists).
    - Finished has `aria-disabled="true"` until a grade and a colour exist.
    - A colour tap calls `onColour`.
    - The mini chip shows the grade in the colour, plus the holder's initials only when the boulder isn't yours.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**, matching `r4` version A, with the grade buttons of `r6` version A.
  - **Boulders** are one row on the wall line (the existing `layer`). A wall that can't show every chip at 24 px or more
    opens framed on your section, else its start, and is dragged along. Widen `ZONE_INSET` use or add a `wallFocus` box
    to `GymFloorMap`'s `toWalls` call; the frame must hold 24 px chips.
  - **Sections:** dashed dividers between stretches, and one label under each: "Open" (dashed outline, pulsing while
    you hold no section), "You" (white) or initials.
  - **Taking:** tapping "Open" claims that stretch (`/sets/:id/stretches/:n/claim`) and selects your first spot.
    Tapping "You" releases it (`/release`), but only while none of its climbs is finished. Taking a second section
    releases your first, unless something in it is finished.
  - **Panel:** tapping any boulder opens `GradePanel`. Painting an empty spot of yours takes `slotFor(w, grade)`. After
    a colour lands, select your next spot with no grade or colour. Finished calls `markFinished`, pops the tick and
    closes the panel. An `aria-disabled` Finished press shakes the button.
  - **Failed writes:** the changed chip shakes and the day re-reads. No error text.
  - **Removed:** `dockLine`, the flash and error lines, the name-tag initials, the warm dots and the take-four-by-name.
- [ ] **Step 4: Run** the web suite. Expected: PASS. Click through on the mock at 390 px and desktop.
- [ ] **Step 5: Commit** `feat(web): map board wall: one row, sections to take and give back, grade buttons and colour taps`.

### Task 6: The gym view: header and pins

**Files:**
- Modify: `apps/web/src/setter/board/MapBoard.tsx`, `apps/web/src/setter/BoardScreen.tsx` (the day title)
- Test: `MapBoard.test.tsx`

**Interfaces:**
- Consumes: `whiteboard`, `wallState`, `readyToPublish`.
- Produces: `pinText(s: ReturnType<typeof wallState>, up: boolean): string`, which gives "2 open", "you · 11/13 ✓",
  "ready" or "up". The header reads `Today · ${n} walls${up ? ` · ${up} up` : ''}`, with
  `${stillNeeded} still needed${overPlan ? ` · ${overPlan} over plan` : ''}` under it. Over plan is amber `#FFB020`.

- [ ] **Step 1: Write the failing tests** for `pinText`, one per state.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The pin text goes through `nameTag`. A ready wall's tag gets a ring in `fillFor`; an up
  wall's tag is filled in it, with `ON_ACCENT` text.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): the day's header counts and a status beside each wall`.

### Task 7: Hold and drag to swap

**Files:**
- Create: `apps/web/src/setter/board/useLift.ts`
- Modify: `apps/web/src/setter/board/MapBoard.tsx`; `apps/web/src/setter/GymFloorMap.tsx` (an `onReady?: (api: { panBy(dx: number, dy: number): void }) => void` prop, if the map has no pan call the board can reach)
- Test: `apps/web/src/setter/board/useLift.test.ts`

**Interfaces:**
- Produces: `liftTarget(from: { x: number; y: number }, chips: { key: string; x: number; y: number; w: number }[], self: string): string | null`.
  It returns the nearest chip centre within `max(30, 0.9 * w)` px that isn't `self`.
- Produces: `useLift({ hold: 320, slop: 8, onDrop(a: string, b: string): void })`. It returns pointer handlers for a
  chip, plus the lifted key and its offset.
- Consumes: `swapClimbs({ a, b, what: 'all' })` (Task 1).

- [ ] **Step 1: Write the failing tests** for `liftTarget`:
  - It picks the nearest chip in range.
  - It returns null out of range.
  - It never returns `self`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Lift:** after 320 ms with under 8 px of movement, the chip lifts. It scales 1.3, gets a drop shadow and is drawn
    on top. It follows the finger, and `pressFeedback('tick')` fires.
  - **Map:** while lifted the map must not pan; stop the pointer events reaching it once the hold fires. A drag past
    8 px before the hold is the map's.
  - **Target:** the target chip shows a dashed white ring.
  - **Drop:** releasing on a target calls `swapClimbs(..., 'all')`. The two chips slide into each other's places
    (FLIP), then the day re-reads.
  - **Limits:** empty, open-section or ungraded chips don't lift.
  - **Edge:** near the screen edge (36 px), `panBy` slides the map along.
- [ ] **Step 4: Run** the tests. Expected: PASS. Then run the click-through steps in Task 9:
  - hold-drag swaps;
  - a quick drag that starts on a boulder pans and swaps nothing.
- [ ] **Step 5: Commit** `feat(web): hold a boulder and drag it onto another to swap them`.

### Task 8: Publish a wall in its wall colour

**Files:**
- Modify: `apps/web/src/setter/board/MapBoard.tsx`
- Test: `MapBoard.test.tsx`; the click-through in Task 9

**Interfaces:**
- Consumes: `readyToPublish`, `fillFor`, `ON_ACCENT`; `POST /sets/:id/publish` with no body.

- [ ] **Step 1: Write the failing test:** the tile renders only when `readyToPublish`, reads
  `Publish ${wall.name} · ${n}` with a check icon (Remix `check-line`), and its background is `fillFor(slug, wall.name)`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The tile shows when the focused wall is ready and no boulder is selected.
  - On success the board returns to the gym, and the pin reads "up" filled in the wall colour.
  - A `not_ready` answer re-reads the day, and the tile goes away.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): publish a finished wall on its own, in its wall colour`.

### Task 9: Click-through, phone and desktop

**Files:**
- Modify: `docs/prototypes/setter-whiteboard-2026-12-15/map-board-mock.mjs`:
  - answer `/climbs/:id/finished`, `/climbs/swap` with `what: 'all'`, `/sets/:id/stretches/:n/release` and `/sets/:id/publish`;
  - add a 3:30 p.m. state with one wall fully finished.
- Modify: `docs/prototypes/setter-whiteboard-2026-12-15/map-board-check.mjs`. Rewrite it on the model of
  `docs/prototypes/setter-day-flow-2026-12-15/r4/check.mjs`. It runs at 390×844 and 1440×900.

- [ ] **Step 1: Write the checks.** Each is an assertion on DOM or mock state:
  1. Start the day: PUT before strip.
  2. Take a section: the label reads "You" and the panel opens.
  3. Grade then colour: the spot has them, and the selection moves on.
  4. Finished: dim until a colour; then the spot is finished.
  5. Hold and drag: grade, colour and finished traded.
  6. A quick drag on a boulder: the map moved, nothing swapped.
  7. Every graded chip shows text and no two chips overlap.
  8. Give back: "Open" again.
  9. Publish: the background is the wall colour, then the pin says "up".
  10. No element on the board contains the text `Tap `, `yours`, `Swapped` or `finished` outside `aria` labels.
  11. No console errors.
- [ ] **Step 2: Run** with `map-board-web` (`.claude/launch.json`, port 5187) up:
  `node docs/prototypes/setter-whiteboard-2026-12-15/map-board-check.mjs`. Expected: `all passed`. Then stop the server.
- [ ] **Step 3: Send** strips of the screenshots to the owner. Say plainly that hold and drag needs a check on a real
  phone.
- [ ] **Step 4: Commit** `test(prototype): map board click-through for the approved setting day`. Then update
  `docs/STATUS.md` and commit `docs(status): setting day flow on the map board`.

## Not in this plan (follow-ups)

- **Even sections** (5/4/4 instead of 4/4/4/1). The stretch size runs through claims, places, rope anchors, the day
  checks and the drag rules.
- **Fill-in on a live wall, and adding a spot.** Each needs its own small mock first.
