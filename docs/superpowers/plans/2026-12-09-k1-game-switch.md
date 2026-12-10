# K1 Game Switch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A gym can have the territory game switched off: its sends still log and show in sessions and the pyramid, but earn no territory, XP or bounties, and the app hides Divisions and the game rows on You.

**Architecture:** The switch is a worker variable, `GAME_OFF_GYMS`, a comma-separated list of gym slugs (empty on the live site, so nothing changes). The worker reads it on every log and puts `game: boolean` on the gym payload. The web app reads `game` from the gym payload it already fetches (`['gym', slug]` query) through one hook, `useGameOn()`.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod schemas in `packages/shared`, React 19 + TanStack Query, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §7 (the game-off table) and §11 row K1.

## Global Constraints

- Live behaviour must not change: `GAME_OFF_GYMS` is `""` in `apps/worker/wrangler.jsonc` `vars`, and a payload without `game` parses as `game: true`.
- No migration, no remote change, no deploy.
- No Momentum branding anywhere.
- Copy states facts; no "Amazing!" (DESIGN.md "Game feel"). Remix Line icons only.
- Tests: `npx vitest run --root apps/web --maxWorkers=2` and `npx vitest run --root apps/worker --maxWorkers=2` both pass.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`; restore them with `git checkout --` before committing.

## Review Focus

1. **A gym slug with spaces or capitals in the variable** (`" SST , memorial"`): it should still switch those gyms off. Task 1 tests it.
2. **The variable unset** (local `.dev.vars` without it, or tests whose `env` lacks it): every gym has the game on. Task 1 tests it.
3. **A game-off send that would otherwise be `stale` or `unverified`**: it is saved with reason `game_off`, not a territory warning, and the wall sheet shows no territory notice. Tasks 2 and 3 test it.
4. **The tab bar before the gym payload has loaded**: it shows the game-on tabs (the default) and doesn't crash; once the payload says off, Divisions goes. Task 3 tests the hook's default.
5. **Opening `/stack` directly at a game-off gym**: it redirects to `/`. Task 3 tests it.

---

### Task 1: The switch, read on the worker and sent on the gym payload

**Files:**
- Create: `apps/worker/src/game.ts`
- Modify: `apps/worker/src/index.ts` (`Env`: add `GAME_OFF_GYMS?: string`)
- Modify: `apps/worker/wrangler.jsonc` (`vars`: `"GAME_OFF_GYMS": ""`, with a one-line comment saying it is a comma-separated list of gym slugs with the territory game off)
- Modify: `packages/shared/src/api.ts` (`GymPayloadSchema.gym`: `game: z.boolean().default(true)`)
- Modify: `apps/worker/src/routes/gym.ts` (`loadGymPayload` takes the env's list and sets `gym.game`)
- Test: `apps/worker/test/game.test.ts`, and one case in `apps/worker/test/gym-route.test.ts`

**Interfaces:**
- Produces: `gameOn(env: { GAME_OFF_GYMS?: string }, slug: string): boolean` in `apps/worker/src/game.ts`
- Produces: `GymPayload['gym']['game']: boolean`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/worker/test/game.test.ts
import { describe, expect, it } from 'vitest';
import { gameOn } from '../src/game';

describe('gameOn', () => {
  it('is on when the variable is unset or empty', () => {
    expect(gameOn({}, 'sst')).toBe(true);
    expect(gameOn({ GAME_OFF_GYMS: '' }, 'sst')).toBe(true);
  });
  it('is off for a listed gym, ignoring spaces and case', () => {
    expect(gameOn({ GAME_OFF_GYMS: ' SST , memorial' }, 'sst')).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: ' SST , memorial' }, 'memorial')).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: ' SST , memorial' }, 'katy')).toBe(true);
  });
});
```

In `gym-route.test.ts`, add: `GET /api/gyms/sst` returns `gym.game === true` with the default env, and `false` when the test env has `GAME_OFF_GYMS: 'sst'`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --root apps/worker test/game.test.ts test/gym-route.test.ts`
Expected: FAIL (`../src/game` not found; `game` undefined)

- [ ] **Step 3: Implement `gameOn`, add `game` to the schema and the payload**

`loadGymPayload(db, gym, viewerId, env?)`: pass `c.env` from the route. Keep every other caller compiling; callers that don't pass an env get `game: true`.

- [ ] **Step 4: Run the worker tests**

Run: `npx vitest run --root apps/worker --maxWorkers=2`
Expected: all pass

- [ ] **Step 5: Commit**

```bash
git add apps/worker/src/game.ts apps/worker/src/index.ts apps/worker/wrangler.jsonc packages/shared/src/api.ts apps/worker/src/routes/gym.ts apps/worker/test/game.test.ts apps/worker/test/gym-route.test.ts
git commit -m "feat(game): per-gym game switch, read from GAME_OFF_GYMS (K1)"
```

### Task 2: A log at a game-off gym saves the send and nothing else

**Files:**
- Modify: `packages/shared/src/api.ts` (`LOG_REASONS`: add `'game_off'` as the first entry)
- Modify: `apps/worker/src/routes/log.ts`
- Test: `apps/worker/test/log.test.ts` (a new `describe('POST /api/log: game off')`)

**Interfaces:**
- Consumes: `gameOn(env, slug)` from Task 1
- Produces: `LogReason` now includes `'game_off'`

- [ ] **Step 1: Write the failing tests**, using the file's existing helpers and an env with `GAME_OFF_GYMS: 'sst'`:
  - `'a send at a game-off gym is saved with reason game_off, 0 points, no XP, and GymRoom is not told'`: response `accepted[0]` has `reason: 'game_off'`, `countsForTerritory: false`, `points: 0`, `xp: 0`; the `ascents` row exists with `counts_for_territory = 0` and `reason = 'game_off'`; `xp_ledger` has no row; the GymRoom stub's `applied` stays empty.
  - `'game_off wins over stale and unverified'`: a send logged from `FAR` with no visit is still `reason: 'game_off'`.
  - `'a game-off send still shows in progress'`: after the log, `GET /api/me/progress` (see `progress-route.test.ts` for the call) counts the send in the pyramid.
  - `'a game-on gym is unchanged'`: the existing "verified at-tier send" expectations hold with `GAME_OFF_GYMS: 'memorial'`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --root apps/worker test/log.test.ts`
Expected: the four new cases FAIL

- [ ] **Step 3: Implement in `processLog`**

Compute `const game = gameOn(x.env, gym.slug)` once. When `!game`: reason is `'game_off'` before every other reason; `counts` is false; skip the send-XP insert (`xp = 0`); skip steps 5 to 7 (GymRoom `applyAscents`, takes, capture XP, the take nudge, fresh-set progress, climb bounties). Placement (`player_tiers`) still updates as today. Everything else (dedupe, tries, flash) is unchanged.

If the progress test shows game-off sends are missing from progress, the progress query filters on `counts_for_territory`; change that filter to include `reason = 'game_off'`, and say so in the commit.

- [ ] **Step 4: Run the worker tests**

Run: `npx vitest run --root apps/worker --maxWorkers=2`
Expected: all pass

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(game): a send at a game-off gym earns no territory, XP or bounties (K1)"
```

### Task 3: The app hides Divisions and the game rows on You

**Files:**
- Create: `apps/web/src/gym/useGameOn.ts`
- Modify: `apps/web/src/design/TabBar.tsx` (hide the Divisions tab when off)
- Modify: `apps/web/src/screens/Stack.tsx` (redirect to `/` when off)
- Modify: `apps/web/src/screens/Profile.tsx` (hide `DivisionRow`, the level line and Total XP stat, the three `Trophies` blocks, `InkPicker` when off)
- Modify: `apps/web/src/map/WallSheet.tsx` (`notices()`: `game_off` adds no notice)
- Test: `apps/web/src/gym/useGameOn.test.tsx`, `apps/web/src/design/TabBar.test.tsx` (create or extend), a case in the existing WallSheet notices tests if they exist, otherwise in a new `apps/web/src/map/notices.test.ts` after exporting `notices`

**Interfaces:**
- Consumes: `GymPayload['gym']['game']` from Task 1; `fetchGym(slug)` from `apps/web/src/screens/Map.tsx`; `useGym()` from `apps/web/src/gym/GymContext.tsx`
- Produces: `useGameOn(): boolean` — reads the same TanStack query the map uses (`queryKey: ['gym', slug]`, `queryFn: () => fetchGym(slug)`), returns `data?.gym.game ?? true`

- [ ] **Step 1: Write the failing tests**
  - `useGameOn` returns `true` while loading and when `game` is true; `false` when the cached `['gym', 'sst']` payload has `game: false` (seed the QueryClient with `setQueryData`).
  - `TabBar` renders four tabs (Map, Log, Feed, You) when `useGameOn` is false, and five with Divisions when true (mock `../gym/useGameOn`).
  - `notices()` returns `[]` for a result whose sends all have `reason: 'game_off'`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --root apps/web src/gym src/design src/map`
Expected: the new cases FAIL

- [ ] **Step 3: Implement**

Move `fetchGym` out of `screens/Map.tsx` into `apps/web/src/gym/fetchGym.ts` (re-export from Map.tsx so nothing else breaks) so the hook doesn't import a screen. In Profile, wrap only the game pieces; the week module, progress, DNA, sessions and projects stay.

- [ ] **Step 4: Run the web tests and the typecheck**

Run: `npx vitest run --root apps/web --maxWorkers=2 && npm run typecheck`
Expected: all pass

- [ ] **Step 5: Check it in the browser**

Add `GAME_OFF_GYMS=sst` to `apps/worker/.dev.vars` (local only, never committed). Start the dev servers from `.claude/launch.json`. At 390 px and on desktop: the tab bar has no Divisions; `/stack` lands on the map; You (signed in with the dev login) shows no division row, XP, trophies or ink picker; log a send on a Silver Street wall and see no territory notice. Save a screenshot of each step to the shared notes folder under `kaya-build/k1/`, not the repo. Remove the `.dev.vars` line and stop the servers.

- [ ] **Step 6: Commit**

```bash
git commit -am "feat(game): hide Divisions and the game rows on You when the game is off (K1)"
```
