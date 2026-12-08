# Setter round 2, stage 3: the board — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a setting day the whole crew sees one live board: each wall's stretches left to right, who holds what, the pool, every hand and the warnings; a setter claims a stretch and takes slots into it, and the server never lets two setters hold the same slot or stretch.

**Architecture:** A claim is fields on round 1's `setter_climbs` row plus a `setter_stretches` row, each written by one conditional statement. `loadDay` (stage 2) grows stretches, hands and a `rev`; the board re-reads it every 4 seconds while on screen and skips work when `rev` hasn't moved. Round 1's edit, strip, delete and publish learn about claims.

**Tech Stack:** as stage 1.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (What must not happen; Data rows for stage 3; The checks; Who can do what; Worker API claims/takes; "Round 1 routes and claims"; "Publishing"; Screens "The board on a phone").

## Global Constraints

- Local only: no deploy, no push, no remote migration, no Plastic reads or writes.
- Edit only the setter folders, `packages/shared/src/setter.ts`, `setterChecks.ts`, setter tests and migrations.
- Migration file: `apps/worker/migrations/0038_setter_claims.sql` (next free number if taken; say so).
- Hard stops are exactly three: a taken slot (409 `taken`, with `holder` = the holder's name), a taken stretch (409 `taken`, `holder`), a full or occupied place (409 `place_full`). Every check from `setterChecks` is a warning and never refuses a write.
- Claims and takes are single conditional statements; success is read from `meta.changes`, never from a read-then-write.
- A setter may hold several stretches. Admins may release anyone's stretch or slot; a setter only their own (403 `not_yours`).
- Taking a slot writes the taker into `setter_ids_json`; releasing a slot restores it as planned: `claimed_by`, `claimed_at`, `stretch`, `pos` null, `setter_ids_json` `[]`, `tags_json` `[]`, `pin_x`/`pin_y` null, `status` 1. Releasing a stretch releases its slots first.
- Statuses 2–4 are never written by this stage.
- Board refresh: every 4 seconds while the tab is visible; stop when hidden.
- Copy is plain and names people and climbs ("Jared took that red V4 a moment ago."). VEKT look; 390 px and desktop, light and dark; screenshots under `docs/screenshots/setter-r2/stage3/`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. Two setters take the same slot at the same moment: exactly one succeeds, the other gets 409 `taken` with the winner's name.
2. A phone that was offline tries to place into a place someone has since filled: 409 `place_full`, nothing overwritten.
3. An owner account with no staff row opens the board and claims: it gets a staff row (admin) and its name shows on the board.
4. A setter released from the team (staff `removed_at` set) still shows by name on slots they hold, and an admin can release them.
5. A published wall stays on that day's board, marked live, and its slots can no longer be taken, moved or released from the board.

---

### Task 1: Claims in the worker

**Files:**
- Create: `apps/worker/migrations/0038_setter_claims.sql`, `apps/worker/src/setter/claims.ts`, `apps/worker/test/setter-claims.test.ts`
- Modify: `packages/shared/src/setter.ts`, `apps/worker/src/setter/access.ts`, `apps/worker/src/setter/dto.ts`, `apps/worker/src/setter/day.ts`, `apps/worker/src/setter/routes.ts`

**Interfaces — Produces:**
- Migration: `ALTER TABLE setter_climbs ADD COLUMN claimed_by text`, `claimed_at integer`, `stretch integer`, `pos integer`; `CREATE TABLE setter_stretches (set_id text NOT NULL REFERENCES setter_sets(id), n integer NOT NULL, staff_id text NOT NULL, claimed_at integer NOT NULL, PRIMARY KEY (set_id, n))`; a unique index on `setter_climbs (set_id, stretch, pos) WHERE stretch IS NOT NULL AND deleted_at IS NULL`.
- `requireStaff`: an `OWNER_EMAILS` account with no row at the gym gets one inserted (`role 'admin'`, `name` = the account's name, else the email's local part) and `staffId` is then never null for owners. `Staff.staffId` becomes `string`.
- `SetterClimbSchema` gains `claimedBy: z.string().nullable()`, `stretch: z.number().nullable()`, `pos: z.number().nullable()`; `CLIMB_COLS`/`toClimb` follow.
- `SetterDaySchema`: `me: z.string()` (the caller's staff id); each wall gains `stretches: z.array(z.object({ n: z.number(), staffId: z.string().nullable() }))` — always `ceil(slots / stretchSize)` entries, `staffId` null when open; day gains `names: z.record(z.string(), z.string())` (staff id → name for everyone in `staff` plus any removed staff who still hold something). `rev` = max of every day climb's `updated_at`, every stretch's `claimed_at`, and the count of climbs and stretches (so a delete moves it). `GET /gyms/:slug/day/:date?rev=N` answers 204 with no body when `rev` equals N.
- `daySlots` fills `staffId`, `stretch`, `pos` from the new columns.
- Routes in `claims.ts` (`claimRoutes`), all `requireStaff` + `requireVektRun`, all only on a `pending` set (else 409 `not_pending`), all returning the day (`loadDay`):
  - `POST /sets/:id/stretches/:n/claim` — `INSERT ... ON CONFLICT DO NOTHING`; 400 `no_such_stretch` when `n` ≥ the stretch count; 409 `taken` + `holder` when it changed nothing and the holder isn't the caller (idempotent for the holder).
  - `POST /sets/:id/stretches/:n/release` — holder or admin; releases its slots, then deletes the row.
  - `POST /climbs/:id/take` body `TakeSchema = z.object({ stretch: z.number().int().min(0), pos: z.number().int().min(0), tag: Tag.nullable().default(null) })` — the stretch must be the caller's (403 `not_your_stretch`), `pos` < the wall's stretch size (400), then one `UPDATE ... WHERE id = ? AND claimed_by IS NULL AND NOT EXISTS (a climb at that set/stretch/pos)`; on no change answer 409 `taken` (with `holder`) or 409 `place_full` according to what a follow-up read shows. Sets `claimed_by`, `claimed_at`, `stretch`, `pos`, `setter_ids_json = [staffId]`, `tags_json = [tag]` or `[]`, bumps `version` and `updated_at`.
  - `POST /climbs/:id/release` — holder or admin (403 `not_yours`).
  - `POST /climbs/:id/move` body `{ pos }` — holder only; swaps with the climb at `pos` in the same stretch if there is one (two updates in one batch; write a temporary pos to respect the unique index), else just moves.
  - `POST /climbs/:id/style` body `{ tag: Tag.nullable() }` — holder only; sets `tags_json` to `[tag]` or `[]`.

- [ ] **Step 1: Write failing tests** (two signed-in staff, `ana` and `ben`, plus an owner; a day planned through stage 2's `PUT`):
  - `claim a stretch, then the other is refused`: ana claims stretch 0 → day shows it hers; ben → 409 `taken`, `holder: 'ana'`; ana again → 200.
  - `take a slot into your stretch`: ana takes slot S at (0, 0) with tag `holds-crimp` → climb has `claimedBy` ana's staff id, `setterIds [that id]`, `tags ['holds-crimp']`, `stretch 0`, `pos 0`.
  - `two takes of one slot: one wins` (Review Focus 1): fire both requests with `Promise.all`; exactly one 200, one 409 `taken` naming the winner.
  - `a filled place is refused` (Review Focus 2): ana takes S1 at (0,0); ana takes S2 at (0,0) → 409 `place_full`; S2 still in the pool.
  - `not your stretch`: ben takes into ana's stretch → 403.
  - `release restores the slot as planned`: after take + style + a `PUT /climbs/:id` that set a pin and status 5, release → all the fields in Global Constraints are back; ben releasing ana's slot → 403 `not_yours`; an admin can.
  - `releasing a stretch releases its slots`.
  - `move swaps two places`.
  - `owner gets a staff row` (Review Focus 3): owner with no row claims → 200, `setter_staff` has an admin row for them, `names[me]` is set.
  - `a removed setter's name still shows` (Review Focus 4).
  - `rev and 204`: `GET ?rev=<current>` → 204; after a take the rev is larger; after a release it differs again.
  - `warnings come with the day`: ana places green V3 at (0,3), ben claims stretch 1 and places red V4 at (1,0), with a red/green clash → day `warnings` has `clash-neighbour` with both slot ids and both staff ids.
- [ ] **Step 2: Run** `npm test -w apps/worker -- setter-claims` → fails. **Step 3: Implement.** **Step 4:** all worker setter tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): claim a stretch, take slots, the day's rev`.

### Task 2: Round 1 routes respect claims; publish follows wall order

**Files:**
- Modify: `apps/worker/src/setter/climbs.ts`, `strip.ts`, `publish.ts`, `sets.ts`, `day.ts`, `packages/shared/src/setter.ts`
- Test: `apps/worker/test/setter-claim-guards.test.ts`

**Interfaces — Produces:**
- In a `pending` set: `PUT /climbs/:id` answers 409 `planned_in_day` when `colorId` or `grade` differs from the row; 403 `not_yours` when the slot is taken and the caller is neither holder nor admin; the saved `setter_ids_json` always contains the holder (added back if the body left them out). `POST /climbs/strip` and `DELETE /climbs/:id` answer 403 `not_yours` for a taken slot the caller doesn't hold (admins pass). Climbs in `current` and `past` sets keep round 1's behaviour exactly.
- `PUT /gyms/:slug/day/:date` (stage 2) now treats a slot as taken when `claimed_by IS NOT NULL` (replacing stage 2's stand-in rule), and removes pool slots only.
- `publishSet(env, setId, at, opts?: { finishedOnly?: boolean })`: climbs ordered by `stretch IS NULL, stretch, pos, created_at, id`; with `finishedOnly`, climbs with `status < 5` are soft-deleted (`deleted_at = at`) before publishing. `POST /sets/:id/publish` accepts body `{ finishedOnly?: boolean }` (no body = all). `SetterDay` walls whose set is `current` keep appearing on the date (already true from stage 2's read: confirm with a test); the claim routes refuse them with `not_pending`.

- [ ] **Step 1: Write failing tests:** each guard above, for a setter, the holder and an admin; a `current` set's climb still edits freely; `PUT day` lowering a count removes a pool slot and refuses a claimed one with the holder's name; publish order: three slots placed at (1,0), (0,1), (0,0) plus one pool slot come out with `spatial_index` 0,1,2 = (0,0),(0,1),(1,0) and the pool slot last; `finishedOnly` publishes only status ≥ 5 and the rest are gone from the set; after publish the day still lists the wall with `set.status 'current'` (Review Focus 5) and `take` on it is 409 `not_pending`.
- [ ] **Step 2–4:** fail, implement, all worker setter tests + typecheck pass (round 1's publish tests must still pass unchanged).
- [ ] **Step 5: Commit** `feat(setter): claims guard round 1's edits; publish in wall order`.

### Task 3: The board screen

**Files:**
- Create: `apps/web/src/setter/BoardScreen.tsx`, `apps/web/src/setter/board/WallBoard.tsx`, `board/PoolSheet.tsx`, `board/SlotChip.tsx`, `board/Hands.tsx`, `board/board.ts`, `board/board.test.ts`
- Modify: `apps/web/src/setter/routes.tsx` (route `/setter/$gym/day/$date`), `api.ts`, `GymScreen.tsx` (Today card → the board), `PlanScreen.tsx` (after save → the board), `SetterShell.tsx` (menu entry "Today's board"), `WallScreen.tsx` (the publish button asks "Publish all N" / "Publish the M finished" when a pending set has unfinished climbs)

**Interfaces:**
- Consumes: `SetterDay`, `checkDay`, `newWarnings`, `CheckSlot`, the claim routes.
- Produces in `board.ts` (pure, tested): `slotsOf(day): CheckSlot[]` (same mapping as the worker's `daySlots`), `poolOf(wall)`, `placed(wall, n): (SetterClimb | null)[]` (length = stretch size), `handsOf(day): { staffId, name, stretches: { wallName, n, grades: (number|null)[], full: boolean }[] }[]`, `wouldWarn(day, climbId, stretch, pos): Warning[]` (= `newWarnings(checkDay(now), checkDay(with the slot placed for me))`).
- `useSetterDay` gains polling: `refetchInterval: 4000`, `refetchIntervalInBackground: false`, sending `?rev=` and keeping the previous data on 204.

Screen per the spec's "The board on a phone" sketch and bullets: header (date, structure names, warning count, the plan's spread bars, "pool N left"); one section per wall that has a set on this date, in wall order; stretches scroll sideways, leftmost first, each a card titled "{n+1} · {holder or open}"; open stretch → Claim button; in my stretch each empty place is a `+` that opens `PoolSheet` (the wall's pool, sorted by grade, each slot showing the warnings `wouldWarn` returns, as a mark plus one line of text; tapping a slot shows twelve style chips — six holds, six movement, labelled without the prefix — and "Place without a style"; one tap places it); tapping my placed slot opens actions: move left, move right, change style, release, and "Finish" (links to round 1's climb screen for now; stage 4 replaces it); slot chip = colour swatch, grade, style mark if tagged, tick if status ≥ 5, warning mark if any warning names it; warnings list at the bottom, tap highlights its slots; hands row per setter ("Zach 2·4·6·8 ✓" when a full stretch has no hand warning). A wall whose set is `current` shows "Live" and is read-only. Errors: `taken` → "{holder} took that {colour} V{grade} a moment ago." and refetch; `place_full` → refetch silently; `not_your_stretch`/`not_yours` → plain line. Desktop: walls in columns, hands in a right-hand column. When the date has no sets: "Nothing is planned for {date}." with a "Plan this day" button.

- [ ] **Step 1: Write failing tests** for `placed`, `poolOf`, `handsOf` and `wouldWarn` (placing green V3 beside a neighbour's red V4 with a clash pair returns one `clash-neighbour`; placing into an empty board returns none).
- [ ] **Step 2–4:** fail, implement, web tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): the setting-day board`.

### Task 4: Two setters in a browser

**Files:** screenshots under `docs/screenshots/setter-r2/stage3/`; fixes to Task 3's files as found.

- [ ] **Step 1:** Local stack as in stage 1's report, a day planned for two Comp Wall walls (at least 10 slots each) with colours that will clash. Two staff accounts in two separate browser contexts (never open the climber map in them).
- [ ] **Step 2:** Setter A claims stretch 1 and places four slots, one with a style. Within one refresh (≤ 5 s) setter B's board shows them without a reload. B claims stretch 2 and places a slot that clashes with A's neighbour: both boards show the warning, naming both. B tries a slot A has just taken (drive it by having A take it while B's pool sheet is open): B sees the "took that" line. A releases a slot: it returns to both pools. Publish one wall from the wall screen with "Publish the finished": it shows Live on both boards.
- [ ] **Step 3:** 390 px and desktop, light and dark, console clean on both contexts. Screenshot each end state. Fix what the check finds and re-check.
- [ ] **Step 4: Commit** `test(setter): board click-through screenshots` (plus any fixes, each in its own commit).
