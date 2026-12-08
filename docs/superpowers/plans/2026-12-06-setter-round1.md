# Setter app round 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local, VEKT-styled rebuild of Plastic's setting core at `/setter`, which publishes climbs to the VEKT climber map.

**Architecture:** New D1 tables (`setter_*`) own the setter side. A worker module `apps/worker/src/setter/` serves `/api/setter/*`, checks access against `setter_staff`, and writes to the game tables only through the existing set lifecycle (`endSetAndBank`, `startNewSet`) plus direct `climbs` row updates. The web app gets an own-shell route tree at `/setter/*` in `apps/web/src/setter/`.

**Tech Stack:** Hono, D1 (raw SQL as in `routes/*.ts`), zod in `@vekt/shared`, vitest with `test/d1.ts`; React 19, TanStack Router and Query, Tailwind with VEKT tokens.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round1-design.md`

## Global Constraints

- Local only: no deploy, no remote migration, no Plastic reads or writes.
- Never delete `climbs` rows. Stripping sets `removed_at`.
- Don't edit climber screens or other sessions' files (`Profile.tsx`, `log/*`). Allowed edits outside the setter folders: `router.tsx` (the setter route and skipping the climber shell), `index.ts` (the route mount), `sync/scheduled.ts` (one early return), `packages/shared/src/index.ts` (export).
- Migration file: `apps/worker/migrations/0035_setter.sql`.
- Statuses: 1 Not set, 2 "Status 2", 3 "Status 3", 4 "Status 4", 5 Complete, 6 Checked off, 7 Cut short.
- Grade label `V{n}`, or `V?` when the grade is null.
- Every write route takes `version` where it edits a climb; a stale version gets 409 `{error:'stale'}`.
- UI copy is plain and specific. No generic AI one-liners (owner, 2026-12-06).
- VEKT look: `bg`/`fg`/`fg-muted`/`hair` tokens, indigo for the one primary action, `pill` buttons, Chivo ≤600.

## Review Focus

1. Two setters save the same climb from the same version: the second gets 409 and nothing is lost (test in Task 4).
2. Stripping the last live climb on a wall banks the set, and the climber map shows the wall stripped (test in Task 7).
3. Publishing on a wall that has a live Plastic-adopted set ends and banks it first, so `startNewSet` doesn't throw (test in Task 6).
4. A signed-in climber with no staff row gets 403 on every setter route, and an owner email works as admin at any gym (test in Task 2).
5. A climb with no placed position still publishes, at the wall's label point (test in Task 6).

---

## PR A

### Task 1: Migration, shared schemas, sync skip

**Files:**
- Create: `apps/worker/migrations/0035_setter.sql`, `packages/shared/src/setter.ts`, `apps/worker/test/setter-fixture.ts`
- Modify: `packages/shared/src/index.ts` (export), `apps/worker/src/sync/scheduled.ts` (`syncTurn`: return `{slug, outcome:'vekt'}` when `setter_gyms.run_by_vekt = 1`)
- Test: `apps/worker/test/setter-sync-skip.test.ts`

**Interfaces:**
- Produces: the tables in the spec. Shared zod schemas `SetterMe`, `SetterGym`, `SetterWall`, `SetterClimb`, `SetterColor`, `SetterStaff`, `ClimbEdit`, `Distribution` = `{colorId, counts: Record<string, number>}[]` (keys `"0".."17"` or `"none"`), `STATUS_NAMES: Record<1|2|3|4|5|6|7,string>`.
- `setterFixture()`: extends `sets-fixture`'s `fixture()` with an owner email in `env.OWNER_EMAILS`, plus helpers `signIn(name) → {cookie, email}` and `addStaff(email, role)`.

- [ ] Test: `syncTurn` on a gym with `run_by_vekt = 1` returns outcome `'vekt'` and makes no fetch (fetch spy not called).
- [ ] Run: `npm test -w apps/worker -- setter-sync-skip`. Expect FAIL.
- [ ] Write the migration and schemas; add the early return.
- [ ] Run the test, then `npm test -w apps/worker` and `npm run typecheck`. Expect PASS.
- [ ] Commit `feat(setter): tables, shared schemas, sync skips VEKT-run gyms`.

### Task 2: Access and staff

**Files:**
- Create: `apps/worker/src/setter/access.ts`, `apps/worker/src/setter/routes.ts` (Hono app `setterRoutes`), `apps/worker/src/setter/staff.ts`
- Modify: `apps/worker/src/index.ts` (`app.route('/api/setter', setterRoutes)`)
- Test: `apps/worker/test/setter-staff.test.ts`

**Interfaces:**
- `requireStaff(c, gymId, role?: 'admin') → {userId, email, role: 'admin'|'setter', staffId: string|null}`: 401 signed out; 403 `{error:'not_staff'}` or `{error:'admin_only'}`. An owner email counts as admin. Sets `user_id` on the staff row on first match.
- Routes: `GET /me` → `SetterMe {email, gyms:[{slug,name,role}]}`; `GET/POST/DELETE /gyms/:slug/staff`.

- [ ] Tests: signed out → 401; a climber with no row → 403 on `GET /gyms/sst`; owner → admin; admin adds `a@x.com` as setter → that user's `/me` lists sst with role setter; a setter adding staff → 403 `admin_only`; removing sets `removed_at`, and the user then gets 403; an admin can't remove themselves (400 `self`).
- [ ] Run, FAIL; implement; run, PASS; commit `feat(setter): staff access and Users routes`.

### Task 3: Gym read, colours, adopt

**Files:**
- Create: `apps/worker/src/setter/gym.ts`, `apps/worker/src/setter/adopt.ts`, `apps/worker/src/setter/colors.ts`
- Test: `apps/worker/test/setter-gym.test.ts`

**Interfaces:**
- `GET /gyms/:slug` → `SetterGym {slug, name, runByVekt, staleWeeks, walls:[{id,name,setDate|null,climbs,pending:boolean,stale:boolean}], colors, staff, role}`.
- `POST /gyms/:slug/adopt` (admin), idempotent: 409 `{error:'adopted'}` the second time.
- `adoptGym(db, gymId, at)`: colours from distinct `(hold_color, hold_color2)` of live climbs, named by `COLOR_NAMES` (`#7f0f7e` Purple, `#389867` Green, `#000000` Black, `#fd9827` Orange, `#fc0d1b` Red, `#fc28fc` Pink, `#376bfb` Blue, `#fffd38` Yellow), else `Colour N`; a `current` setter set per wall with a live set (`live_set_id`, `set_date` = set `started_at`); a `setter_climbs` row per live climb (`live_climb_id`, grade from `grade_numeric`, `color_id` by hex pair, pin, tags from `style_tags_json`, `date_set` = `set_at`, status 5).
- `GET/POST/PUT /gyms/:slug/colors` (admin for writes).

- [ ] Tests: adopt on the fixture with two live climbs on w1 → `runByVekt` true, one colour, w1 has a current set with 2 climbs linked to the live ids; a second adopt → 409; `stale` is true for a set older than `stale_weeks`; a setter can't POST colours.
- [ ] FAIL → implement → PASS → commit `feat(setter): gym read, colours, take a gym over from Plastic`.

### Task 4: Wall read and climb edit mirrored to live

**Files:**
- Create: `apps/worker/src/setter/wall.ts`, `apps/worker/src/setter/climbs.ts`, `apps/worker/src/setter/mirror.ts`
- Test: `apps/worker/test/setter-climbs.test.ts`

**Interfaces:**
- `GET /walls/:id` → `SetterWall {id, name, gymSlug, polyline, zone|null, labelAt, pads: Pt[][], current: SetterSetDTO|null, pending: SetterSetDTO|null, past: {id,name,setDate}[]}`. `SetterSetDTO {id,name,setDate,notes,status,climbs: SetterClimb[]}`. `pads` = the gym's `pads_json` rings whose bounding box comes within 60 units of the wall's bounding box. `?set=<id>` returns that past set as `current`.
- `PUT /climbs/:id` with `ClimbEdit` (all fields plus `version`) → the updated `SetterClimb`. 409 `{error:'stale'}` on a version mismatch; `version` +1 on success.
- `mirrorToLive(db, climb)`: when `live_climb_id` is set, update `climbs` `grade_label`, `grade_numeric`, `grade_source='setter'`, `hold_color`, `hold_color2`, `pin_x`, `pin_y`, `style_tags_json`.

- [ ] Tests: edit grade 4→6 and the pin → the setter row and the live `climbs` row both change; the same old version again → 409, and the row keeps the first edit; a staff member of another gym → 403; grade null → live label `V?`.
- [ ] FAIL → implement → PASS → commit `feat(setter): wall read, versioned climb edits mirrored to the live climb`.

### Task 5: Web shell, sign-in, gym, wall, climb editor, Users, Colours

**Files:**
- Create in `apps/web/src/setter/`: `api.ts` (fetch helpers + query hooks), `SetterShell.tsx` (sidebar on lg, menu sheet on phone), `SignIn.tsx`, `GymList.tsx`, `GymScreen.tsx`, `WallScreen.tsx`, `WallDrawing.tsx` (SVG: pads, wall line, zone, dots; `onPick?(pt)`), `ClimbScreen.tsx`, `UsersScreen.tsx`, `ColorsScreen.tsx`, `routes.tsx` (route list the router adds), `grades.ts`
- Modify: `apps/web/src/router.tsx` (lazy `/setter` routes from `setter/routes.tsx`; `Shell` returns the bare outlet for `/setter*` like `/tv`)
- Test: `apps/web/src/setter/grades.test.ts`, `apps/web/src/setter/WallDrawing.test.tsx`

**Interfaces:**
- Consumes the Task 2–4 routes and shared schemas.
- `WallDrawing({polyline, zone, pads, climbs, selectedId?, onPick?})`: the viewBox fits the wall's bounding box plus a 40-unit margin, and `onPick` gets gym-frame coordinates (`svg.getScreenCTM().inverse()`).

- [ ] Tests: `gradeLabel(null)` = `V?`, `gradeLabel(4)` = `V4`; WallDrawing renders one dot per climb in its hold colour, and a click calls `onPick` with frame coordinates.
- [ ] FAIL → implement the screens per the spec's Screens table → PASS; `npm run typecheck`; commit `feat(setter): web screens for sign-in, gym, wall, climb, users, colours`.
- [ ] Browser check (local worker + seeded SST + dev server): sign in as the owner, adopt SST, add a setter, open Zone 21, edit a climb's grade and spot; check at 390 px and 1280 px; screenshot the end states; the console has no errors.
- [ ] Open PR A.

## PR B

### Task 6: Reset, fill-in, publish

**Files:**
- Create: `apps/worker/src/setter/sets.ts`, `apps/worker/src/setter/publish.ts`
- Test: `apps/worker/test/setter-publish.test.ts`

**Interfaces:**
- `POST /walls/:id/sets {name, setDate, notes, distribution, setNow}` → the `SetterSetDTO` (status `pending`, or `current` when `setNow`). One pending set per wall: 409 `{error:'pending_exists'}`.
- `POST /sets/:id/fill {distribution}`: adds blank climbs (status 1); on a `current` set, each also gets a live `climbs` row in the live set (next `spatial_index`, pin = `labelAt` when none).
- `POST /sets/:id/publish`: `publishSet(env, setId, at)` banks the wall's live set if any (`endSetAndBank`), calls `startNewSet` with climbs (`sourceId` = setter climb id, pin = own pin or `labelAt`, `holdColor` from the colour, `gradeLabel` per the constraint, `styleTags` = tags), links `live_climb_id` by `source_id`, marks the old current set `past` (`ended_at`), this one `current` (`published_at`, `live_set_id`).
- `POST /climbs` (`{setId, colorId, grade}`) adds one climb (live when the set is current).

- [ ] Tests: a reset with distribution `[{colorId, counts:{"3":2,"none":1}}]` → 3 pending climbs, grades 3, 3, null; publish on an adopted wall → old game set archived with a bank event, new game set with 3 climbs, map read (`GET /api/gyms/sst`) lists the 3 climbs, none with a missing pin; a second pending set → 409; fill-in on the current set adds a live climb.
- [ ] FAIL → implement → PASS → commit `feat(setter): reset, fill-in and publish through the set lifecycle`.

### Task 7: Strip, delete, assignment

**Files:**
- Create: `apps/worker/src/setter/strip.ts`, `apps/worker/src/setter/assignment.ts`
- Test: `apps/worker/test/setter-strip.test.ts`

**Interfaces:**
- `POST /climbs/strip` with `{ids}` | `{setId, colorIds}` | `{setId, tags}` → `{stripped: number, wallStripped: boolean}`. Sets `stripped_at` and the live `removed_at`; when the live set has no climbs left, `endSetAndBank` runs and the setter set becomes `past`.
- `DELETE /climbs/:id`: sets `deleted_at` (and the live `removed_at`).
- `GET /gyms/:slug/set-dates` → gym-local dates (YYYY-MM-DD) of setter sets, newest first. `GET /gyms/:slug/assignment?date=` → `{date, sets:[{wall:{id,name}, set: SetterSetDTO}]}`.

- [ ] Tests: strip by colour removes only that colour; stripping the last climb banks and the map read shows the wall with no set; assignment for the publish date lists the wall's set with its climbs.
- [ ] FAIL → implement → PASS → commit `feat(setter): strip, delete, assignment`.

### Task 8: Web reset, strip, publish, assignment

**Files:**
- Create in `apps/web/src/setter/`: `ResetScreen.tsx` (full / fill-in, the colour × grade grid as steppers per colour row with grades V0–V10 plus "No grade", "Use current set counts", projected counts, Create pending / Set wall now), `AssignmentScreen.tsx`
- Modify: `WallScreen.tsx` (select mode, Strip selected, Strip by colour / tag sheets, Delete, Publish pending, current/pending/past switch), `SetterShell.tsx` (Assignment link), `routes.tsx`

- [ ] Typecheck; browser check: plan a reset on Zone 21 with Set wall now, open the climber map `/` and see the new climbs on Zone 21; strip by colour; Assignment for today; 390 px and 1280 px screenshots of each end state; the console is clean.
- [ ] Put back `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` if test runs changed them; update `docs/STATUS.md`; commit; open PR B.
