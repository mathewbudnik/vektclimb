# Setter round 4, Track W: swaps and changing your own pairs. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** one button swaps the grade (or the colour) of two climbs of the day, and "Change" gives your own climb a new colour and grade, with the other holder told and the checks re-run on the next board read.

**Architecture:** two new worker routes in `apps/worker/src/setter/swaps.ts` (own file; `climbs.ts` refuses colour and grade changes in a pending set and stays untouched). Both write in one `db.batch` guarded by each climb's version, using the `setter_guard` abort that `edit-many` uses, so a swap lands whole or not at all. The web side fills the `swaps/SwapButton` slot in `EntrySheet.tsx` with two pills, Swap and Change, each opening its own sheet.

**Tech Stack:** Cloudflare Workers + Hono + D1, Vite + React 19 + TanStack Query + Tailwind, zod in `packages/shared`, Vitest.

**Spec:** round plan `docs/superpowers/plans/2026-12-07-setter-round4.md` ("Track W", Global Constraints, Review Focus item 1); owner's notes 5, 7, 10 in `docs/superpowers/specs/2026-12-07-setter-round4-notes.md`.

## Global Constraints

- Base: `claude/setter-r4-checks-7ff73f` (track K on Step 0). Branch: `claude/setter-r4-swaps-821955`.
- Migration: none.
- Must not touch: `apps/worker/src/setter/climbs.ts`, `claims.ts`, `apps/web/src/setter/EntrySheet.tsx` (slot only), `apps/web/src/setter/board/*`, `packages/shared/src/setterChecks.ts`.
- Allowed shared edits: one export line in `packages/shared/src/index.ts`; one route line in `apps/worker/src/setter/routes.ts`; `apps/web/src/setter/seams.test.tsx` loses its SwapButton line.
- Words (owner, 2026-12-08): no directing language ("due", "overdue", "must", "needs to"). Facts, short. Icons and colour carry most of it. "I also don't want a ton of random text."
- Nothing blocks a pick: the only refusals are permission, a stale version, a current/past set, a retired or unknown colour.
- Commit locally only. No push, PR, merge, deploy, remote migration.
- Done = tests + three typechecks green; browser check at 390 px and desktop, light and dark, two contexts (Ana swaps grades with Ben; Ben sees the notice and the new grade); console clean; screenshots in `docs/screenshots/setter-r4/swaps/`.

## Decisions (where the round plan is silent)

- **Same day:** both climbs are in pending sets of one gym whose `set_date` falls on the same local day (gym timezone, `localDay` from `assignment.ts`). A climb in a current or past set: 409 `not_pending`. Different gyms: 400 `mixed_gyms`. Different days: 400 `different_day`. `a.id === b.id`: 400 `invalid`.
- **Partner may be a pool slot** (`claimed_by` null): swapping your orange V5 with the pool's purple V2 is how a setter re-plans in the hold room.
- **Who:** caller holds `a` or `b`, or is admin; else 403 `{ error: 'not_yours' }`.
- **Grade swap across a rope wall and a boulder wall:** 400 `mixed_kinds` (a V5 has no meaning on a rope wall). Colour swap across kinds is allowed.
- **Atomic:** batch = `INSERT INTO setter_guard (n) SELECT count(*)` of `[a,b]` rows not at their given version, or deleted, or stripped, or whose set is no longer `pending` (a climb that went live meanwhile is never swapped) (aborts the batch through the CHECK), `DELETE FROM setter_guard`, two `UPDATE ... SET <field> = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?`, then the notices. CHECK failure → 409 `{ error: 'stale' }`. A version mismatch seen at read time → 409 `stale` before writing.
- **Notices (kind `edited`, through `noticeInserts`, guarded on both climbs at version+1):** each holder other than the actor. Text:
  - grades: `"{who} swapped grades with your {colour} {old grade} on {wall}: it's now {new grade}"` (e.g. "Ben swapped grades with your orange V6 on Geo 20: it's now V5")
  - colours: `"{who} swapped colours with your {colour} {grade} on {wall}: it's now {new colour}"`
  - link: `boardLink(slug, date, wallId)`. No warning notices; checks re-run on the next day read.
- **Change pair:** `PUT /climbs/:id/pair`. Holder, or admin (a pool slot: admin only). Pending set only (409 `not_pending`). Colour must belong to the gym (400 `color_not_found`) and not be retired (400 `color_retired`). Grade within the wall kind's range: 0–`MAX_BOULDER_GRADE` on a boulder wall, `0..ROPE_GRADES.length-1` on a rope wall, else 400 `bad_grade`. The UPDATE is guarded on version, not deleted, not stripped and the set still pending → otherwise 409 `stale`. An admin changing someone's climb tells the holder: `"{who} changed your {old text} on {wall} to {new text}"`, kind `edited`.
- **Web, where Swap finds the day:** the slot gets `{ slug, climb }`. The cached `KEYS.day(slug, *)` whose walls hold `climb.setId` gives only the **date** (the slot only renders on the board, where that day is loaded); the sheets then subscribe with `useSetterDay(slug, date)` so partner versions stay fresh under the 4 s poll. No day found → the slot renders nothing.
- **Change from your own chip** means chip → entry sheet → the slot's Change button: `board/*` is off limits.
- **Icons:** setter screens use `RemixIcon` from `apps/web/src/design/remixIcons.tsx`, which has no swap or palette icon and is outside this track's files, so the two pills are text only, matching the Move/Release row above them.
- **Known limit:** a successful swap or change calls `onDone`, which closes the entry sheet without its unsaved-taps prompt. Fixing that is in `EntrySheet.tsx`; named in the report.
- **Swap sheet:** a two-way choice (Grade | Colour, default Grade), then the day's other climbs in pending sets, not stripped, with a colour (for Grade, only walls of the same kind): yours first, then by wall order, then stretch and place; pool slots last. A row whose swap would change nothing (same grade, or same colour) is left out. Each row: `GradeDot`, wall name, holder's name or "Pool". Tapping a row shows the result in the footer as two dots after the swap ("yours → ", "theirs → ") and a primary **Swap** button.
- **Change sheet:** the gym's colours as swatch chips, then grades (V0–V17 or the rope grades on a rope wall), the current pair preselected, primary **Save**.
- **Errors in both sheets:** 409 → "Someone changed one of these. Here's the latest." and the day is re-read; 403 → `notYoursLine(e)`; any other 400 → "That swap isn't possible." / "That colour isn't available." (`color_retired`); anything else → "That didn't save. Check your connection and try again."

## Review Focus

1. **Two setters change pairs at once** (round plan item 1): Ana swaps with Ben while Ben changes his own colour. One save 409s, the other lands whole; never half a swap. Test `swap refuses when either climb moved on` (W1) covers a moved version on `a` and on `b`, and asserts neither row changed.
2. **Swap with a pool slot:** a setter swaps their climb with an untaken one; nobody is told and it lands. Test `swaps with a pool slot and tells nobody` (W1).
3. **Admin swaps two other setters' climbs:** both holders are told, the admin is not. Test `an admin swapping two holders' climbs tells both` (W1).
4. **Grade swap between a rope wall and a boulder wall:** refused, nothing changes. Test `refuses a grade swap between a rope wall and a boulder wall` (W1).
5. **The sheet is open while the board polls and the partner's version moves:** the swap carries the version read with the day; it gets 409 and the sheet shows the latest. Covered by the 409 path in W3's browser check (second context edits first).

---

### Task 1: W1, swap route

**Files:**
- Create: `packages/shared/src/setterSwaps.ts`, `apps/worker/src/setter/swaps.ts`, `apps/worker/test/setter-swaps.test.ts`
- Modify: `packages/shared/src/index.ts` (one export line), `apps/worker/src/setter/routes.ts` (import + one `route` line)

**Interfaces:**
- Consumes: `climbWithGym`, `ClimbWithGym` (`climbs.ts`); `climbText`, `shortDay` (`claims.ts`); `noticeInserts`, `afterResponse`, `pushNotices`, `wallFacts`, `boardLink`, `type NoticeDraft` (`notify.ts`); `localDay` (`assignment.ts`); `wallRope` (`ropes.ts`); `body`, `fail`, `requireStaff`, `sessionEmail` (`access.ts`); `toClimb` (`dto.ts`); `gradeLabelOf` (shared).
- Produces:
  - shared: `SwapBodySchema`, `type SwapBody`, `ChangePairSchema`, `type ChangePair`, `SwapResultSchema = z.object({ a: SetterClimbSchema, b: SetterClimbSchema })`, `type SwapResult`.
  - worker: `export const swapRoutes: Hono<{ Bindings: Env }>` with `POST /climbs/swap` (this task) and `PUT /climbs/:id/pair` (W2). Register `/climbs/swap` before any `/climbs/:id` POST pattern matters; it is POST and `climbs.ts` has no `POST /climbs/:id`, but mount `swapRoutes` before `climbRoutes` anyway.

- [ ] **Step 1: write the failing tests** in `setter-swaps.test.ts`, set up like `setter-notify-events.test.ts` (owner adopts SST, plan on w1 with green and orange colours, `ana` and `ben` as setters, each claims a stretch and takes a slot):
  - `swaps grades between two setters' climbs`: ana's green V3 and ben's orange V5 → 200; body `a.grade === 5`, `b.grade === 3`; colours unchanged; both versions +1; `claimedBy`, `stretch`, `pos` unchanged.
  - `swaps colours`: `what: 'colour'` swaps `colorId` only.
  - `swap refuses when either climb moved on`: read both versions; bump `b`'s version in the db (`update setter_climbs set version = version + 1`); send the versions read before the bump → 409 `{ error: 'stale' }`, and both rows' grade and colour are as before. Same again bumping `a`.
  - `a setter who holds neither gets 403`: a third setter → 403 `not_yours`, nothing changed.
  - `the other holder gets an edited notice; the swapper does not`: ben has one notice, kind `edited`, text `ana swapped grades with your orange V5 on <wall>: it's now V3`, link `/setter/sst/day/2026-11-18#wall-w1`; ana has none.
  - `refuses climbs from a current set`: a climb in a current set → 409 `not_pending`.
  - `swaps with a pool slot and tells nobody`, `an admin swapping two holders' climbs tells both`, `refuses a grade swap between a rope wall and a boulder wall` (Review Focus 2–4).
- [ ] **Step 2:** `npx vitest run apps/worker/test/setter-swaps.test.ts` from `apps/worker` → FAIL (404 route).
- [ ] **Step 3:** shared schemas in `setterSwaps.ts` exactly as the round plan's Interfaces (plus `SwapResultSchema`), export line in `index.ts`; `swaps.ts` with the swap route following the Decisions above; mount in `routes.ts`.
- [ ] **Step 4:** the test file passes; `npm run typecheck -w apps/worker` clean.
- [ ] **Step 5:** commit `feat(setter): swap grades or colours between two climbs of the day (round 4, W1)`.

### Task 2: W2, change-pair route

**Files:**
- Modify: `apps/worker/src/setter/swaps.ts`, `apps/worker/test/setter-swaps.test.ts`

**Interfaces:**
- Consumes: W1's `ChangePairSchema`, `swapRoutes`.
- Produces: `PUT /climbs/:id/pair` → 200 `SetterClimb` | 409 `stale` / `not_pending` | 403 `not_yours` | 400 `color_not_found` / `color_retired`.

- [ ] **Step 1: failing tests:**
  - `holder changes colour and grade of their own climb`: ana's green V3 → orange V2; 200, body `colorId` orange, `grade` 2, version +1; stretch and pos unchanged.
  - `the day's plan counts follow`: after the change, `GET /gyms/sst/day/2026-11-18` → w1's set climbs grouped by colour and grade: green V3 one fewer, orange V2 one more; total unchanged.
  - `a retired colour can't be chosen`: retire a colour (set `retired_at` in the db) → 400 `color_retired`; climb unchanged.
  - `a grade outside the wall's range is refused`: grade 18 on a boulder wall → 400 `bad_grade`.
  - Review Focus 1, both orders: `ben's change lands and ana's swap from before it gets 409` (ben `PUT /pair` on his climb, then ana's swap with versions read before → 409; ben's new pair intact, ana's climb untouched) and `ana's swap lands and ben's change from before it gets 409` (both swapped values intact).
  - also: stale version → 409 `stale`; ben changing ana's climb → 403; admin changing ana's climb → 200 and ana gets an `edited` notice `"<admin> changed your green V3 on <wall> to orange V2"`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement the route in `swaps.ts` per Decisions.
- [ ] **Step 4:** tests pass; worker typecheck clean.
- [ ] **Step 5:** commit `feat(setter): change your own climb's colour and grade (round 4, W2)`.

### Task 3: W3, screens

**Files:**
- Create: `apps/web/src/setter/apiSwaps.ts`, `apps/web/src/setter/swaps/swaps.ts`, `swaps/SwapSheet.tsx`, `swaps/ChangePairSheet.tsx`, `swaps/swaps.test.ts`
- Modify: `apps/web/src/setter/swaps/SwapButton.tsx` (fill the stub), `apps/web/src/setter/seams.test.tsx` (drop the SwapButton line and import)

**Interfaces:**
- Consumes: W1/W2 routes and shared schemas; `KEYS`, `call`, `SetterError`, `useRefreshSetter`, `useSetterGym`, `wallLabel` (`api.ts`); `notYoursLine` (`wallList.ts`); `GradeDot`, `Swatch` (`Swatch.tsx`); `gradeLabel`, `GRADES` (`grades.ts`); `ROPE_GRADES` (shared); `useSetterRopes`/`kindOf` (`apiRopes.ts`); `Sheet`; `pill`; `primary`.
- Produces:
  - `apiSwaps.ts`: `swapClimbs(b: SwapBody): Promise<SwapResult>`, `changePair(id: string, b: ChangePair): Promise<SetterClimb>`.
  - `swaps/swaps.ts`: `dateOfSet(days: SetterDay[], setId: string): string | undefined`; `swapPartners(day: SetterDay, climb: SetterClimb, what: 'grade' | 'colour', kindOf: (wallId: string) => WallKind): SetterClimb[]` (order and filters per Decisions).

- [ ] **Step 1: failing tests** in `swaps/swaps.test.ts`:
  - `dateOfSet finds the date of the day holding the set`, returns undefined otherwise.
  - `partners list yours first, then by wall order, stretch and place, pool last`.
  - `partners leave out the climb itself, stripped climbs, climbs with no colour, current sets, and ones with the same grade` (for `'grade'`) / same colour (for `'colour'`).
  - `grade partners leave out walls of the other kind` (`swapPartners` takes a `kindOf: (wallId) => WallKind`).
  - `SwapButton renders Swap and Change when the day is cached` and `renders nothing without the day` (static render with a `QueryClient` seeded via `setQueryData(KEYS.day('sst', d), day)`).
- [ ] **Step 2:** run `npx vitest run src/setter/swaps` in `apps/web` → FAIL.
- [ ] **Step 3:** implement per Decisions. SwapButton: one row, text-only `pill flex-1` buttons "Swap" and "Change", each opening its sheet; on success `onDone()` after `refresh()`.
- [ ] **Step 4:** web tests and `npm run typecheck -w apps/web` clean; full `npm test --workspaces --if-present` and the three typechecks green. Restore `docs/screenshots/` (other than `setter-r4/swaps/`) and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --`.
- [ ] **Step 5:** browser check on own ports (worker 8893, web 5293 on a `swaps.localhost` host with the worker's `AUTH_URL` set to it, `--persist-to .wrangler-state/swaps`): two contexts (Playwright with two browser contexts, as track K did for 390 px; the built-in pane shares one cookie jar), Ana swaps grades with Ben; Ben sees the bell notice and the new grade on his chip; Change on Ana's own climb; 390 px and desktop, light and dark; console clean. Screenshots to `docs/screenshots/setter-r4/swaps/`.
- [ ] **Step 6:** commit `feat(setter): Swap and Change sheets from your climb (round 4, W3)`, then a docs commit ticking W in the round plan.
