# Plan: Scout & Lock

Spec: `docs/superpowers/specs/2026-11-26-scout-and-lock-design.md` (binding). This plan only fixes the split and the names.

## Phase A: backend (lap 10)

**Files**
- `apps/worker/migrations/0012_scout_and_lock.sql`:
  - new table `climb_scouts` (`id`, `climb_id`, `user_id`, `ascent_id`, `grade_offset` INTEGER NULL with a CHECK for -1/0/1, `styles_json` TEXT default `'[]'`, `at`), UNIQUE `(climb_id, user_id)`
  - on `climbs`: add `consensus_grade` INTEGER NULL, `consensus_styles_json` TEXT NULL, `scout_locked_at` INTEGER NULL
  - mirror the changes in `apps/worker/src/db/schema.ts`
- `packages/shared/src/styles.ts`: the 30 style ids as one exported const, `STYLE_IDS`, moved or derived from `apps/web/src/profile/helix/model.ts`, so the worker can validate votes. The web helix imports it from there. Ids must stay identical.
- `packages/shared/src/scout.ts`, pure and unit-tested:
  - `SCOUT_CAP = 5`, `STYLE_LOCK_MIN = 3`, `TIMEOUT_DAYS = 14`, `MIN_SCOUTS_TO_LOCK = 3`, `SCOUT_XP = 15`, `ACCURATE_XP = 10`
  - `medianOffset(offsets: (number | null)[]): number`: skipped votes don't count. With an even count, take the lower middle.
  - `lockedStyles(votes: string[][], min = STYLE_LOCK_MIN): string[]`: 0–2 styles, ordered by vote count, then by id
  - `shouldLock({ scouts, firstScoutAt, setEnded, now }): boolean`
- `packages/shared/src/api.ts`: `ScoutVoteSchema` `{ gradeOffset: -1|0|1|null, styles: StyleId[] (max 2) }`. Its response returns:
  - `{ scoutNo, scoutsSoFar, locked, consensusGrade?, consensusStyles?, xp }`
  - `ClimbScoutDTO` on gym climbs: `{ scouts: number, cap: 5, lockedAt: number|null, consensusGrade: number|null, consensusStyles: string[], youScouted: boolean, canScout: boolean }`
- `apps/worker/src/routes/scout.ts`: `POST /api/climbs/:id/scout`.
  - Auth is required.
  - **400** if the vote fails validation.
  - **403 `not_eligible`** unless the user has a counting send on that climb (`counts_for_territory = 1`, not held).
  - **409 `already_scouted`** if the user has already scouted this climb.
  - **409 `window_full`** if the climb already has 5 scouts or is locked.
  - On success, insert the `climb_scouts` row and an `xp_ledger` row (`kind 'scout'`, `xp 15`, `ref_id` = the scout row id) in one batch.
  - If this was the 5th scout, lock in the same batch:
    - Set `consensus_grade` = setter's `grade_numeric` + `medianOffset`.
    - Set `consensus_styles_json` and `scout_locked_at`.
    - Give each scout whose offset equals the median a `scout_accurate` row worth +10.
  - Never return emails or birth years.
- **Timeout lock** in the existing `scheduled` handler (`apps/worker/src/index.ts`). For unlocked climbs with 3 or more scouts, lock when the first scout is more than 14 days old or the set has ended. Use the same lock function as the route.
- `GET /api/gyms/:slug` climbs carry `ClimbScoutDTO` (computed per viewer when signed in).
- Scoring is **unchanged**: it stays on the setter's grade.

**Tests (Vitest)**
- shared:
  - `medianOffset`: odd and even counts, with skips
  - `lockedStyles`: 3 of 5, ties, never more than 2
  - `shouldLock`: cap reached, timeout with 2 and with 3 scouts, set ended
- worker route tests, in the style of `apps/worker/test/log-route.test.ts`:
  - not eligible (no send, an outside-hours send, a held send)
  - first vote gives +15 XP
  - a repeat vote returns 409
  - the 5th vote locks the climb, with the median grade, the locked styles and the accurate scouts' +10
  - a 6th vote returns 409 `window_full`
  - a timeout lock with 3 scouts; no lock with 2
- Done means `npm test -w apps/worker`, `-w packages/shared` and `-w apps/web` are green, and `npx tsc --noEmit` passes for the worker, web and shared packages.

## Phase B: UI (next lap)
- The tick moment's scout step appears only when an accepted send is a counting one and `canScout` is true:
  - Grade: "Softer / As set / Harder". The setter grade stays hidden until the climber votes.
  - Styles: up to 2, with 6 likely styles shown first plus "More".
  - Both can be skipped. The result shows "+15 XP scout".
- Wall sheet row: "Scout: n of 5" while scouting is open. Once locked, it shows "Confirmed V3" or "Climbers say V4 (set V3)", plus the style tags.
- E2E coverage: log, scout, the sheet shows "Scout: 1 of 5", and a locked fixture shows "Confirmed".

## Phase C: helix
- A send lights the nodes for its climb's locked styles. Before a lock, the sender's own vote counts only toward their own helix.
