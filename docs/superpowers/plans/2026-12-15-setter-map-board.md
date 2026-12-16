# The map is the setting board: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** `/setter/$gym/day/$date` opens on the gym map: today's zones lit, setters' initials at each zone's name, tap a
name to take four spots, tap your spot for a grade/colour tray, tap two of yours to swap, warm-next-to-warm noted.

**Architecture:** A new `setter/board/MapBoard.tsx` draws on the existing map-first setter map (`GymFloorMap`, forced
map-first) through two small new props: a tag beside each lit zone's name, and an extra overlay layer for the spots.
Spot positions come from the shared `placeInSections` (the worker's own section maths), so the board and the worker's
pins agree. Every write goes through routes that already exist; the only worker change is a stored setter colour.

**Tech stack:** React 19, TanStack Query, Hono worker + D1, Vitest, Playwright (route mocks).

**Spec:** `docs/plan/setter-map-board.md`

## Decisions (how the plan's words map onto the data)

| Plan says | Built as |
|---|---|
| Take four spots in a zone | `POST /sets/:id/stretches/:n/claim` on the zone's lowest open stretch. The stretch's places are the spots; no pool slot is placed, so nothing is pre-graded. |
| Untaken spot | A place (stretch, pos) with no climb in it, `n * size + pos < slots`. Dashed outline, no text. Ringed in your colour if the stretch is yours. |
| Set a spot's grade + colour | Empty place: `POST /climbs/:poolId/take {stretch,pos}` with any pool slot, then `PUT /climbs/:id/pair {version,colorId,grade}`. Painted: `pair` only. A grade picked before any colour waits in the tray until a colour is picked (pair needs a colour). |
| Swap two of yours | Same stretch: `POST /climbs/:id/move {pos}` (the worker swaps places atomically). Different stretches: `POST /climbs/swap` grade, then colour, with the versions the first returned. Your boulder then your empty spot in the same stretch: `move` there. |
| Snap to the wall line | Places are `placeInSections(polyline, count, size, n, pos)`, `count = max(ceil(slots/size), lastHeld+1, 1)` (worker `sectionsFor`). |
| Setter colour, assigned once and kept | Local migration `0080_setter_staff_mark.sql`: `setter_staff.mark INTEGER`, backfilled by `added_at` rank per gym (removed staff included); new staff get `max(mark)+1`. `SetterStaffSchema.mark` optional. Client palette of 10 muted tones, `mark % 10`; no mark falls back to a hash of the id. |
| Warm next to warm | Pure `warmPairs` over each zone's climbs in wall order (stretch, pos), across setters; family `warm` only (black is neutral). Amber dot on both, note "Orange next to red: both warm". |
| No graph, Filter, Pool, Hands, Publish | Not on the map board. The old list board stays reachable at `?list=1` (no button) so the finish sheets and Publish day are not lost; owner to decide. |
| Releasing spots | Not described in the plan, not built. |

## Global constraints

- Dark only; Remix icons; no hand-drawn SVG icons; button words at weight 500; setter indigo only for a main action.
- No dropdowns, no pill walls; tap-tap only. Copy plain and specific.
- No remote migration, deploy, push or merge.

## Review focus

1. A zone with no open stretch left: tapping its name says "Every spot on Zone 7 is taken", writes nothing.
2. Pool empty when painting an empty spot (someone else took the last slot): the refusal shows in the dock, the day is re-read.
3. Initials for one-word names ("Juliana" → "Ju") and for 10+ setters on one zone: the name label widens, nothing overlaps the name.
4. A warm pair across two setters (yours next to someone else's) is flagged on both.
5. Map-first switch off (dev/e2e default): the board still uses the map-first map.

---

### Task 1: Setter colour (worker + shared)

**Files:** Create `apps/worker/migrations/0080_setter_staff_mark.sql`; modify `apps/worker/src/setter/staff.ts`
(`listStaff`, POST insert), `apps/worker/src/setter/access.ts` (first-admin insert), `packages/shared/src/setter.ts`
(`SetterStaffSchema.mark: z.number().int().nullable().optional()`); test `apps/worker/test/setter-staff.test.ts`.

- [ ] Test: two staff added in order get marks `n` and `n+1`; removing the first keeps the second's mark; `GET /gyms/sst/day/:date` staff carry `mark`.
- [ ] Implement; run `npx vitest run --maxWorkers=2 test/setter-staff.test.ts` in `apps/worker`; commit.

### Task 2: Board maths (pure)

**Files:** Create `apps/web/src/setter/board/mapBoard.ts` + `mapBoard.test.ts`.

**Produces:**
- `initialsOf(name: string): string` — "Juliana Ruiz" → "JR", "Juliana" → "Ju".
- `SETTER_TONES: readonly string[]` (10 muted mid-light hexes) and `toneOf(staff: {id: string; mark?: number | null}): string`.
- `type Spot = { wallId; stretch; pos; climb: SetterClimb | null; holder: string | null; at: [number, number] }`
- `spotsOf(wall: DayWall, polyline: Pt[]): Spot[]` in wall order.
- `nextOpenStretch(wall: DayWall): number | null`.
- `warmPairs(spots: Spot[], familyOf: (colorId: string | null) => string | undefined): [Spot, Spot][]`.
- `warmLine(a, b, nameOf): string` — "Orange next to red: both warm".
- `swapPlan(a: SetterClimb, b: Spot): { kind: 'move'; pos } | { kind: 'swap' } | null`.
- `boardHex(color): string` — lemon yellow and deep orange for Yellow/Orange, else the gym's hex.

- [ ] Tests for each (warm pair across setters, black exempt, partial last stretch, held stretch past the plan's end).
- [ ] Implement, `npx vitest run --maxWorkers=2 src/setter/board/mapBoard.test.ts`, commit.

### Task 3: Map hooks in `GymFloorMap`

**Files:** Modify `apps/web/src/setter/GymFloorMap.tsx`: props `mapFirst?: boolean` (forces the map-first map),
`nameTag?: (wallId) => { node: ReactNode; chars: number } | null` (beside a lit name, widens its label box),
`layer?: (o: { view; angle; size }, walls: { wall; height }[]) => ReactNode` (drawn above the labels). No change when unset.

- [ ] Existing `GymFloorMap.test.tsx` still passes; commit with Task 4.

### Task 4: `MapBoard` + day route

**Files:** Create `apps/web/src/setter/board/MapBoard.tsx` (+ `MapBoard.test.tsx` for the dock states); modify
`apps/web/src/setter/BoardScreen.tsx` (map board by default, old board at `?list=1`).

- Full-height map; dock (glass, bottom): hint line, refusal line, or the tray.
- Spots: 20 px squircles; data attrs `data-spot`, `data-spot-mine`, `data-spot-open`, `data-spot-warm`, `data-spot-selected`.
- Tray: grade row V0–V10, colour row warm / gap / cool, black, white; caption "Tap another of your spots to swap places".
- [ ] Unit test: dock text for none-taken, taken-none-picked, a warm note; tsc clean; commit.

### Task 5: Stateful mock + click-through

**Files:** Create `docs/prototypes/setter-whiteboard-2026-12-15/map-board-mock.mjs` (wraps `installSetterApi`; today's
three zones, 11 setters with first and last names, stateful claim/take/pair/move/swap; every other non-GET aborted) and
`map-board-check.mjs` (390 px and desktop: take, paint, warm note, swap; console errors; screenshots).

- [ ] Run against a vite server on this worktree; fix; send screenshots; update `docs/STATUS.md`; commit.
