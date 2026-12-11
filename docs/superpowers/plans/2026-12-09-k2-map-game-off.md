# K2 Map and Wall Sheet With the Game Off Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At a gym with the game off, the map, the gym sheet, the wall sheet and the moment after logging show the gym's climbs plainly, with no territory, crews, crown, bounties, XP or tiers.

**Architecture:** Every change branches on `useGameOn()` (from K1, `apps/web/src/gym/useGameOn.ts`). With the game on, every screen renders exactly as before. With it off, `screens/Map.tsx` hands the map no territory and forces the climb-chip overlay, `map/WallSheet.tsx` lists one plain group, and the tick and payoff moments are skipped in favour of a one-line result in the sheet.

**Tech Stack:** React 19, TanStack Router and Query, motion, Tailwind, vitest + Testing Library, Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §7 (rows Map, Wall sheet, Gym sheet, After logging, Check-in) and §11 row K2.

## Global Constraints

- Game on: no visual or behavioural change. Existing tests and e2e specs keep passing untouched.
- DESIGN.md: plain rows with hairlines, one indigo accent only on what's yours, Remix Line icons, Chivo ≤ 600, copy states facts.
- No new dependencies. No worker changes in this plan.
- Tests: `npx vitest run --root apps/web --maxWorkers=2` and `npm run typecheck` pass.
- Restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --` after test runs.

**Ruling (plan):** §7 puts "done/total on each wall label" on the map. Drawing counts on the isometric wall labels touches `GymMap` rendering, which K4 already rewrites for filters; it moves to K4. K2 shows "3 of 8 sent" in the wall sheet header instead.

## Review Focus

1. **Signed out with the game off**: the map and wall sheet render, rows have no sent ticks, and logging prompts sign-in as today.
2. **Offline with the game off**: the offline notice still shows, and the Walls button still opens the gym sheet (today it needs `live.territory || offline`).
3. **A wall with only ungraded climbs**: the plain list shows them all; nothing is folded away.
4. **Logging three climbs at once with the game off**: one result line ("Logged 3"), no TickMoment, no map flood, the marks clear.
5. **Switching from a game-off gym to a game-on gym in the picker**: the game HUD comes back without a reload.

---

### Task 1: The map with the game off

**Files:**
- Modify: `apps/web/src/screens/Map.tsx`
- Test: `apps/web/src/screens/Map.gameOff.test.tsx` (new; mock `../gym/useGameOn`, `../live/useGymLive`, and the gym query the way existing Map tests do — find them with `grep -rl "MapScreen" apps/web/src`)

**Interfaces:**
- Consumes: `useGameOn(): boolean`
- Produces: nothing new for later tasks

- [ ] **Step 1: Write the failing tests**
  - `'game off: no view switch, crew legend or crown line'`: `queryByRole('radiogroup' | 'tablist')` for the view switch is absent (match `ViewSwitch`'s actual role), no `[data-crown-line]` or equivalent hook the component renders.
  - `'game off: the Walls button shows without live territory'`.
  - `'game on: the view switch is there'` (guards the unchanged path).

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --root apps/web src/screens/Map.gameOff.test.tsx`

- [ ] **Step 3: Implement**

With the game off:
- `view` is forced to `'individual'` (ignore `?view=` and the stored view; don't write the stored view).
- `GymMap` gets `layers={[]}`, `flips={new Map()}`, `territory={undefined}`, `bounties={undefined}`, `crewMap={undefined}`, `keyExtra={undefined}`; `sentIds` stays, so the grade chips show at each climb's spot with sent ones ticked.
- The HUD block (ViewSwitch, MapHeader, CrownLine, CrewLegend) and `SinceLastVisit` don't render.
- The Walls tool button shows whenever no wall or sheet is open.
- `GymSheet` gets `territory={undefined}`, `bounties={[]}`, `crewMap={undefined}`; if it then shows empty holder sections, add a `game={false}` prop that hides them and keeps the wall list and newest sets.
- `TickMoment` and the payoff (`startPayoff`) don't run (see Task 3 for the sheet's line).

- [ ] **Step 4: Run the web tests and typecheck**

Run: `npx vitest run --root apps/web --maxWorkers=2 && npm run typecheck`

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(game): the map with the game off shows climbs, no territory (K2)"
```

### Task 2: The wall sheet with the game off

**Files:**
- Modify: `apps/web/src/map/WallSheet.tsx`
- Test: `apps/web/src/map/WallSheet.gameOff.test.tsx` (new; follow the render setup of the existing WallSheet tests — `grep -rl "WallSheet" apps/web/src --include=*.test.tsx`)

**Interfaces:**
- Consumes: `useGameOn()`; `useSent()` from `apps/web/src/sent/useSent.ts` for sent climb ids
- Produces: nothing new

- [ ] **Step 1: Write the failing tests**
  - `'game off: one list of every climb, left to right, no tier headings'`: with climbs of three tiers, all appear in one list in `spatialIndex` order; no "Harder than" heading and no "Easier and ungraded" toggle.
  - `'game off: no race sentence, duel bar or holder'`.
  - `'game off: a sent climb shows a Sent mark'` (seed `useSent` data with its id).
  - `'game off: the header reads "3 of 8 sent"'` for a wall of 8 climbs with 3 sent; signed out, the line is absent.
  - `'game on: tier groups are unchanged'`.

- [ ] **Step 2: Run them and see them fail**

- [ ] **Step 3: Implement**

With the game off: skip `Sentence`, `SegmentDuel`, `InkDuel`, `HolderMenu`, the stand-in line and bounty lines; render one group labelled "Climbs, left to right on the wall" holding every climb; mark rows whose id is in the sent set with a "Sent" text mark in `text-fg-muted` (no new colour); add the count line under the wall name. Row actions (Log, Flash, + Try, Project) are unchanged.

- [ ] **Step 4: Run the web tests and typecheck**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(game): a plain left-to-right wall list with the game off (K2)"
```

### Task 3: After logging with the game off, and the browser check

**Files:**
- Modify: `apps/web/src/map/WallSheet.tsx` (the result area), `apps/web/src/screens/Map.tsx` (`onLogged`)
- Test: extend `apps/web/src/map/WallSheet.gameOff.test.tsx`

**Interfaces:**
- Consumes: the `LogResult` the sheet already holds after a log; `LogReason` `'game_off'` from K1

- [ ] **Step 1: Write the failing tests**
  - `'game off: logging 3 shows "Logged 3" and no tick moment'`: `onLogged` is not called with a tick run (or Map skips it), the sheet shows a `role="status"` line reading `Logged 3`.
  - `'game off: a queued (offline) log reads "Saved 3, sends when you're back online"'` — use the sheet's existing queued state text if there is one, and assert that instead.

- [ ] **Step 2: Run them and see them fail**

- [ ] **Step 3: Implement**

With the game off, the sheet's result line says `Logged N` after a synced log (N = accepted sends). The map does not open `TickMoment`, `CaptureMoment` or the payoff. The optional tag and grade step (`log/TagStep.tsx`) still opens as it does today, minus any XP text: if it prints XP, hide that line when the game is off.

- [ ] **Step 4: Run the web tests and typecheck**

- [ ] **Step 5: Browser check**

`apps/worker/.dev.vars` gets `GAME_OFF_GYMS=sst` locally (never committed). Start the servers from `.claude/launch.json`. At 390 px and on desktop, as a signed-in dev user at Silver Street: the map with grade chips and no game HUD; open a wall (plain list, "n of m sent"); log two climbs ("Logged 2", no tick moment); open the Walls sheet. Then switch to Memorial (game on) and see the HUD back. Check the console for errors. Save one screenshot per step to the shared notes folder under `kaya-build/k2/`. Remove the `.dev.vars` line and stop the servers.

- [ ] **Step 6: Commit**

```bash
git commit -am "feat(game): a plain result line after logging with the game off (K2)"
```
