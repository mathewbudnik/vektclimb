# K3 Climb Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every climb has its own page, `/climb/$id`, showing what a climber needs before and after trying it (grade, colour, wall, set date, setter, tags, crowd grade, who sent it) with Log, + Try, Project and Report this climb; wall-sheet rows open it.

**Architecture:** One worker read route, `GET /api/climbs/:id`, returns a zod-checked `ClimbPageSchema` built from tables that already exist (climbs, sets, walls, ascents, setter climb data, scout votes, tags). The web page reuses the existing log queue (offline-first) and the wall sheet's row actions. Report this climb adds a `climb` report target to the existing reports flow.

**Tech Stack:** Hono + D1 (worker), zod (shared), React 19 + TanStack Router/Query + Tailwind (web), vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §3.6 (climb page) and §11 row K3.

## Global Constraints

- The climb page is a core screen and is game-free in every case (owner, 2026-12-09: territory, XP, divisions and crowns live in a separate opt-in mini game). No XP, territory, holder, bounty, scout or "FA open" content, whether the game is on or off.
- Hidden grades and setter names follow the gym's climber view (`apps/worker/src/setter/climberView.ts`, `gradesHidden`, `hideSetters`): a hidden grade reads "V?" and a hidden setter is omitted, server-side, never just hidden in the web.
- Recent senders respect the feed's audience rules (`apps/worker/src/feed/audience.ts`, `blockedWith`, held or hidden names, private sessions): a climber who could not appear in the viewer's feed does not appear here; they still count in the send total.
- Read-only on setter data. Do not edit `apps/web/src/setter/` or setter worker routes; read setter tables from a new climber-side query.
- Copy states facts (DESIGN.md); Remix Line icons; one indigo accent only on what's yours.
- Offline: an opened climb page works from the cached gym payload when the network is gone (grade, colour, wall, actions); the extra details show when online.
- Tests: `npx vitest run --root apps/web --maxWorkers=2`, `npx vitest run --root apps/worker --maxWorkers=2`, `npm run typecheck` pass. Restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` after test runs.

## Review Focus

1. A climb in its hidden-grade window: the page shows "V?" and the API response carries no numeric grade.
2. A gym with `hideSetters`: no setter name in the response or on the page.
3. A sender who blocked the viewer, or with a hidden name outside the viewer's crew: counted, not listed.
4. Offline with a cached gym: the page opens from a wall-sheet tap and Log queues a send.
5. An unknown or retired climb id: a plain "This climb is no longer on the wall" state, not a crash.

---

### Task 1: The climb read route

**Files:**
- Create: `apps/worker/src/routes/climb.ts`, `apps/worker/test/climb-route.test.ts`
- Modify: `packages/shared/src/api.ts` (`ClimbPageSchema`), `apps/worker/src/index.ts` (mount at `/api/climbs`)

**Interfaces:**
- Produces: `GET /api/climbs/:id` → `ClimbPage`:
  `{ id, gymSlug, wallId, wallName, grade: string, gradeNumeric: number | null, holdColor, holdColor2, setDate: number | null, setters: string[], setterTags: string[], climberTags: { tag: string, count: number }[], crowdGrade: number | null, sends: number, recentSenders: { id: string, name: string, at: number, flash: boolean }[] (max 10, newest first), youSent: boolean, youProject: boolean, live: boolean }`.
  Signed out: `youSent` and `youProject` false, `recentSenders` empty. `live` false for a retired climb (still 200, so old links work); 404 for an unknown id.

- [ ] **Step 1: Write the failing tests** in `climb-route.test.ts`: basic fields for a seeded climb; hidden-grade window gives `grade: 'V?'`, `gradeNumeric: null`; `hideSetters` gives `setters: []`; a blocked sender is counted in `sends` but not in `recentSenders`; a game-off send (`reason='game_off'`) counts as a send; signed out has empty `recentSenders`; unknown id 404; retired climb `live: false`.
- [ ] **Step 2: Run them and see them fail**
- [ ] **Step 3: Implement** — sends count uses `(counts_for_territory = 1 OR reason = 'game_off')` and non-repeat rows; crowd grade from the scout consensus already on the climb; set date from the climb's set; setters and setter tags from the setter tables joined to the live climb (read only); climber tags from the existing tags data (see `routes/tags.ts`).
- [ ] **Step 4: Run the worker suite and the typecheck**
- [ ] **Step 5: Commit** — `feat(climb): GET /api/climbs/:id for the climb page (K3)`

### Task 2: The climb page and the way in

**Files:**
- Create: `apps/web/src/climb/ClimbScreen.tsx`, `apps/web/src/climb/useClimbPage.ts`, `apps/web/src/climb/ClimbScreen.test.tsx`
- Modify: `apps/web/src/router.tsx` (route `/climb/$id`), `apps/web/src/map/WallSheet.tsx` (tapping a row's name/colour area opens the page; the Log/Flash buttons keep working in place)

**Interfaces:**
- Consumes: `ClimbPage` from Task 1; the cached `['gym', slug]` payload for the offline fallback; the existing log queue (`apps/web/src/log/useLogQueue.tsx`), try queue and project toggle used by the wall sheet.

- [ ] **Step 1: Write the failing tests**: renders grade, colour dot, wall name, "Set 5 Nov", setter line (absent when `setters` empty), tags, "Crowd grade V4" (absent when null), "12 sends" and up to 10 sender rows; signed out shows "Sign in to log" instead of actions; offline fallback renders from a gym-payload climb with the details area reading "Details show when you're online"; retired climb shows "This climb is no longer on the wall" and no actions.
- [ ] **Step 2: Run them and see them fail**
- [ ] **Step 3: Implement** — phone-first single column; header with colour dot, grade, wall; facts block; actions row (Log send, Flash, + Try, Project) wired to the same queues as the wall sheet; senders list; a back control to the map with the wall open.
- [ ] **Step 4: Run the web suite and the typecheck**
- [ ] **Step 5: Commit** — `feat(climb): the climb page, opened from the wall sheet (K3)`

### Task 3: Report this climb

**Files:**
- Modify: `packages/shared/src/api.ts` (`REPORT_TARGETS` gains `'climb'`; add `CLIMB_REPORT_REASONS = ['loose_hold', 'broken_hold', 'safety', 'wrong_info', 'other']` used when `targetType === 'climb'`), `apps/worker/src/routes/reports.ts`, the admin reports screen if it switches on target type, `apps/web/src/climb/ClimbScreen.tsx`
- Test: extend the existing reports tests; `ClimbScreen.test.tsx`

- [ ] **Step 1: Write the failing tests**: posting a `climb` report with `loose_hold` and a note is stored and listed under `/api/reports/mine`; a `climb` report with a person-reason (`harassment`) is refused 400; the page's Report this climb sheet lists the five reasons in plain words ("Loose or spinning hold", "Broken hold", "Safety problem", "Wrong grade or colour", "Something else").
- [ ] **Step 2: Run them and see them fail**
- [ ] **Step 3: Implement** — check how reports are stored first; if the table has a CHECK constraint on target or reason, add a local migration (never run remote) and say so in the report.
- [ ] **Step 4: Run both suites and the typecheck**
- [ ] **Step 5: Browser check (controller)** at 390 px and desktop: open a wall, tap a climb, see the page, Log a send, open Report this climb, go back. Screenshots to `kaya-build/k3/`.
- [ ] **Step 6: Commit** — `feat(climb): report a climb's condition from its page (K3)`
