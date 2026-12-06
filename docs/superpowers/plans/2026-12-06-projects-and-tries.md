# Projects and Tries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Climbers mark climbs as projects, log tries with one tap from the wall sheet, and see "Sent on the 6th try" on the tick moment, the Projects screen and the sessions data.

**Architecture:** Two new D1 tables (`climb_tries`, `projects`) plus `ascents.tries_before`. Four small worker routes under `/api/climbs/:id/*` and `/api/me/*`; `POST /api/log` freezes the try count on the ascent. Web: a `apps/web/src/projects/` folder (hooks, the picked-row strip, the screen, the You entry), small edits to `WallSheet.tsx`, the tick moment and the log queue's `wire()`.

**Tech Stack:** Hono on Cloudflare Workers, D1 (SQLite), Zod in `@vekt/shared`, React 19 + TanStack Router/Query, Tailwind, vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-projects-and-tries-design.md`

## Global Constraints

- Tries never change XP or territory. Only the flash rule touches scoring: a send with `tries > 0` is never a flash (client stops offering it; server forces `is_flash = 0`).
- Everything is private: `/api/me/*` and the climb routes answer only the signed-in player, with `Cache-Control: private, no-store`. Nothing in the gym payload.
- "Off the wall" = `sets.status = 'archived' OR climbs.removed_at IS NOT NULL` (same test as `routes/sent.ts`).
- Copy states facts: "Sent on the 6th try", "Flash · first try", "5 tries", "1 try", "Not tried", "Project". No exclamation marks.
- Don't edit: `apps/web/src/styles/tokens.css`, `apps/web/src/design/*`, `apps/web/src/screens/Profile.tsx`, `apps/web/src/profile/*`, `apps/web/src/sessions/*`.
- Strava pass: plain rows with hairlines, 8 px `bg-tile` band between sections, Chivo ≤600, indigo only on yours/active, pill buttons (`vekt-chip`), Remix Line icons if available else existing `VektGlyph`.
- Migrations are local only (`npm run db:migrate:local -w apps/worker`), never `--remote`.
- After any test run: `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.

## Review Focus

1. A double-tapped − at zero tries: count stays 0, never negative (Task 2 test `minus never goes below zero`).
2. + Try on a climb already sent: 409 `sent`, count unchanged (Task 2 test).
3. A replayed log (same clientId) still returns `sentOnTry` (Task 3 test `replay keeps sentOnTry`).
4. A project whose set gets archived disappears from `/api/me/projects` and `/api/me/climbs` (Task 2 test).
5. An old queued send with no `tries` field still posts and stores the server's own sum (Task 3 test `missing tries uses server sum`).

---

### Task 1: Schema, migration, shared types

**Files:**
- Create: `apps/worker/migrations/0028_projects_and_tries.sql`
- Modify: `packages/shared/src/api.ts`, `apps/worker/src/purge.ts` (`OWN_TABLES` += `'climb_tries', 'projects'`), `apps/worker/src/routes/export.ts` (two more queries → `tries`, `projects` keys)
- Test: `packages/shared/src/api.test.ts`, `apps/worker/test/purge.test.ts`, `apps/worker/test/export-route.test.ts`

**Interfaces — Produces (all exported from `@vekt/shared`):**
- `LogSendSchema` gains `tries: z.number().int().min(0).max(999).optional()`.
- `LogResponseSchema.accepted[]` gains `sentOnTry: z.number().int().min(1).nullable().optional()`.
- `SessionClimbSchema` gains `sentOnTry: z.number().int().min(1).nullable().optional()`; `SessionSchema` gains `tries: z.number().int().min(0).optional()`.
- `TriesBodySchema = z.object({ delta: z.union([z.literal(1), z.literal(-1)]) })`; `TriesResponse = { tries: number }`.
- `ProjectBodySchema = z.object({ on: z.boolean() })`.
- `MyClimbsSchema = z.object({ climbs: z.record(z.string(), z.object({ tries: z.number().int(), project: z.boolean() })) })`, type `MyClimbs`.
- `ProjectRowSchema = z.object({ climbId, gym: GymSlug, wallId, wall: string /* pieceName */, grade: string, hold: string /* holdName */, holdColor: string, setStartedAt: number|null, tries: number, sentOnTry: number|null, sentAt: number|null, createdAt: number })`; `ProjectsSchema = z.object({ open: z.array(ProjectRowSchema), sent: z.array(ProjectRowSchema), tries: z.number().int() })`; types `ProjectRow`, `Projects`.
- SQL: `climb_tries(user_id TEXT NOT NULL, climb_id TEXT NOT NULL, gym_id TEXT NOT NULL, day TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id, climb_id, day))` + index `(user_id, gym_id, day)`; `projects(user_id TEXT NOT NULL, climb_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id, climb_id))`; `ALTER TABLE ascents ADD COLUMN tries_before INTEGER`.

- [ ] Step 1: tests — `LogSendSchema` accepts a send without `tries` and with `tries: 5`, rejects `-1`; `TriesBodySchema` rejects `delta: 2`; purge test asserts both tables emptied for the purged player; export test asserts `tries` and `projects` arrays present.
- [ ] Step 2: run `npm test -w packages/shared` and `npm test -w apps/worker -- purge export` → FAIL.
- [ ] Step 3: implement the migration, schemas, purge and export entries.
- [ ] Step 4: same commands → PASS; `npm run typecheck` at root → clean.
- [ ] Step 5: commit `feat(projects): tables, shared schemas, purge and export`.

### Task 2: Worker routes for tries, projects and per-climb state

**Files:**
- Create: `apps/worker/src/routes/projects.ts` (exports `climbProjectRoutes` mounted at `/api/climbs`, `meProjectRoutes` mounted at `/api/me`), `apps/worker/src/projects.ts` (exports `triesBefore(db, userId, climbId): Promise<number>` = `SUM(tries)` over `climb_tries`)
- Modify: `apps/worker/src/index.ts` (two `app.route` lines beside `tagRoutes` / `tagsRoutes`)
- Test: `apps/worker/test/projects-route.test.ts` (copy the `player`/`climb`/`send` helpers from `sent-route.test.ts`)

**Interfaces — Produces:** `POST /api/climbs/:id/tries`, `PUT /api/climbs/:id/project`, `GET /api/me/climbs?gym=`, `GET /api/me/projects`; `triesBefore`.

Behaviour:
- `POST tries`: `requirePlayer`, `refuseIfSuspended`; 404 `climb_not_found` if the climb isn't on a live set; 409 `sent` if the player has any ascent on it; day = gym-local day of now (use `localDay` from `../visits` with the gym timezone, gym via climb → set → wall → gym). +1 upserts today's row. −1 decrements the newest row with `tries > 0` (today first, else latest day); if total is 0 it's a no-op. Returns `{ tries: total }`.
- `PUT project`: 404 for unknown climb; `on: true` → `INSERT OR IGNORE`; `false` → delete. `{ ok: true }`.
- `GET /me/climbs?gym=`: 404 unknown gym (`isGymSlug`); only live climbs at that gym; a climb appears if it has tries > 0 and no ascent by the player, or a project row. Sent climbs report `tries: 0`.
- `GET /me/projects`: projects joined to live climbs only (any gym). `sentAt` = earliest ascent's `logged_at`; `sentOnTry` = that ascent's `tries_before + 1`, or `1` if it was a flash and `tries_before` is null, else null. Open = not sent, ordered by `created_at` desc; sent ordered by `sentAt` desc. Top-level `tries` = sum of `tries` over open projects.

- [ ] Step 1: tests (names): `signed out is 401`; `plus adds a try and returns the total`; `minus never goes below zero`; `tries on a sent climb is 409 and unchanged`; `tries on another day add up`; `project on and off`; `me/climbs lists tries and projects, yours only, live only`; `me/projects splits open and sent with sentOnTry 6`; `a project on an archived set or removed climb is dropped`; `cache-control is private, no-store`.
- [ ] Step 2: `npm test -w apps/worker -- projects-route` → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: → PASS.
- [ ] Step 5: commit `feat(projects): tries, project and list routes`.

### Task 3: Freeze the try count on the send; sessions data

**Files:**
- Modify: `apps/worker/src/routes/log.ts`, `apps/worker/src/routes/sessions.ts`
- Test: `apps/worker/test/log.test.ts` (new `describe('tries')`), `apps/worker/test/sessions-route.test.ts`

**Interfaces — Consumes:** `triesBefore` (Task 2). **Produces:** `LogAccepted.sentOnTry`, `SessionClimb.sentOnTry`, `PlayerSession.tries`.

- log.ts: for a fresh non-repeat send, `tries = max(s.tries ?? 0, await triesBefore(db, userId, climb.id))`; if `tries > 0` the inserted `is_flash` is 0 and the ledger's `isFlash` false; insert `tries_before = tries` (add the column to the INSERT). Repeats store null. `sentOnTry` = `tries_before + 1` when not null, `1` when flash, else null; add `tries_before` to `StoredRow`'s SELECT so `resultOf` returns it on replay too.
- sessions.ts: select `a.tries_before`, `a.is_repeat`; climb `sentOnTry` by the same rule (null for repeats); session `tries` = `SUM(tries)` from `climb_tries` for that `(gym_id, day)` (one query per window, grouped by gym and day).

- [ ] Step 1: tests: `a send after 5 tries stores tries_before 5 and returns sentOnTry 6`; `tries force a marked flash to a plain send`; `a flash with no tries returns sentOnTry 1`; `missing tries uses server sum`; `replay keeps sentOnTry`; sessions: `climb carries sentOnTry and the session its day's tries`.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: `npm test -w apps/worker` all PASS.
- [ ] Step 5: commit `feat(projects): try count frozen on the send, sessions data`.

### Task 4: Web data — hooks and the log queue

**Files:**
- Create: `apps/web/src/projects/useClimbState.ts`, `apps/web/src/projects/useProjects.ts`, `apps/web/src/projects/copy.ts`, `apps/web/src/projects/copy.test.ts`
- Modify: `apps/web/src/log/queue.ts` (`wire()` passes `tries` when defined), `apps/web/src/log/queue.test.ts`

**Interfaces — Produces:**
- `useClimbState(gym: GymSlug, enabled: boolean)` → query `['my-climbs', gym]` of `MyClimbs`; `useTry(gym)` mutation `(climbId, delta) => TriesResponse` with optimistic update of that cache and rollback on error; `useProjectToggle(gym)` mutation `(climbId, on)` optimistic, also invalidates `['projects']`.
- `useProjects(enabled)` → query `['projects']` of `Projects`.
- `copy.ts`: `triesText(n: number): string` ("Not tried", "1 try", "5 tries"); `sentOnTryText(n: number | null, flash: boolean): string | null` ("Flash · first try" when flash or n===1 with flash, "Sent on the 6th try", null when unknown) — use `ordinal` from `log/TickRows`; `rowMeta(state?: {tries:number; project:boolean}): string | null` ("Project · 5 tries", "5 tries", "Project", null).

- [ ] Step 1: tests for the three copy functions with the exact strings above, and `wire keeps tries and drops it when absent`.
- [ ] Step 2: `npm test -w apps/web -- copy queue` FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: commit `feat(projects): web hooks, copy, tries on the wire`.

### Task 5: Wall sheet — the picked-row strip, flash rule, log carries tries

**Files:**
- Create: `apps/web/src/projects/TryStrip.tsx` (`TryStrip({ climbId, name, tries, project, onTry, onUndo, onProject })`)
- Modify: `apps/web/src/map/WallSheet.tsx`

- Under a picked row (`picked === c.id`) and signed in with a complete profile and the climb not sent (`done` and `/api/me/sent` via `useSent`): render `TryStrip`: `+ Try` pill (`data-try`), count text (`data-tries`, `triesText`), `Undo` text button (`data-try-undo`, hidden at 0), Project pill on the right (`data-project`, `aria-pressed`, filled accent text when on), and once any project exists a `Projects` link to `/projects` (`data-projects-link`).
- Row meta line: append `rowMeta(state)` as `data-climb-project-meta` (Project word in `text-yours`).
- Flash rule: when `tries > 0` the chip cycles idle→sent→idle (local `next` fn in WallSheet, not `design/sendState`), the Flash toggle doesn't render, and `onLog` sends `isFlash: false`.
- `onLog`: each pick carries `tries` from state; passed into the queued send and into `onLogged` as `scoutables[].tries` and `.project`.
- Footer hint: "Tap what you sent. A climb you've tried can't be flashed." when any shown climb has tries, else the existing line.
- After `log` resolves, invalidate `['my-climbs', slug]` and `['projects']`.

- [ ] Step 1: browser check later (Task 7); unit-test nothing here beyond typecheck.
- [ ] Step 2: `npm run typecheck` clean; commit `feat(projects): try and project on the wall sheet`.

### Task 6: Tick moment fact, Projects screen, route, You entry

**Files:**
- Create: `apps/web/src/projects/ProjectsScreen.tsx`, `apps/web/src/projects/ProjectsEntry.tsx`
- Modify: `apps/web/src/log/TickMoment.tsx` (`Scoutable` gains `tries?: number; project?: boolean`; after `SendsLine`, a `Row label="Tries"` per send with known `sentOnTry`, value `sentOnTryText`, aside "Project" when it was one; prefer the server's `accepted[].sentOnTry` by clientId once synced, else `tries + 1` / flash locally), `apps/web/src/router.tsx` (`/projects` route), `apps/web/src/router.tsx` `/` search gains `wall?: string` and `apps/web/src/screens/Map.tsx` opens that wall once loaded.
- ProjectsScreen per mockup: top bar with back, stats Open/Sent/Tries, `Open` section, 8 px band, `Sent` section, privacy note. Empty: "No projects yet. Tap a climb on the map, then Project." Signed out: sign-in line. Rows link to `/?wall=<wallId>` (and set the gym first if it differs, via `useGym().setGym`).
- ProjectsEntry: one row "Projects" with "N open" right, linking to `/projects`; null when signed out.

- [ ] Step 1: test `tick shows sentOnTry text` in an existing tickView-style pure helper if extracted (`tickTries(run, outcome)` in `projects/copy.ts`, tests: server value wins, local fallback, none when unknown).
- [ ] Step 2: FAIL → implement → PASS; typecheck clean.
- [ ] Step 3: commit `feat(projects): tick fact, Projects screen and entry`.

### Task 7: Verify like a climber, docs, PR

- [ ] Local worker on a copy of a seeded D1 with preview sign-in; web dev pointed at it.
- [ ] At 390 px and desktop, light and dark: open a wall, pick a climb, + Try ×5, Undo once, + Try, Project on; see row meta; Log it; tick shows "Sent on the 6th try"; /projects shows it under Sent; another project under Open. Console clean. Screenshots.
- [ ] `npm test` (root) and `npm run typecheck` pass; restore `docs/screenshots` and the e2e fixture.
- [ ] Update `docs/STATUS.md` (In progress row + Next items), push branch, open PR listing the two asks for the Progress session.
