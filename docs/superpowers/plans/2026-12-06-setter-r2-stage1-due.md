# Setter round 2, stage 1: What's due — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The setter app opens on a list of every wall ordered by how far past its own rotation it is, with today's setting day on top, and admins can set each wall's rotation.

**Architecture:** A new `setter_walls` table holds per-wall settings and falls back to the gym's `stale_weeks`. A new worker module `apps/worker/src/setter/due.ts` serves the list and the settings write. `GymScreen.tsx` is rebuilt on the new read; nothing else in round 1 changes.

**Tech Stack:** Hono, D1 raw SQL, zod in `@vekt/shared`, vitest with `apps/worker/test/setter-fixture.ts`; React 19, TanStack Router and Query, Tailwind with VEKT tokens.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Words, Goals 1, Data, Worker API `due` and `settings`, Screens "What's due").

## Global Constraints

- Local only: no deploy, no push, no remote migration, no Plastic reads or writes.
- Don't edit climber screens or files outside `apps/worker/src/setter/`, `apps/worker/test/setter-*`, `apps/worker/migrations/`, `apps/web/src/setter/`, `packages/shared/src/setter.ts`.
- Migration file: `apps/worker/migrations/0036_setter_walls.sql` (0035 is round 1's; if 0036 exists, take the next free number and say so).
- `rotation_weeks`: null = the gym's `stale_weeks`; 0 = no rotation (never over, listed last).
- Wall names are shown the way `GymScreen.tsx` shows them today.
- UI copy is plain and specific: "9 days over", "12 days left", "Nothing up", "No rotation". No generic one-liners.
- VEKT look: `bg`/`fg`/`fg-muted`/`hair` tokens, indigo for the one primary action, pill buttons, Chivo ≤600. Works at 390 px and desktop, light and dark.
- Test runs that rewrite `docs/screenshots/` or `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. A wall with no current set (stripped, or never set): listed first as "Nothing up", not as a crash or "NaN days".
2. A gym still run by Plastic (`run_by_vekt = 0`): the list works from the game's live sets, as `gym.ts`'s `PLASTIC_WALLS` does.
3. A wall with `rotation_weeks = 0`: never counted in `over`, sorted last.
4. A setter (not admin) calling `PUT /walls/:id/settings` gets 403 `admin_only`.
5. Days are counted in the gym's time zone: a set put up at 23:30 local yesterday is 1 day old today (use `localDay` from `assignment.ts`).

---

### Task 1: Table, shared shapes, the due read and the settings write

**Files:**
- Create: `apps/worker/migrations/0036_setter_walls.sql`, `apps/worker/src/setter/due.ts`, `apps/worker/test/setter-due.test.ts`
- Modify: `packages/shared/src/setter.ts`, `apps/worker/src/setter/routes.ts`

**Interfaces:**
- Consumes: `gymOf`, `requireStaff`, `fail`, `body` from `access.ts`; `wallOf` from `wall.ts`; `localDay` from `assignment.ts`; `setterFixture`, `owner` from `test/setter-fixture.ts`.
- Produces (in `packages/shared/src/setter.ts`):

```ts
export const WallSettingsSchema = z.object({
  rotationWeeks: z.number().int().min(0).max(520).nullable(),
  stretchSize: z.number().int().min(1).max(12),
});
export const SetterDueSchema = z.object({
  today: z.string(),                       // YYYY-MM-DD in the gym's zone
  over: z.number(),                        // walls past their rotation
  day: z.object({
    date: z.string(),
    walls: z.array(z.object({ id: z.string(), name: z.string(), slots: z.number(), done: z.number(), setters: z.array(z.string()) })),
  }).nullable(),                           // pending or current sets whose set_date is today; null when none
  walls: z.array(z.object({
    id: z.string(), name: z.string(),
    setDate: z.number().nullable(),        // current set's date, ms
    ageDays: z.number().nullable(),
    rotationWeeks: z.number(),             // resolved: wall's, else gym's
    ownRotation: z.number().nullable(),    // setter_walls.rotation_weeks as stored
    stretchSize: z.number(),
    daysLeft: z.number().nullable(),       // negative = over; null when nothing is up or rotation is 0
    climbs: z.number(),
    pendingDate: z.number().nullable(),
  })),
});
export type SetterDue = z.infer<typeof SetterDueSchema>;
```

- Produces (worker): `dueRoutes` (Hono) with `GET /gyms/:slug/due` and `PUT /walls/:id/settings`; `wallSettings(db, wallId): Promise<{ rotationWeeks: number | null; stretchSize: number }>` exported from `due.ts` for later stages.

Table:

```sql
CREATE TABLE `setter_walls` (
	`wall_id` text PRIMARY KEY NOT NULL REFERENCES `walls`(`id`),
	`rotation_weeks` integer,
	`stretch_size` integer DEFAULT 4 NOT NULL,
	`grade_targets_json` text
);
```

Order of `walls` in the response: nothing up first (wall order), then `daysLeft` ascending, then no-rotation walls (wall order). `done` in `day.walls` counts climbs with status ≥ 5; `slots` counts climbs not stripped or deleted; `setters` are the names of staff in those climbs' `setter_ids_json`, each once.

- [ ] **Step 1: Write failing tests** in `setter-due.test.ts`:
  - `lists walls most overdue first`: SST adopted, wall A's current set dated 70 days ago, wall B's 10 days ago, gym `stale_weeks` 8 → `walls[0].id` is A, `walls[0].daysLeft === -14`, `walls[1].daysLeft === 46`, `over === 1`.
  - `a wall's own rotation wins`: `PUT /walls/A/settings {rotationWeeks: 12, stretchSize: 4}` as owner → 200; due then gives A `rotationWeeks 12`, `ownRotation 12`, `daysLeft 14`, `over 0`.
  - `no rotation is never over and sorts last`: A with `rotationWeeks 0` → `daysLeft null`, last, `over 0`.
  - `nothing up comes first`: a wall with no current set → first, `setDate null`, `ageDays null`, `daysLeft null`.
  - `works before the gym is adopted`: not adopted, game set started 70 days ago → that wall is over.
  - `today's day`: a pending set dated today with 3 climbs, one status 5 with a staff member in `setter_ids_json` → `day.walls[0]` is `{slots 3, done 1, setters [name]}`; with no set today `day` is null.
  - `settings are admin only`: a setter gets 403 `admin_only`; a non-staff account gets 403 `not_staff` on both routes.
- [ ] **Step 2: Run** `npm test -w apps/worker -- setter-due` → fails (route missing).
- [ ] **Step 3: Implement** the migration, the schemas, `due.ts`, and mount `dueRoutes` in `routes.ts`. `PUT` upserts the `setter_walls` row.
- [ ] **Step 4: Run** `npm test -w apps/worker -- setter` and `npm run typecheck` → pass.
- [ ] **Step 5: Commit** `feat(setter): per-wall rotation and the what's-due read`.

### Task 2: The What's due screen

**Files:**
- Modify: `apps/web/src/setter/GymScreen.tsx`, `apps/web/src/setter/api.ts`
- Test: `apps/web/src/setter/due.test.ts` (new), plus `apps/web/src/setter/due.ts` (new) for the wording helper

**Interfaces:**
- Consumes: `SetterDueSchema`, `SetterDue`, `WallSettingsSchema` from `@vekt/shared`; `call`, `KEYS`, `useSetterGym` from `api.ts`.
- Produces: `useSetterDue(slug)` and `KEYS.due(slug)` in `api.ts`; `dueLabel(w: SetterDue['walls'][number]): { text: string; tone: 'over' | 'soon' | 'ok' | 'none' }` in `due.ts`.

`dueLabel`: nothing up → `Nothing up` / `over`; rotation 0 → `No rotation` / `none`; `daysLeft < 0` → `{n} days over` (`1 day over`) / `over`; `daysLeft <= 7` → `{n} days left` (`Due today` at 0) / `soon`; else `{n} days left` / `ok`.

Screen, top to bottom: heading "What's due" with "{over} walls over" beside it; a "Today" card when `day` isn't null (each wall: name, "{done} of {slots} set", setters' names; the card links to `/setter/$gym/assignment?date=today` until stage 3 gives it the board); then one row per wall: name, "Set {date} · {ageDays} days up · {climbs} climbs", the `dueLabel` on the right in its tone, a "Pending {date}" mark when `pendingDate` is set. A row opens the wall as today. Admins get an edit control on each row that opens a small sheet: rotation in weeks (empty = gym default, shown as placeholder; 0 = no rotation) and stretch size; Save calls `PUT /walls/:id/settings` and refetches. Keep everything else the screen has today (the "Run this gym in VEKT" block for admins).

- [ ] **Step 1: Write failing tests** for `dueLabel`: each of the six cases above with exact strings.
- [ ] **Step 2: Run** `npm test -w apps/web -- due` → fails.
- [ ] **Step 3: Implement** `due.ts`, the hook, and the screen.
- [ ] **Step 4: Run** `npm test -w apps/web -- setter` (or the web package's test command for that folder) and `npm run typecheck` → pass.
- [ ] **Step 5: Check in a browser** as the final step of the stage: local worker with Silver Street seeded and adopted, web dev server, signed in as a setter admin. At 390 px and desktop, light and dark: the list order, the Today card (create a pending set dated today through the Reset screen), changing one wall's rotation and seeing its label change, console clean. Save screenshots under `docs/screenshots/setter-r2/stage1/`. The 3D-walls hand-over note (`side-session-notes/.../setter-3d-walls.md`) records the local setup that worked: worker on its own port with `--persist-to`, web with `API_PROXY`, sign-in code in the worker log; don't open the climber map in the same browser context.
- [ ] **Step 6: Commit** `feat(setter): the gym screen is the what's-due list`.
