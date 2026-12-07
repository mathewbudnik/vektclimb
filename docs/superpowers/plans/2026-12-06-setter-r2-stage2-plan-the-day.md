# Setter round 2, stage 2: checks and Plan the day — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A setter plans a setting day for several walls at once and sees duplicate colour + grade warnings as the numbers change; the checks module that the board will reuse exists and is tested.

**Architecture:** One pure module, `packages/shared/src/setterChecks.ts`, turns slots, colours and clash pairs into warnings; the worker and the browser both call it. Colours gain a family and the gym gains clash pairs. A day is read and saved whole through two routes in a new `apps/worker/src/setter/day.ts`, which creates and edits round 1's pending sets.

**Tech Stack:** as stage 1.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Words, The checks, Data rows for stage 2, `PUT /gyms/:slug/day/:date`, Screens "Plan the day").

## Global Constraints

- Local only: no deploy, no push, no remote migration, no Plastic reads or writes.
- Edit only `apps/worker/src/setter/`, `apps/worker/test/setter-*`, `apps/worker/migrations/`, `apps/web/src/setter/`, `packages/shared/src/setter.ts`, `packages/shared/src/setterChecks.ts` (+ its test), `packages/shared/src/wallNames.ts` (one added export), `packages/shared/src/index.ts` (export).
- Migration file: `apps/worker/migrations/0037_setter_colour_families.sql` (next free number if taken; say so).
- Every check is a warning. Nothing in this stage refuses a save because of a warning.
- Thresholds live in one exported constant, `CHECK_LIMITS`, with the spec's values: cluster size 3, remainder at least 2 slots spanning fewer than 3 grades, a full stretch bunched when it spans fewer grades than it has places.
- Families: `warm`, `cool`, `neutral`. Defaults by colour name (case-insensitive, substring): red, orange, yellow, pink → warm; green, blue, purple, teal → cool; anything else → neutral.
- Warning text is plain and names the climbs: "Two orange V5s on Comp Wall (Comp Wall 13 and Comp Wall 15)". No generic one-liners.
- VEKT look and 390 px + desktop, light and dark, as stage 1. Screenshots under `docs/screenshots/setter-r2/stage2/`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. A structure's duplicate check counts live climbs on its walls that are *not* in the day, and ignores live climbs on walls that *are* being reset (they're coming down).
2. A wall outside any named structure is its own structure: no duplicate warning across two unrelated walls.
3. Saving a day twice with the same body changes nothing (no doubled slots).
4. Lowering a count never deletes a taken slot: the save is refused with the holder named, and nothing else in the day is written (all-or-nothing).
5. Slots with no grade ("none") or no colour never produce a duplicate or hand warning and never crash a span calculation.

---

### Task 1: The checks module

**Files:**
- Create: `packages/shared/src/setterChecks.ts`, `packages/shared/src/setterChecks.test.ts`
- Modify: `packages/shared/src/wallNames.ts`, `packages/shared/src/index.ts`

**Interfaces — Produces:**

```ts
// wallNames.ts
/** The structure a Plastic wall belongs to and its left-to-right place in it; a wall outside the table is its own structure at order 0. */
export function structureOf(slug: GymSlug, rawWallName: string): { name: string; order: number };

// setterChecks.ts
export type ColorFamily = 'warm' | 'cool' | 'neutral';
export const familyOfName = (name: string): ColorFamily;
export type CheckColor = { id: string; name: string; family: ColorFamily };
export type CheckSlot = {
  id: string; wallId: string; wallName: string;      // wallName as shown ("Comp Wall 13")
  structure: string; wallOrder: number;
  colorId: string | null; grade: number | null; tags: string[];
  staffId: string | null;                             // holder; null in the pool or for a live climb
  stretch: number | null; pos: number | null;        // null in the pool
  live: boolean;                                     // a climb already up on a wall not being reset: counts for `duplicate` only
};
export type WarningKind = 'duplicate' | 'same-colour-neighbour' | 'family-neighbour' | 'clash-neighbour' | 'hand-repeat' | 'hand-bunched' | 'bad-remainder' | 'style-cluster';
export type Warning = { kind: WarningKind; slotIds: string[]; staffIds: string[]; text: string };
export const CHECK_LIMITS = { clusterSize: 3, remainderMinSlots: 2, remainderMinSpan: 3 } as const;
export type CheckInput = {
  slots: CheckSlot[]; colors: CheckColor[]; clashes: [string, string][];
  staffNames: Record<string, string>; stretchSize: Record<string, number>; // by wallId
};
/** Every warning for a day, in the table order of the spec; stable for equal input. */
export function checkDay(input: CheckInput): Warning[];
/** The warnings `after` has that `before` doesn't (same kind and same slot ids): what a pick would add. */
export function newWarnings(before: Warning[], after: Warning[]): Warning[];
```

Rules are the spec's table "The checks" and its "Neighbours" paragraph, verbatim. `bad-remainder` is computed per wall over that wall's pool slots (those with `stretch === null`, not live) and is only reported when the wall has at least one placed slot. `hand-*` group by (`wallId`, `stretch`); a stretch is full when it holds `stretchSize[wallId]` slots. Span = max grade − min grade over graded slots. `style-cluster` ignores tags starting `terrain-`.

- [ ] **Step 1: Write failing tests**, one `describe` per kind, each with a case that fires and the nearest case that doesn't:
  - duplicate: two orange V5 on Comp Wall 13 and 15 (one structure) fires with both ids; orange V5 on Comp Wall 13 and on Geo 19 doesn't; one of the two being `live: true` still fires; a null grade or colour doesn't.
  - same-colour / family / clash neighbour: pos 0 and 1 of a stretch; pos 3 of stretch 0 and pos 0 of stretch 1 (size 4); last placed of wall order 0 and first of wall order 1 in one structure; neutral next to warm doesn't fire `family-neighbour`; red/green in `clashes` fires `clash-neighbour` and names both setters in `text` via `staffNames`; pool slots never fire.
  - hand-repeat: two V4s in one stretch fires; a V4 in each of one setter's two stretches doesn't.
  - hand-bunched: V0,V1,V2,V3 fires; V1,V3,V4,V5 doesn't; three slots in a size-4 stretch doesn't.
  - bad-remainder: pool of V0,V1,V2 with one slot placed fires; pool of V0,V4 doesn't; a single pool slot doesn't; nothing placed yet doesn't.
  - style-cluster: three V7 with `holds-crimp` fires; two doesn't; three V7 sharing only `terrain-slab` doesn't.
  - `structureOf('sst', 'Zone 15')` is `{ name: 'Comp Wall', order: 2 }`; `structureOf('sst', 'Nowhere')` is `{ name: 'Nowhere', order: 0 }`.
  - `familyOfName('Light Blue')` cool, `'Black'` neutral, `'Hot Pink'` warm.
  - `newWarnings` returns only the added one.
- [ ] **Step 2: Run** `npm test -w packages/shared -- setterChecks` → fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the shared package's tests and `npm run typecheck` → pass.
- [ ] **Step 5: Commit** `feat(setter): the setting-day checks`.

### Task 2: Colour families and clash pairs

**Files:**
- Create: `apps/worker/migrations/0037_setter_colour_families.sql`, `apps/worker/test/setter-families.test.ts`
- Modify: `packages/shared/src/setter.ts`, `apps/worker/src/setter/colors.ts`, `apps/worker/src/setter/adopt.ts`, `apps/web/src/setter/ColorsScreen.tsx`

**Interfaces:**
- Consumes: `familyOfName`, `ColorFamily` (Task 1).
- Produces: `SetterColorSchema` and `ColorBodySchema` gain `family: z.enum(['warm','cool','neutral'])` (body default: `familyOfName(name)` applied in the route when the field is absent); `ClashSchema = z.object({ a: z.string(), b: z.string(), reason: z.string().max(60).default('red-green') })`; `listClashes(db, gymId): Promise<[string, string][]>` exported from `colors.ts`; routes `GET /gyms/:slug/clashes` (staff) → `{a,b,reason}[]`, `POST` and `DELETE /gyms/:slug/clashes` (admin, body `{a,b}`; ids stored with the smaller first; both must be this gym's colours and different, else 400 `color_not_found`).

Migration: `ALTER TABLE setter_colors ADD COLUMN family text NOT NULL DEFAULT 'neutral'`; SQL `UPDATE`s that set warm and cool from `lower(name) LIKE` the default names; `CREATE TABLE setter_color_clashes (gym_id, color_a, color_b, reason, PRIMARY KEY (gym_id, color_a, color_b))`; an `INSERT ... SELECT` that seeds one red/green pair per gym for every pair of a colour named like red and one named like green. `adoptGym` gives each new colour `familyOfName(name)` and seeds the same pair.

- [ ] **Step 1: Write failing tests:** adopt SST → colours carry families by name and a red/green clash exists when both colours exist; `PUT` a colour with `family: 'cool'` persists; `POST /clashes` by a setter is 403, by an admin adds the pair once (posting it again, or reversed, keeps one row); a clash with another gym's colour id is 400.
- [ ] **Step 2: Run** → fails. **Step 3: Implement**, including the Colours screen: a three-way family control on each colour's form, and a "Hard to tell apart" section listing the pairs with two colour pickers to add one and a remove button on each (admins only).
- [ ] **Step 4: Run** `npm test -w apps/worker -- setter`, typecheck → pass.
- [ ] **Step 5: Commit** `feat(setter): colour families and hard-to-tell-apart pairs`.

### Task 3: Read and save a setting day

**Files:**
- Create: `apps/worker/src/setter/day.ts`, `apps/worker/test/setter-day.test.ts`
- Modify: `packages/shared/src/setter.ts`, `apps/worker/src/setter/routes.ts`, `apps/worker/src/setter/sets.ts` (export `insertClimbs`, `climbsOf`, `checkColors`, `requireVektRun` if not already)

**Interfaces:**
- Consumes: `checkDay`, `CheckSlot`, `structureOf` (Task 1); `listColors`, `listClashes` (Task 2); `listStaff`; `wallSettings` from stage 1's `due.ts`; `localDay` from `assignment.ts`.
- Produces (shared):

```ts
export const DayPlanSchema = z.object({ walls: z.array(z.object({ wallId: z.string(), distribution: DistributionSchema })).max(40) });
export const SetterDaySchema = z.object({
  date: z.string(), rev: z.number(),
  walls: z.array(z.object({
    id: z.string(), name: z.string(), structure: z.string(), wallOrder: z.number(), stretchSize: z.number(),
    set: z.object({ id: z.string(), status: z.enum(['pending', 'current']), climbs: z.array(SetterClimbSchema) }).nullable(), // this date's set
    otherPending: z.number().nullable(),            // set_date of a pending set on another date
    live: z.array(z.object({ id: z.string(), colorId: z.string().nullable(), grade: z.number().nullable() })), // current climbs, not stripped
  })),                                              // every wall of the gym, wall order
  colors: z.array(SetterColorSchema), clashes: z.array(z.tuple([z.string(), z.string()])),
  staff: z.array(SetterStaffSchema), warnings: z.array(WarningSchema),
});
```
  plus `WarningSchema` matching `Warning`.
- Produces (worker): `dayRoutes` with `GET /gyms/:slug/day/:date` and `PUT /gyms/:slug/day/:date`; `loadDay(db, gym, date): Promise<SetterDay>` and `daySlots(day: SetterDay): CheckSlot[]` exported for stage 3. `daySlots` turns the day's set climbs into slots (`stretch`/`pos`/`staffId` null until stage 3 adds them) and adds `live: true` slots from walls that have no set on this date.
- A date is `YYYY-MM-DD` in the gym's zone; a new set's `set_date` is 12:00 that day in that zone; a set belongs to the date when `localDay(set_date, tz) === date`. A new set is named `"{wall name} {date}"`. `rev` is the newest `updated_at` among the day's climbs (0 when none); stage 3 widens it.

`PUT` follows the spec's four per-wall rules exactly and is all-or-nothing: work out every change first, refuse with 409 `{error:'slot_taken', holders:[names]}` if any needed removal is a taken slot (stage 3 adds `claimed_by`; until then treat a climb with a non-empty `setter_ids_json` or status > 1 as taken), then write in one `db.batch`. Removed slots are deleted outright (they never went live). Requires `requireVektRun`. Returns the day as `GET` does.

- [ ] **Step 1: Write failing tests:**
  - `plans two walls`: PUT with wall A `{orange: {5: 2}}` and wall B `{blue: {3: 1}}` → two pending sets on that date, 3 climbs, `GET` shows them, and `warnings` holds one `duplicate` naming A's two orange V5s.
  - `saving twice changes nothing`: same body again → same climb ids.
  - `raising and lowering counts`: orange V5 2 → 3 adds one; 3 → 1 removes two pool slots.
  - `a taken slot blocks the save and nothing is written`: mark one of A's two orange V5 as taken (set `setter_ids_json`), PUT A with orange V5 0 **and** B with an extra blue → 409 `slot_taken` with the holder's name, and B still has its old count. Lowering 2 → 1 succeeds and keeps the taken one.
  - `dropping a wall`: PUT without B → B's pending set and climbs are gone; with a taken slot on B → 409.
  - `a pending set on another date moves here`: round 1's `POST /walls/:id/sets` for next week, then PUT today including that wall → same set id, today's date.
  - `live climbs on walls not in the day count as duplicates`: SST adopted with a live orange V5 on Comp Wall 13; plan one orange V5 on Comp Wall 15 → `duplicate`. Plan Comp Wall 13 itself too → no warning from its old climb.
  - `not run by VEKT` → 409 `not_run_by_vekt`; non-staff → 403.
- [ ] **Step 2: Run** → fails. **Step 3: Implement.** **Step 4:** worker setter tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): read and save a setting day`.

### Task 4: The Plan the day screen

**Files:**
- Create: `apps/web/src/setter/PlanScreen.tsx`, `apps/web/src/setter/CountGrid.tsx`, `apps/web/src/setter/plan.ts`, `apps/web/src/setter/plan.test.ts`
- Modify: `apps/web/src/setter/routes.tsx` (route `/setter/$gym/plan`, search `?date=YYYY-MM-DD`), `apps/web/src/setter/api.ts`, `apps/web/src/setter/ResetScreen.tsx` (use `CountGrid`), `apps/web/src/setter/GymScreen.tsx` ("Plan a day" button; the Today card links to the plan until stage 3), `apps/web/src/setter/SetterShell.tsx` (menu entry "Plan a day")

**Interfaces:**
- Consumes: `SetterDaySchema`, `DayPlanSchema`, `checkDay`, `CheckSlot`, `Distribution`.
- Produces: `useSetterDay(slug, date)`, `KEYS.day(slug, date)`; in `plan.ts`: `planSlots(day: SetterDay, plan: Record<string /*wallId*/, Distribution>): CheckSlot[]` (pseudo-slots with ids `plan:{wallId}:{colorId}:{grade}:{i}` for planned walls, `live` slots for the others) and `spread(plan): Record<string /*grade or "none"*/, number>`; `CountGrid` = the colour × grade grid lifted out of `ResetScreen` unchanged in behaviour (`props: { colors, counts, onChange }`).

Screen: date field (default today, from `?date=`); the walls as a pick list ordered as the What's due list (most overdue first; use `useSetterDue`), each with its due label; every picked wall shows a `CountGrid`, pre-filled from its set on this date if it has one, else from its current climbs ("as it is now"), with "Clear" beside it; above the grids a bar chart of `spread` across all picked walls (one bar per grade, counts on the bars) and the total; under the chart the warnings from `checkDay(planSlots(...))`, recomputed on every change, each tappable to scroll to its wall. A wall with a pending set on another date says so ("Planned for Fri 12 Dec: saving moves it to this day"). Save calls `PUT`, shows `slot_taken` as "Jared already took an orange V5 on Comp Wall 15. Lower it after they release it.", and on success goes to `/setter/$gym/assignment?date=` (stage 3 repoints this to the board).

- [ ] **Step 1: Write failing tests** for `planSlots` (planned walls give one pseudo-slot per count; a wall not in the plan contributes its live climbs as `live: true`; a planned wall's live climbs are left out) and `spread`.
- [ ] **Step 2: Run** → fails. **Step 3: Implement.** **Step 4:** web tests + typecheck pass; the Reset screen still works (its existing behaviour is unchanged).
- [ ] **Step 5: Check in a browser** (local worker with SST seeded and adopted, signed in as admin; setup as in stage 1's report): plan two Comp Wall walls with a deliberate duplicate, see the warning appear and clear as the count changes, save, reopen the plan and see it pre-filled, lower a count, drop a wall. 390 px and desktop, light and dark, console clean, screenshots saved.
- [ ] **Step 6: Commit** `feat(setter): plan a setting day`.
