# Divisions League Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Divisions tab into a per-gym weekly league. It's Duolingo's Leagues tab with Strava's This week / Last week board, and every climber's grade badge (Kaya's Climbing Level) on their row.

**Architecture:**
- **Engine:** pure league rules in `packages/engine/src/league.ts` (week window, up/down counts, ranking, closing a group, dealing groups).
- **Worker:**
  - `apps/worker/src/league.ts` stores floors in a new `league_members` table and sums scores live from `xp_ledger`;
  - `ensureWeek` runs the Monday rollover and mid-week joins idempotently, called from the cron and from every league read;
  - routes `GET /api/gyms/:slug/league` and `POST …/league/seen`, plus `grade` on `/api/me`.
- **Web:** the existing 3D `Planes` becomes 5 league floors, and the Stack screen gains the board, the week-end result moment and the grade badge.

**Tech Stack:** TypeScript, Hono on Cloudflare Workers + D1, zod (`@vekt/shared`), Vitest (worker tests on `node:sqlite` via `test/d1.ts`), React 19 + TanStack Query, GSAP, Playwright e2e with API mocks.

**Spec:** `docs/superpowers/specs/2026-11-25-divisions-league-design.md` (approved 2026-11-25).

## Global Constraints

- Floors at start: `Bronze, Silver, Gold, Sapphire, Ruby` (index 0–4). There's no promotion from the top floor and no demotion from Bronze.
- Group size: up to 30, dealt at random (seeded by gym and week, so reruns match).
- Moves per group of n players:
  - up = ⌊n × share⌋, at least 1 when n ≥ 2, with share Bronze ⅔, Silver ½, Gold ⅓, Sapphire ¼;
  - down = ⌊n / 4⌋, never from Bronze;
  - when n ≤ 5: up = 1 and down = 0;
  - a player with 0 veks never goes up.
- Ties: whoever reached the total first ranks higher (earliest last-ledger-row time). 0-vek players rank last, by user id.
- Week: Monday 00:00 to the next Monday 00:00 in `gyms.timezone`.
- Inactive: 2 weeks with no veks means no row in the new week. The floor is kept; the next vek re-adds the player on their last floor.
- Every league number lives in `GymConfig.league`, with defaults in `DEFAULT_CONFIG`.
- Score = sum of `xp_ledger.xp` at that gym in the week window. `xp_ledger` is append-only and the league only reads it.
- Grade badge: `consistent` = 4th-hardest unique counting send grade at the gym in 60 days (`placement.nth`, `windowDays`), null if fewer than 4; `hardest` = highest counting send grade ever at the gym, null if none.
- The board never sorts or ranks by grade.
- Copy (exact):
  - `"Top {n} go up to {Floor}"`;
  - `"Bottom {n} drop to {Floor}"`;
  - `"{n} veks to pass {Name}"`;
  - `"Log a climb to join the league"`;
  - `"Log a climb to get on the board"`;
  - `"Just you on {Floor} this week"`;
  - result screen `"You're up to {Floor}"` / `"You stayed in {Floor}"` / `"You dropped to {Floor}"`;
  - countdown `"{n} days left"` / `"1 day left"` / `"{n} hours left"` / `"Ends tonight"`.
- Countdown thresholds: ≥ 48 h left shows ⌊h/24⌋ days; 24–48 h shows "1 day left"; 6–24 h shows ⌈h⌉ hours; < 6 h shows "Ends tonight".
- Hard rules:
  - Migrations run on local D1 only; remote needs the owner's yes.
  - No deploy, commit only when the owner asks, and no `--apply`.
  - The demo seed is local-only.
- Verification rule: before calling the slice done, click through Divisions in the browser at 390 px and on desktop, signed in (demo player) and signed out, covering Last week, a floor tap and the result screen, and send screenshots.

## Review Focus

1. **A week with no cron run.** The first league read after Monday must still roll the week over exactly once, even with two reads in parallel. Test: Task 3, `ensureWeek is idempotent when called twice for the same week`.
2. **A player joining mid-week whose last row is weeks old.** They come back on their old floor, not Bronze, and in the floor's smallest group. Test: Task 3, `a returning player rejoins on their last floor`.
3. **DST weeks in America/Chicago.** The Monday that follows a DST change still starts at local midnight (a 167 h or 169 h week). Test: Task 1, `weekOf spans 169 hours across the November DST change`.
4. **A floor with players but none in the viewer's group** (signed out, or signed in looking at another floor). It returns that floor's first group, never an empty board while others exist. Test: Task 4, `signed out gets the first group of the asked floor`.
5. **Everyone on 0 veks at close.** Nobody goes up, and the bottom quarter still goes down (except Bronze). Test: Task 1, `closeGroup promotes nobody with 0 veks`.

---

### Task 1: League rules in the engine

**Files:**
- Create: `packages/engine/src/league.ts`
- Modify: `packages/engine/src/types.ts` (add `league` to `GymConfig`), `packages/engine/src/config.ts` (defaults), `packages/engine/src/index.ts` (export)
- Test: `packages/engine/test/league.test.ts`

**Interfaces:**
- Produces:
  - `type LeagueConfig = { floors: string[]; groupSize: number; upShare: number[]; downShare: number; smallGroup: number; inactiveWeeks: number }`, and `GymConfig.league?: LeagueConfig`.
  - `DEFAULT_LEAGUE: LeagueConfig = { floors: ['Bronze','Silver','Gold','Sapphire','Ruby'], groupSize: 30, upShare: [2/3, 1/2, 1/3, 1/4], downShare: 0.25, smallGroup: 5, inactiveWeeks: 2 }`.
  - `leagueOf(cfg: GymConfig): LeagueConfig`: `cfg.league ?? DEFAULT_LEAGUE`.
  - `weekOf(now: number, timeZone: string): { start: number; endsAt: number }`. Gym-local Monday 00:00 to the next Monday 00:00. Reuse the `partsIn` / midnight-finding approach in `territory.ts` (export a shared helper rather than copying it).
  - `moves(n: number, floor: number, L: LeagueConfig): { up: number; down: number }`.
  - `type Standing = { userId: string; veks: number; reachedAt: number }`.
  - `rank(rows: Standing[]): Standing[]`: veks descending, then `reachedAt` ascending, then userId; 0-vek rows last.
  - `closeGroup(rows: Standing[], floor: number, L: LeagueConfig): { userId: string; rank: number; veks: number; result: 'up' | 'stay' | 'down'; nextFloor: number }[]`.
  - `dealGroups(userIds: string[], groupSize: number, seed: string): string[][]`. A seeded shuffle, then round-robin into ⌈n/groupSize⌉ groups.
  - `countdown(msLeft: number): string`. The exact copy in Global Constraints.

- [ ] **Step 1: Write the failing tests** in `packages/engine/test/league.test.ts`:

```ts
it('weekOf starts at gym-local Monday midnight', () => {
  const w = weekOf(Date.UTC(2026, 10, 18, 18), 'America/Chicago'); // Wed 18 Nov, 12:00 CST
  expect(w.start).toBe(Date.UTC(2026, 10, 16, 6));   // Mon 16 Nov 00:00 CST
  expect(w.endsAt).toBe(Date.UTC(2026, 10, 23, 6));
});
it('weekOf spans 169 hours across the November DST change', () => {
  const w = weekOf(Date.UTC(2026, 10, 3, 18), 'America/Chicago'); // DST ends Sun 1 Nov 2026
  expect(w.start).toBe(Date.UTC(2026, 10, 2, 6));
  expect((w.endsAt - w.start) / 3_600_000).toBe(168);
  const before = weekOf(Date.UTC(2026, 9, 28, 18), 'America/Chicago');
  expect((before.endsAt - before.start) / 3_600_000).toBe(169);
});
it.each([
  [30, 0, 20, 0], [30, 1, 15, 7], [30, 2, 10, 7], [30, 3, 7, 7], [30, 4, 0, 7],
  [12, 2, 4, 3], [5, 1, 1, 0], [2, 2, 1, 0], [1, 0, 0, 0],
])('moves(%i players, floor %i) = up %i, down %i', (n, floor, up, down) => {
  expect(moves(n, floor, DEFAULT_LEAGUE)).toEqual({ up, down });
});
it('closeGroup promotes nobody with 0 veks', () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({ userId: `u${i}`, veks: 0, reachedAt: Infinity }));
  const out = closeGroup(rows, 1, DEFAULT_LEAGUE);
  expect(out.filter((r) => r.result === 'up')).toHaveLength(0);
  expect(out.filter((r) => r.result === 'down')).toHaveLength(2);
});
it('rank breaks ties by who reached the total first', () => {
  const r = rank([{ userId: 'a', veks: 20, reachedAt: 9 }, { userId: 'b', veks: 20, reachedAt: 5 }]);
  expect(r.map((x) => x.userId)).toEqual(['b', 'a']);
});
it('dealGroups is stable for a seed and keeps groups within one of each other', () => {
  const ids = Array.from({ length: 61 }, (_, i) => `u${i}`);
  const g = dealGroups(ids, 30, 'sst:2026-11-16');
  expect(g).toEqual(dealGroups(ids, 30, 'sst:2026-11-16'));
  expect(g.map((x) => x.length).sort()).toEqual([20, 20, 21]);
});
it.each([[50 * 3.6e6, '2 days left'], [30 * 3.6e6, '1 day left'], [10.2 * 3.6e6, '11 hours left'], [3 * 3.6e6, 'Ends tonight']])(
  'countdown(%d) = %s', (ms, s) => expect(countdown(ms)).toBe(s));
```

- [ ] **Step 2: Run them to make sure they fail.** Run `cd packages/engine && npx vitest run test/league.test.ts`. Expected: FAIL, the module isn't found.
- [ ] **Step 3: Implement** `packages/engine/src/league.ts` with the interfaces above, and add `league` to `GymConfig` and `DEFAULT_CONFIG`. In `moves`: the top floor (`floor === L.floors.length - 1`) gets up = 0; Bronze gets down = 0; when `n <= L.smallGroup`, up is `Math.min(1, n - 1)` (0 on the top floor) and down is 0. In `closeGroup`, rank first, then mark the top `up` ranks with veks > 0 as `up`, the bottom `down` ranks as `down`, and the rest as `stay`.
- [ ] **Step 4: Run the tests to make sure they pass.** Run `cd packages/engine && npx vitest run`. Expected: all pass, including the existing tests.
- [ ] **Step 5: Commit, only if the owner has asked for commits this session.** Otherwise leave the work staged-free and note it in the ledger.

### Task 2: Shared schemas

**Files:**
- Modify: `packages/shared/src/api.ts`
- Test: `packages/shared/src/api.test.ts`

**Interfaces:**
- Produces:
  - `GradeBadgeSchema = z.object({ consistent: z.number().int().nullable(), hardest: z.number().int().nullable() })`.
  - `MeSchema` gains `grade: GradeBadgeSchema`.
  - `LeagueRowSchema = z.object({ rank: z.number().int(), userId: z.string(), displayName: z.string(), grade: GradeBadgeSchema, sends: z.number().int(), veks: z.number().int(), result: z.enum(['up','stay','down']).nullable() })`.
  - `LeagueBoardSchema = z.object({ gym: z.string(), week: z.enum(['this','last']), floor: z.number().int(), floors: z.array(z.string()), up: z.number().int(), down: z.number().int(), endsAt: z.number(), rows: z.array(LeagueRowSchema), me: z.object({ floor: z.number().int(), maxFloor: z.number().int(), rank: z.number().int().nullable() }).nullable(), lastResult: z.object({ fromFloor: z.number().int(), toFloor: z.number().int(), rank: z.number().int(), veks: z.number().int(), result: z.enum(['up','stay','down']) }).nullable() })`.
  - Types `GradeBadge`, `LeagueRow`, `LeagueBoard`.

- [ ] **Step 1: Write the failing test** `parses a league board and a me with grade`. Parse one literal board (2 rows, `me` set, `lastResult` null) and one `Me` with `grade: { consistent: 6, hardest: 7 }`. Expect `.success` to be true, and false when `grade` is missing.
- [ ] **Step 2: Run** `cd packages/shared && npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Add the schemas.**
- [ ] **Step 4: Run** the shared tests, then `npx tsc -b` from the repo root. Expected: the shared tests pass. Fix the type errors this raises: the worker's `me` route and the web's `Me` fixtures. Task 4 fills in real values; until then the worker returns `{ consistent: null, hardest: null }`.
- [ ] **Step 5: Commit** (same rule as Task 1).

### Task 3: League storage and the weekly rollover

**Files:**
- Create: `apps/worker/migrations/0010_league.sql`, `apps/worker/src/league.ts`
- Modify: `apps/worker/src/db/schema.ts` (Drizzle table mirror), `apps/worker/migrations/meta/_journal.json` (append the `0010_league` entry the way earlier entries are written)
- Test: `apps/worker/test/league.test.ts`

**Interfaces:**
- Consumes: from Task 1, `weekOf`, `moves`, `rank`, `closeGroup`, `dealGroups` and `leagueOf`.
- Produces:
  - **Migration:** `league_members(gym_id text, week_start integer, user_id text, floor integer, group_no integer, result text, final_rank integer, final_veks integer, seen_at integer, PRIMARY KEY (gym_id, week_start, user_id))`, with index `league_members_group_idx(gym_id, week_start, floor, group_no)` and index `xp_ledger_gym_time_idx ON xp_ledger(gym_id, created_at)`.
  - `ensureWeek(db: D1Database, gymId: string, now: number): Promise<void>`:
    - Close the previous week if any of its rows has `result IS NULL` and the week has ended.
    - Write the current week's rows if none exist: everyone with a row in either of the last `inactiveWeeks` weeks and veks > 0 in one of them, on the floor from `closeGroup`, or their last floor if they had no row last week.
    - Add a row for anyone with veks this week and no row, on their latest floor or 0, in the smallest group on that floor.
    - Use `INSERT OR IGNORE` and `UPDATE … WHERE result IS NULL`, so it's idempotent.
  - `standings(db, gymId, weekStart, weekEnd, userIds: string[]): Promise<Map<string, { veks: number; sends: number; reachedAt: number }>>`. `sends` counts `kind = 'send'` rows.

- [ ] **Step 1: Write the failing tests** in `apps/worker/test/league.test.ts`, with `migratedDb()`, a seeded `sst` gym (`America/Chicago`, `DEFAULT_CONFIG`) and players written straight into `xp_ledger`:
  - `a first vek this week adds a Bronze row`: one xp row on Wed 18 Nov; after `ensureWeek`, a row with floor 0, group 0, result null.
  - `closing a week promotes the top two-thirds of Bronze with veks`: 6 players with veks [60, 50, 40, 30, 20, 0] last week. After `ensureWeek` on Mon 23 Nov 00:30 CST, last week has results [up, up, up, up, stay, stay] (n = 6, up = 4; Bronze has no demotion) and this week has rows on floors [1, 1, 1, 1, 0, 0].
  - `ensureWeek is idempotent when called twice for the same week`: call it twice and run `Promise.all` of two calls. The row count and results are unchanged.
  - `a returning player rejoins on their last floor`: the player's last row is floor 2, three weeks ago. A vek this week gives floor 2, in the smallest group on floor 2.
  - `a player inactive for two weeks gets no row in the new week`.
- [ ] **Step 2: Run** `cd apps/worker && npx vitest run test/league.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write the migration, the schema mirror and `src/league.ts`.** Seed `dealGroups` with `${gymId}:${weekStart}`. The previous week's window is `weekOf(start - 1, tz)`.
- [ ] **Step 4: Run** `cd apps/worker && npx vitest run`. Expected: all pass (343 existing plus the new tests).
- [ ] **Step 5: Commit** (same rule).

### Task 4: League API, grade badge and the cron

**Files:**
- Create: `apps/worker/src/routes/league.ts`, `apps/worker/src/grade.ts`
- Modify:
  - `apps/worker/src/routes/gym.ts`: mount `league` under `/:slug/league`.
  - `apps/worker/src/routes/me.ts`: add `grade`.
  - `apps/worker/src/index.ts`: `scheduled` calls `ensureWeek` for every gym.
- Test: `apps/worker/test/league-route.test.ts`, plus `apps/worker/test/profile.test.ts` (me grade).

**Interfaces:**
- Consumes: from Task 3, `ensureWeek` and `standings`; from Task 2, `LeagueBoard`; from Task 1, `leagueOf`, `moves` and `weekOf`.
- Produces:
  - `gradeBadges(db, gymId, userIds: string[], now, cfg): Promise<Map<string, GradeBadge>>`. One query each for hardest and consistent; SQLite window functions are fine. It uses the same counting rules as `placementSends`: `is_repeat = 0`, `counts_for_territory = 1`, graded, and not held.
  - **`GET /api/gyms/:slug/league?floor&week=this|last`** returns a `LeagueBoard`:
    - It calls `ensureWeek` first.
    - Signed in, the default floor is your floor; signed out, the default is 0.
    - The group is yours when you're on the asked floor; otherwise it's the floor's lowest `group_no`.
    - `week=last` reads frozen `final_rank`, `final_veks` and `result`.
    - `up` and `down` come from `moves(groupSize, floor)`.
    - `lastResult` is set when your last-week row has `seen_at IS NULL` and a result.
    - It sends `Cache-Control: no-store`.
  - **`POST /api/gyms/:slug/league/seen`** (signed in) sets `seen_at` on your last-week row and returns `{ ok: true }`.

- [ ] **Step 1: Write the failing tests** (use the sign-in helper pattern from `profile.test.ts`):
  - `signed out gets the first group of the asked floor`: `me` is null and the rows are ranked.
  - `signed in defaults to your floor and marks your rank`.
  - `week=last returns frozen results`.
  - `lastResult shows once, then seen clears it`.
  - `rows carry grade badges: 4th-hardest in 60 days and hardest ever`: a player with sends V2, V4, V5, V6, V7 gets `{ consistent: 4, hardest: 7 }`; one with 3 sends gets `consistent: null`.
  - `GET /api/me includes grade`.
  - `the cron rolls every gym's week`: call the exported `scheduled` and assert rows were written.
- [ ] **Step 2: Run** `cd apps/worker && npx vitest run test/league-route.test.ts test/profile.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the route, `grade.ts`, the `me` change and `scheduled`.**
- [ ] **Step 4: Run** the whole worker suite. Expected: all pass.
- [ ] **Step 5: Commit** (same rule).

### Task 5: Five league floors in the 3D planes

**Files:**
- Modify: `apps/web/src/stack/Planes.tsx`, `apps/web/src/stack/model.ts`
- Test: `apps/web/src/stack/model.test.ts`

**Interfaces:**
- Produces:
  - `Planes` props become `{ gym: GymPayload; floors: string[]; mine: number | null; maxFloor: number; focus: number; onFocus: (floor: number) => void }`.
    - The fan maths generalises from 4 tiers to `floors.length`: `(n-1)` resting gaps.
    - Slab walls draw in house ink with no layers or climbs.
    - Floors above `maxFloor` print in grey: the plate stroke and walls at 0.35 opacity.
    - `data-plane` takes the floor index, and `aria-label` takes the floor name.
    - Your floor keeps the `COLOR.c` underline marker.
  - Remove the tier-only helpers that become unused: `sectorOf`, `tierTally`, `focusSentence`, `tierTitle`, and their tests.
  - Add `zoneOf(rank: number, n: number, up: number, down: number): 'up' | 'safe' | 'down'` to `model.ts`.

- [ ] **Step 1: Write the failing test.** `zoneOf(3, 30, 10, 7) === 'up'`, `zoneOf(11, 30, 10, 7) === 'safe'` and `zoneOf(24, 30, 10, 7) === 'down'`.
- [ ] **Step 2: Run** `cd apps/web && npx vitest run src/stack`. Expected: FAIL.
- [ ] **Step 3: Implement it.** Keep the GPU-layer structure and the ink-after-landing behaviour from the last session (`inked` lags `focus` until the spring lands).
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit -p .` in `apps/web`. Expected: pass. Expect the Stack screen to fail type-checking until Task 6.
- [ ] **Step 5: Commit** (same rule).

### Task 6: The league board on the Divisions screen

**Files:**
- Create: `apps/web/src/stack/useLeague.ts`, `apps/web/src/stack/Board.tsx`
- Modify: `apps/web/src/screens/Stack.tsx`
- Test: `apps/web/e2e/stack.spec.ts` (rewrite), `apps/web/e2e/fixtures/league.ts` (new mock boards)

**Interfaces:**
- Consumes: from Task 2, `LeagueBoard`; from Task 5, `Planes` and `zoneOf`; from Task 1, `countdown` (import from `@vekt/engine`, or copy it into web `model.ts` if the web doesn't depend on the engine; check `apps/web/package.json`).
- Produces:
  - `useLeague(floor: number | null, week: 'this' | 'last')`: a TanStack Query on `['league', slug, floor, week]`, refetched on tab focus and invalidated after a log (hook into the existing log success path in `useLogQueue`).
  - **The screen**, top to bottom:
    - Planes;
    - a header row: `{Floor} league` (bold, left) and the countdown (right);
    - the rule line `Top {up} go up to {next}` (omitted on the top floor);
    - a `This week | Last week` segmented switch;
    - the rows.
  - **Rows:**
    - rank (1–3 get a Phosphor `Medal` placeholder), name, grade badge `V{consistent}` (or `New`) with a muted `Hardest V{hardest}`, `{sends} sends`, `{veks} veks` right-aligned with tabular numbers;
    - zone lines inserted after rank `up` and before rank `n - down + 1`, using the exact copy, with the indigo `var(--ink-cobalt)` up line and the rival red `var(--ink-vermilion)` down line until the token move;
    - your row tinted, with `"{n} veks to pass {Name}"` under it when someone is above you;
    - your row pins to the bottom (`position: sticky; bottom: 0`) when scrolled out of view.
  - **States:** signed out, joined with 0 veks, alone on a floor, last week (row outcome shown as "Up", "Stayed" or "Down"), and offline. Each uses the exact copy from Global Constraints.

- [ ] **Step 1: Write the failing e2e tests** in `stack.spec.ts`, with board mocks on `**/api/gyms/sst/league*`:
  - `five floors render and yours is current`;
  - `the board shows the rule line, the zone lines and your pass line`;
  - `tapping a floor loads that floor's board`;
  - `Last week shows frozen outcomes`;
  - `signed out shows Bronze with the join line and no you-row`;
  - `your row pins when scrolled out of view`;
  - `the countdown reads Ends tonight in the last 6 hours`.

  Keep the existing intro, reduced-motion and no-blur tests, adjusted to the new `data-plane` values.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/stack.spec.ts` from the repo root. Expected: FAIL.
- [ ] **Step 3: Implement `useLeague`, `Board` and the Stack screen.**
- [ ] **Step 4: Run** the full e2e suite from the repo root (`npx playwright test`). Expected: all pass. Fix the shell, map or log specs if the Stack change breaks them.
- [ ] **Step 5: Commit** (same rule).

### Task 7: Week-end result moment and the You tab badge

**Files:**
- Create: `apps/web/src/stack/WeekResult.tsx`
- Modify:
  - `apps/web/src/screens/Stack.tsx`: show the result when `lastResult` is set, then POST seen on Continue.
  - `apps/web/src/screens/Profile.tsx`: the grade badge in the header.
- Test: `apps/web/e2e/stack.spec.ts`, `apps/web/e2e/profile.spec.ts` (or the nearest existing You-tab spec)

**Interfaces:**
- Consumes: `lastResult` from Task 4/6; `me.grade` from Task 2.
- Produces:
  - `WeekResult({ result, floors, onContinue })`: reuses the TickMoment shell (full-screen, same motion and Continue button).
    - The title is the exact copy for up, stay or down.
    - The body is `Rank {rank} · {veks} veks`, written as two lines with no middle dot: `Rank {rank}` and `{veks} veks`.
    - The badge is a Phosphor `Trophy` placeholder.
  - The You header shows `V{consistent}` or `New`, then `Hardest V{hardest}` muted.

- [ ] **Step 1: Write the failing e2e tests:**
  - `the week result shows once, Continue posts seen and reveals the board`;
  - `You tab shows the grade badge and hardest send`;
  - `You tab shows New before four sends`.
- [ ] **Step 2: Run** the specs. Expected: FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run** the full e2e suite. Expected: pass.
- [ ] **Step 5: Commit** (same rule).

### Task 8: Local demo league and browser verification

**Files:**
- Create: `tools/demo-league.ts`, `apps/worker/seed/local-demo-league.sql` (generated)
- Modify: `package.json` (script `demo:league`)

**Interfaces:**
- Produces: `npm run demo:league -- --me "<display name>"` writes `apps/worker/seed/local-demo-league.sql` and prints the one command to apply it: `npx wrangler d1 execute vektclimb-db --local --file apps/worker/seed/local-demo-league.sql`. The tool never runs `--remote`, and refuses if given it. The SQL:
  - creates 40 `players` with `is_demo = 1` and the matching auth `user` rows;
  - writes counting ascents with grades so the badges vary;
  - writes `xp_ledger` rows for this week and last;
  - writes `league_members` for last week, closed with results, so the result screen and Last week have data;
  - moves the named real player onto Gold with veks this week, an unseen last-week result, a crew and two held walls (via existing crew tables and sends).

- [ ] **Step 1: Write the failing test** `tools/demo-league.test.ts`: the generated SQL has 40 demo players, every inserted player row has `is_demo = 1`, and the tool exits non-zero with `--remote`.
- [ ] **Step 2: Run** `npx vitest run tools/demo-league.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.** Run it, apply it locally, and sign in locally through the app's existing preview sign-in. The owner signs in if the key is needed; never read `.dev.vars`.
- [ ] **Step 4: Verify in the browser pane** at 390 px and desktop:
  - signed out: Bronze;
  - signed in: the result screen first, then the Gold board;
  - tap Sapphire, switch to Last week, scroll so your row pins;
  - the You badge.

  Check the console for errors and send the screenshots.
- [ ] **Step 5: Commit** (same rule). Report that remote D1 still needs `0010_league` applied, which needs the owner's yes.
