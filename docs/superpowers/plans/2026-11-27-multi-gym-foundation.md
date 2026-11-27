# Multi-gym Foundation + Memorial City Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** VEKT stops being hard-wired to Silver Street. A climber can pick a gym from the map's app bar, and Memorial City is a real, playable gym imported from Plastic.

**Architecture:**
- A shared gym registry (`@vekt/shared`) names the gyms.
- The worker's gym-tied routes take a `gym` slug. The personal routes (profile, sessions) span every gym.
- The web app holds the selected gym in a context backed by the device.
- A local, read-only Plastic importer turns `gymMap` + `wallsForGym` + `wallset` into the existing `Snapshot` format, so the existing seed path builds Memorial exactly the way it built Silver Street.

**Tech Stack:**
- npm workspaces
- worker: Hono + Cloudflare D1 (vitest)
- web: Vite + React 19 + TanStack Router/Query (vitest, Playwright)
- tools: `tsx`

**Spec:** `docs/superpowers/specs/2026-11-27-multi-gym-design.md`. This plan is build steps 1–2. Steps 3–6 (Katy boulders, Katy ropes, one league across gyms, live sync) each get their own plan.

## Global Constraints

- **Plastic is read-only.** Only these queries: `gymMap`, `wallsForGym`, `wallset`, `circuitsForGym`, `allGrades`, `tags`; never a mutation.
- **Plastic auth:**
  - POST `https://set.plastick.rocks/api/user/refresh-token` with `{refresh_token}` and the headers `origin: https://set.plastick.rocks`, `referer: https://set.plastick.rocks/`, and a desktop Chrome `user-agent`.
  - The token is `PLASTIC_REFRESH_TOKEN`, read from `apps/worker/.dev.vars`.
  - Never print, log or write the refresh or bearer token anywhere.
- **Local D1 only.** No deploy, push, merge, remote D1 migration or `--apply`.
- **Plastic gym ids and slugs:**

  | VEKT slug | Plastic id | Plastic slug |
  |---|---|---|
  | `sst` | 37 | momentumsilverstreet |
  | `memorial` | 1331 | momentummemorialcity |
  | `katy` | 40 | momentumkaty |

- **Display names:** "Silver Street", "Memorial City", "Katy".
- **The gym map frame is 1000×600.** Each wall's own drawing is 500×300.
- **Exclude by Plastic wall id:**
  - Memorial: "kaya grade list".
  - Katy: Speed Wall, Left Horseshoe, Right Horseshoe and The O.I. Katy is in the registry now but imported in a later plan.
- **Copy:** sentence case, no `//` separators, design tokens only, text 12 px or larger, touch targets 44 px or larger.
- **Done means checked like a climber:** in the browser pane at 390 px and 1440 px, with no console errors, with a screenshot of the end state (CLAUDE.md).
- **Commits:** explicit paths only (never `git add -A`), on branch `multi-gym` cut from `loop/harden-2026-11-26` in the loop worktree. Never use bare `git stash`.

## Review Focus

- **Sends queued offline before this update** carry no gym. They must still post, to Silver Street, and must not be dropped. (Task 7, test `legacy queued send without gym posts to sst`.)
- **An unknown gym in the API** (`?gym=nonsense`) answers 404 `gym_not_found`. It must not return a 500 or quietly serve Silver Street. (Task 2, test `unknown gym is 404`.)
- **Device storage that throws or is empty** (private mode): the app still opens on Silver Street and the picker still works. (Task 5, test `storage that throws falls back to sst`.)
- **Seeding Memorial must never touch Silver Street's walls or climbs, even when a wall name repeats across gyms.** (Task 3, test `memorial seed leaves sst walls alone`.)
- **A deep link to a gym that isn't seeded yet** (`/tv/katy`, or `?gym=katy` on the map) shows the designed not-found state, not a crash. (Task 5, e2e `unseeded gym shows not found`.)

---

### Task 1: Shared gym registry

**Files:**
- Create: `packages/shared/src/gyms.ts`
- Modify: `packages/shared/src/index.ts`, to re-export it.
- Test: `packages/shared/src/gyms.test.ts`

**Interfaces:**
- Produces:
  - `type GymSlug = 'sst' | 'memorial' | 'katy'`
  - `type Discipline = 'boulder' | 'rope'`
  - `interface GymInfo { slug: GymSlug; name: string; plasticId: string; plasticSlug: string; lat: number; lng: number; disciplines: Discipline[]; excludeWallIds: string[] }`
  - `const GYMS: readonly GymInfo[]`, in the order sst, memorial, katy
  - `function isGymSlug(s: unknown): s is GymSlug`
  - `function gymInfo(slug: GymSlug): GymInfo`
  - `const DEFAULT_GYM: GymSlug = 'sst'`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_GYM, GYMS, gymInfo, isGymSlug } from './gyms';

describe('gym registry', () => {
  it('lists the three Houston gyms in picker order', () => {
    expect(GYMS.map((g) => [g.slug, g.name, g.plasticId])).toEqual([
      ['sst', 'Silver Street', '37'],
      ['memorial', 'Memorial City', '1331'],
      ['katy', 'Katy', '40'],
    ]);
  });
  it('only Katy has ropes', () => {
    expect(GYMS.filter((g) => g.disciplines.includes('rope')).map((g) => g.slug)).toEqual(['katy']);
  });
  it('validates slugs', () => {
    expect(isGymSlug('memorial')).toBe(true);
    expect(isGymSlug('nonsense')).toBe(false);
    expect(isGymSlug(undefined)).toBe(false);
  });
  it('defaults to Silver Street', () => expect(gymInfo(DEFAULT_GYM).name).toBe('Silver Street'));
});
```

- [ ] **Step 2: Run it and confirm it fails.** `npm test -w packages/shared -- gyms`. Expected: FAIL, because the module isn't found.
- [ ] **Step 3: Implement `gyms.ts`.**
  - **Silver Street** lat/lng: copy from `GYM_META.sst` in `apps/worker/src/db/snapshot.ts` (29.7712244, -95.3774621).
  - **Memorial City** (10516 Katy Fwy, Suite C & D, Houston, TX 77043) and **Katy** (25410 Katy Mills Parkway, Katy, TX 77494): look up lat/lng with OpenStreetMap Nominatim, as SST's were. Cite the source and date in a comment.
  - **`excludeWallIds`:**
    - Memorial: the Plastic id of "kaya grade list".
    - Katy: the ids of Speed Wall, Left Horseshoe, Right Horseshoe and The O.I.
    - Read the ids with the Task 4 tool's `--list-walls` flag. Until Task 4 exists, leave the list empty and fill it in during Task 4.
- [ ] **Step 4: Run it and confirm it passes.** `npm test -w packages/shared -- gyms`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add packages/shared/src/gyms.ts packages/shared/src/gyms.test.ts packages/shared/src/index.ts && git commit -m "feat(gyms): shared registry of the three Houston gyms"`

### Task 2: Worker routes take a gym; personal routes span every gym

**Files:**
- Create: `apps/worker/src/routes/gymParam.ts`
- Modify:
  - `apps/worker/src/routes/me.ts`
  - `apps/worker/src/routes/replay.ts`
  - `apps/worker/src/routes/crew.ts`
  - `apps/worker/src/routes/sessions.ts`
  - `apps/worker/src/routes/inbox.ts`
  - Remove every `GYM_SLUG = 'sst'` constant.
- Test:
  - Create `apps/worker/test/gym-param.test.ts`.
  - Extend `test/me-route.test.ts`, `test/sessions-route.test.ts`, `test/inbox-route.test.ts`, and the replay and crew route tests. Use whichever files exist; match their style.

**Interfaces:**
- Consumes: `isGymSlug`, `DEFAULT_GYM` (Task 1).
- Produces:
  - `type GymRow = { id: string; slug: string; timezone: string; config_json: string }`
  - `async function gymFromQuery(c: Context<{ Bindings: Env }>): Promise<GymRow | Response>`, which reads `?gym=`. A missing value gives `DEFAULT_GYM`. An invalid or unseeded slug gives `c.json({ error: 'gym_not_found' }, 404)`.
- **Gym-tied, take `?gym=`:**
  - `GET /api/me` (tier, grade, gradeSeen)
  - `POST /api/me/grade/seen`
  - `GET /api/replay`
  - The crew held-walls queries in `crew.ts`, including the GymRoom name: `idFromName(gym.slug)`.
- **Personal, across every gym:**
  - **`GET /api/me/profile`:** XP sums `xp_ledger` with no gym filter. Each send's style comes from its own gym's `config_json`.
  - **`GET /api/me/sessions`:** a session is (gym, gym-local day). Each session gains `gym: GymSlug`. `weeks` counts sends across every gym.
  - **`GET /api/me/inbox`:**
    - `new_set`: sets at gyms where the player has any ascent, plus `players.home_gym_id` once Task 5 adds it. Until then, use `sst`.
    - `wall_taken` and `crew_send`: across every gym, and the item `title` names the gym when it isn't the player's selected gym. The `?gym=` param is optional here.
    - `league_week`: unchanged (the per-gym league until the league plan).
- Shared schemas: add `gym: GymSlug` to the session schema in `packages/shared/src/api.ts`.

- [ ] **Step 1: Write the failing tests.**
  - `gym-param.test.ts`:
    - `missing gym is sst`
    - `unknown gym is 404` (`?gym=nonsense` → 404, body `{ error: 'gym_not_found' }`)
    - `valid but unseeded gym is 404` (`?gym=katy` with no row → 404)
  - Route tests, each with a second seeded gym fixture `memorial` (ids prefixed `memorial-`):
    - `me tier follows ?gym=`: a player has BASE at sst and CORE at memorial, and `?gym=memorial` returns CORE.
    - `profile xp spans gyms`: 100 XP at sst plus 120 at memorial gives 220.
    - `sessions split by gym on the same day`: two sends at two gyms on one Chicago day give two sessions with `gym` set.
    - `replay follows ?gym=`
    - `crew walls follow ?gym=`
- [ ] **Step 2: Run them and confirm they fail.** `npm test -w apps/worker -- gym-param me-route sessions-route inbox-route replay crew`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement.** Add `gymFromQuery`, swap each constant for it or drop the gym filter as listed above, and update the shared schema.
- [ ] **Step 4: Run every worker test and the typecheck.** `npm test -w apps/worker && npm run typecheck -w apps/worker && npm test -w packages/shared`. Expected: all PASS.
- [ ] **Step 5: Commit** the touched files by path. Message: `feat(gyms): gym-scoped routes take ?gym=, profile and sessions span gyms`.

### Task 3: Snapshot and seed work for any gym, locally

**Files:**
- Modify:
  - `apps/worker/src/db/snapshot.ts`: `Snapshot.gym.slug: GymSlug`; add `GYM_META.memorial` and `GYM_META.katy`.
  - `tools/import-snapshot.ts`: add `--local`.
- Test: `apps/worker/test/import-snapshot.test.ts` (extend)

**Interfaces:**
- **`GYM_META`:**
  - **memorial:** address `10516 Katy Fwy, Suite C & D, Houston, TX 77043`; timezone `America/Chicago`; hours mon–fri `06:00–23:00`, sat `08:00–22:00`, sun `08:00–20:00`.
  - **katy:** address `25410 Katy Mills Parkway, Katy, TX 77494`; timezone `America/Chicago`; hours mon–fri `08:00–23:00`, sat `08:00–22:00`, sun `08:00–20:00`.
  - Source: momentumclimbing.com/memorial and /katy, read 2026-11-27.
  - `lat`/`lng` equal the Task 1 registry values (assert it in the test).
- **`npm run snapshot:import -- <file> --local`** runs the same guard and seed through `wrangler d1 execute vektclimb-db --local` (cwd `apps/worker`, the state `wrangler dev --local` uses). Without `--local`, the tool refuses and prints that remote needs the owner's yes. Remote use is removed from the default path.

- [ ] **Step 1: Write the failing tests.**
  - `memorial seed leaves sst walls alone`: build seed SQL for a two-wall Memorial snapshot whose wall is named "Zone 1" (the same name as an SST wall). Every `DELETE` statement is scoped to `slug = 'memorial'`, and the wall ids are `memorial-w<id>`.
  - `gym meta matches registry`: for every `GYMS` entry, `GYM_META[slug].lat/lng` equals the registry.
  - `memorial hours`: `GYM_META.memorial.openHours.sat` is `['08:00','22:00']`.
- [ ] **Step 2: Run them and confirm they fail.** `npm test -w apps/worker -- import-snapshot`. Expected: FAIL.
- [ ] **Step 3: Implement** the type change, the meta entries and the `--local` flag.
- [ ] **Step 4: Run them and confirm they pass, with the typecheck clean.** `npm test -w apps/worker -- import-snapshot && npm run typecheck -w apps/worker`.
- [ ] **Step 5: Commit.** `feat(gyms): seed any registered gym, local D1 only`

### Task 4: Read-only Plastic importer

**Files:**
- Create:
  - `apps/worker/src/plastic/place.ts`: pure geometry.
  - `apps/worker/src/plastic/toSnapshot.ts`: pure mapping.
  - `tools/plastic-snapshot.ts`: CLI, network.
- Create the fixture `apps/worker/test/fixtures/plastic-sst-arch.json`. It holds Plastic's Arch `wall_map` and its `gymMap` placement, recorded once with the tool's `--record-fixture Arch` flag. No tokens in it.
- Test: `apps/worker/test/plastic-place.test.ts`, `apps/worker/test/plastic-to-snapshot.test.ts`

**Interfaces:**
- **Consumes:** `Snapshot` (Task 3), `gymInfo` (Task 1).
- **Produces:**
  - `type Placement = { posX: number; posY: number; scaleX: number; scaleY: number; rotate: number }` (rotate in degrees).
  - `function placeOnLayer(p: Pt, at: Placement): Pt`. This is the Konva group transform Plastic uses: scale, then rotate about the group origin, then translate by (posX, posY).
  - `function parsePoints(s: string | null): Pt[]`, which parses `"x,y x,y …"`.
  - `function toSnapshot(input: PlasticGymData, slug: GymSlug, capturedAt: string): Snapshot`. `PlasticGymData` holds the raw `gymMap`, `wallsForGym`, `wallset`-per-wall, `circuitsForGym`, `allGrades` and `tags` responses for one climb type.
- **`toSnapshot` rules:**
  - Only `climb_type_id === '1'` (bouldering) in this plan.
  - Skip walls in `excludeWallIds`, walls with no `wall_map`, and walls with no layer placement.
  - `polyline` = the placed `canvas_points`.
  - `labelAt` = the mean of the placed points.
  - `pin` = the placed climb `location`.
  - `grade` = the `allGrades` name for `grade_id`, as `V<n>` or `V?`.
  - `holdColor` = the circuit's `color`; `holdColor2` = `color_secondary` or null.
  - `wallSetId` = the wall's `wall_set_id`.
  - `setDate` = the wall's `current_set_date`, and the climb's `date_set`.
  - `consensus: null`, `ascentCount: null`.
  - `tagIds`, `stripped` from the climb.
  - Drop climbs with `stripped: true`.
- **CLI:** `npx tsx tools/plastic-snapshot.ts --gym memorial [--list-walls] [--record-fixture <wall name>]`.
  - It reads `PLASTIC_REFRESH_TOKEN` from `apps/worker/.dev.vars`, refreshes once, and runs the reads serially with 300 ms between requests.
  - It writes `data/snapshots/<slug>-<YYYY-MM-DD>.json`.
  - It prints counts only.
  - With `--list-walls` it prints `id  name  climb_type_id` and writes nothing.

- [ ] **Step 1: Record the fixture**, by running `--record-fixture Arch --gym sst` once, then write the failing tests:
  - `placed SST Arch matches the 2026-11-22 snapshot`: `placeOnLayer` over the fixture's `canvas_points` is within 1.0 px of every point of `data/snapshots/sst-2026-11-22.json` wall `Arch` polyline. This pins the transform convention. If rotation or order is wrong it fails.
  - `excluded and unmapped walls are skipped`
  - `stripped climbs are dropped`
  - `grade names map to V labels` (`allGrades` name "V4" → "V4"; unknown → "V?")
  - `hold colours come from circuits`
- [ ] **Step 2: Run them and confirm they fail.** `npm test -w apps/worker -- plastic-`. Expected: FAIL.
- [ ] **Step 3: Implement** `place.ts`, `toSnapshot.ts` and the CLI. The CLI is the only file that touches the network or `.dev.vars`.
- [ ] **Step 4: Run them and confirm they pass.** `npm test -w apps/worker -- plastic-`. Then run `npx tsx tools/plastic-snapshot.ts --gym memorial --list-walls`, put the "kaya grade list" id and Katy's four excluded ids into `GYMS` (Task 1), and re-run `npm test -w packages/shared`.
- [ ] **Step 5: Commit** the tool, the src, the tests, the fixture and `gyms.ts`. Message: `feat(plastic): read-only importer from gymMap/wallsForGym/wallset to Snapshot`.

### Task 5: Web holds the selected gym; screens follow it

**Files:**
- Create:
  - `apps/web/src/gym/GymContext.tsx`
  - `apps/web/src/gym/storage.ts`
  - `apps/web/src/gym/GymFirstRun.tsx`
- Modify:
  - `apps/web/src/main.tsx` or `router.tsx` root: wrap the app in the provider.
  - `screens/Map.tsx`, `screens/Stack.tsx`, `stack/useLeague.ts`, `tv/Tv.tsx`: drop each `SLUG` constant.
  - `router.tsx`: `/tv/sst` becomes `/tv/$slug`.
  - `map/MapStates.tsx`: use `BUNDLED_FLOOR` only when the slug is `sst`.
  - Worker: migration `apps/worker/migrations/0014_home_gym.sql` (`ALTER TABLE players ADD COLUMN home_gym_id TEXT`), mirrored in `src/db/schema.ts`. Set it from `POST /api/me/home-gym { gym }`.
- Test:
  - `apps/web/src/gym/storage.test.ts`
  - `apps/web/e2e/gym-select.spec.ts` (mocked API, like the existing specs)

**Interfaces:**
- **Consumes:** `GYMS`, `isGymSlug`, `DEFAULT_GYM` (Task 1). The routes take `?gym=` (Task 2).
- **Produces:**
  - `function useGym(): { slug: GymSlug; info: GymInfo; setGym(slug: GymSlug): void }`
  - `storage.ts`:
    - `readGym(): GymSlug | null` (key `vekt.gym`)
    - `writeGym(s: GymSlug): void`
    - `readAskCount(): number` (key `vekt.gymAsked`)
    - `bumpAskCount(): void`
    - Every access is wrapped in try/catch.
- **Rules:**
  - **Order of precedence:**
    1. a URL `?gym=` (or the `/tv/$slug` param), which then becomes the remembered gym;
    2. `readGym()`;
    3. `DEFAULT_GYM`.
  - **First-run question.** It shows only when no gym is stored and the ask count is under 2.
    - Copy: title "Which gym do you climb at?", then one 44 px row per gym, using its name.
    - Choosing a row stores the gym, posts `home-gym` if signed in, and closes the question.
    - Dismissing it bumps the count and uses `sst`.
  - Every React Query key that fetches gym data includes the slug.
  - API calls add `?gym=` (or use the existing `/api/gyms/:slug` paths).

- [ ] **Step 1: Write the failing tests.**
  - `storage.test.ts`:
    - `storage that throws falls back to sst`: stub `localStorage.getItem` to throw; `readGym()` returns null and the provider resolves `sst`.
    - `round-trips a slug`
    - `ignores an unknown stored slug`
  - `gym-select.spec.ts`, at 390 and 1280:
    - `first run asks once and remembers`
    - `?gym=memorial opens Memorial City`
    - `unseeded gym shows not found`: the mock returns 404 for `katy`; the map shows its designed not-found state and the TV route does the same.
- [ ] **Step 2: Run them and confirm they fail.** `npm test -w apps/web -- storage` and `npx playwright test apps/web/e2e/gym-select.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and confirm they pass, plus the existing map, stack, tv and shell e2e and all web unit tests.** `npm test -w apps/web && npx playwright test apps/web/e2e/{gym-select,map,stack,tv,shell}.spec.ts`. Fix any spec whose mocks need `?gym=`.
- [ ] **Step 5: Commit.** `feat(gyms): web follows the selected gym; first-run gym question`

### Task 6: Gym picker in the app bar

**Files:**
- Create: `apps/web/src/gym/GymPicker.tsx`
- Modify:
  - `apps/web/src/design/Frame.tsx`: let `title` accept a `ReactNode`, keeping the string case.
  - `screens/Map.tsx`: title `<GymPicker />`.
  - `screens/Crew.tsx`: the held-walls view's title.
- Test: `apps/web/e2e/gym-picker.spec.ts`

**Interfaces:**
- **Consumes:** `useGym` (Task 5).
- **Picker (the approved sketch):**
  - The app-bar title becomes a button reading the gym name plus a caret ("Silver Street ▾"), with accessible name "Gym: Silver Street, change".
  - Tapping it opens a bottom sheet titled "Choose your gym" with one 44 px radio row per gym; the current gym is ticked.
  - Choosing a gym calls `setGym` and closes the sheet; Escape or a backdrop tap closes it without a change.
  - Phosphor duotone `CaretDown` for the caret. No new colours; tokens only.

- [ ] **Step 1: Write the failing e2e**, at 390 and 1280 with a mocked API serving `sst` and `memorial`:
  - `picker opens, lists three gyms with current ticked`
  - `choosing Memorial City redraws the map with Memorial walls` (assert a Memorial wall label is present and an SST-only label is gone)
  - `Escape closes without change`
  - `choice survives reload`
- [ ] **Step 2: Run it and confirm it fails.** `npx playwright test apps/web/e2e/gym-picker.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and confirm it passes, along with the Task 5 e2e set.**
- [ ] **Step 5: Commit.** `feat(gyms): gym picker in the map app bar`

### Task 7: Log queue per gym; wrong-gym prompt

**Files:**
- Modify:
  - `apps/web/src/log/queue.ts`: `QueuedSend` gains `gym: GymSlug`; flush posts one request per gym; drop the `GYM` constant.
  - `apps/web/src/log/useLogQueue.tsx`: enqueue with `useGym().slug`.
  - The log sheet component that shows LOG (find it from `useLogQueue` callers): add the wrong-gym prompt.
- Create: `apps/web/src/gym/nearestGym.ts`
- Test: `apps/web/src/log/queue.test.ts` (extend), `apps/web/src/gym/nearestGym.test.ts`

**Interfaces:**
- **Consumes:** `GYMS` lat/lng (Task 1); `geo.radiusM = 150` from `DEFAULT_CONFIG` in `@vekt/engine`.
- **Produces:** `function nearestGym(fix: { lat: number; lng: number; accuracy?: number }): GymSlug | null`. It returns the gym whose centre is within 150 m, or null.
- **Prompt:**
  - Shown when `nearestGym(position)` is a gym other than the selected one.
  - Copy: "You're at Memorial City." with buttons "Switch to Memorial City" and "Keep Silver Street".
  - Switch calls `setGym`, then logs at the new gym.
  - Keep logs as before; the server marks it unverified, the existing rule.

- [ ] **Step 1: Write the failing tests.**
  - `legacy queued send without gym posts to sst`: an IndexedDB record written in the old shape (no `gym`) flushes in a request with `gym: 'sst'` and is removed after success.
  - `flush posts one batch per gym`: queued sends for sst and memorial give two posts, each with only its own sends.
  - `nearestGym inside 150 m returns that gym`, `nearestGym outside every radius returns null`.
- [ ] **Step 2: Run them and confirm they fail.** `npm test -w apps/web -- queue nearestGym`. Expected: FAIL.
- [ ] **Step 3: Implement** the queue change, `nearestGym` and the prompt.
- [ ] **Step 4: Run them and confirm they pass, plus `npx playwright test apps/web/e2e/log*.spec.ts` (whatever log specs exist).**
- [ ] **Step 5: Commit.** `feat(gyms): log queue keeps each send's gym; wrong-gym prompt`

### Task 8: Import, seed and play Memorial City

**Files:**
- Create: `data/snapshots/memorial-<YYYY-MM-DD>.json` (tool output), `apps/worker/seed/memorial.sql` (generated).

- [ ] **Step 1: Import.** `npx tsx tools/plastic-snapshot.ts --gym memorial`. Expected: about 18 walls and about 200 climbs. "kaya grade list" is absent.
- [ ] **Step 2: Migrate and seed local D1.**
  - `npm run db:migrate:local`, then `npm run snapshot:import -- data/snapshots/memorial-<date>.json --local`.
  - Confirm with `npx wrangler d1 execute vektclimb-db --local --cwd apps/worker --command "SELECT count(*) FROM walls WHERE gym_id='memorial'"`.
  - Confirm SST's wall count is unchanged.
- [ ] **Step 3: Play it like a climber.**
  - Start `loop-worker` and `loop-web` (`.claude/launch.json`).
  - At 390 px and at 1440 px:
    - Open the map, then switch to Memorial City with the picker.
    - Pan the map and open two wall sheets (for example Left 45 and Prow).
    - Log one send. It is expected to land unverified away from the gym.
    - Switch back to Silver Street and confirm its map is untouched.
  - Check the console for errors.
  - Save screenshots to `docs/loop/shots/multigym-memorial-{390,1440}.png`.
- [ ] **Step 4: Run every test.** `npm test && npm run typecheck && npx playwright test`. Expected: all PASS.
- [ ] **Step 5: Commit** the snapshot, seed and screenshots by path. Message: `feat(gyms): Memorial City playable from Plastic`.
