# One Holder Per Wall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every wall has one holder that all climbers compete for, scored by the existing grade-relative points. The map stops splitting walls by tier.

**Architecture:** Today `scoreLayers` keys a layer by `${wallId}:${tierAtSend}`, so each wall has up to four holders. This plan keys layers by the wall id alone and drops `tier` from `LayerState`. Then it carries that change outward:
- the engine consumers (bank, territory, crew map, bounties)
- the wire schema
- the worker's gym room, routes and characters
- the web map

Points (`sendPoints`) and tier placement are not touched. Tier now only decides what a send is worth.

**Tech Stack:** TypeScript monorepo:
- `packages/engine` (pure rules, vitest)
- `packages/shared` (zod wire schemas)
- `apps/worker` (Cloudflare Worker, Durable Object `gym-room.ts`, D1)
- `apps/web` (React 19, vitest, Playwright)

**Spec:** `docs/superpowers/specs/2026-12-05-crown-the-gym-design.md` (build order step 1, rules §1, "Changeover").

## Global Constraints

- Points don't change. `cfg.points` stays `{ atTier: 100, flash: 120, stretch: 130, warmup: 25, warmupCapPerWall: 2 }`, and `sendPoints` / `standInTier` are not edited.
- Tier is placed from sends (`placeTier`). It stays on ascents (`tierAtSend`) and in `player_tiers`. It only decides what a send scores.
- "Past 'held to the reset' lines and history keep their tier label as written." Old rows are never rewritten.
- **No D1 migration in this plan.** *(Ruling: layers are computed in the Durable Object, not stored. Every stored `tier` column stays NOT NULL and new rows fill it as each task says.)*
- Characters are always labelled, never paid and never ranked. Nothing here changes that.
- No deploy, push, merge or remote D1 command. Commit per task on branch `claude/crown-the-gym`.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Restore them with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json` before each commit unless the change was meant.
- The whole-repo `npm run typecheck` is expected to fail between Task 1 and Task 5 (consumers not yet moved). Each task's own package typecheck and tests must pass. After Task 5 the whole repo must pass.

## Review Focus

1. **Old `layer_events` rows keyed `wallId:TIER`.** Replay, take-back and history must still find them. They match on `unit` (the wall id), never on `layer_key`. (Task 3 test)
2. **A strong climber on an easy wall.** A V8 climber sending V0–V2 climbs scores 25 for each of the first two only. They can't out-point a V2 climber who sends three at their own tier. (Task 1 test)
3. **A newer climber on a hard wall.** A V1 climber sending a V3 there scores stretch points (130) and can hold the wall. (Task 1 test)
4. **Old cached client payloads, and a new server without `tier`.** `LayerStateSchema` and `TerritorySchema` must parse both. (Task 2 test)
5. **A character's hold cap.** It counts walls held in total (`MAX_PIECES`), not per tier, so characters can't hold four walls per tier, which would now be 16 walls. (Task 4 test)

---

### Task 1: Engine — one layer per wall

**Files:**
- Modify: `packages/engine/src/types.ts` (LayerKey, LayerState)
- Modify: `packages/engine/src/layers.ts:124` (layer key)
- Modify: `packages/engine/src/bank.ts` (`controlIntegral`, `bankWall` champion)
- Modify: `packages/engine/src/territory.ts` (`sectionPodium`, `territorySummary`)
- Modify: `packages/engine/src/crewMap.ts:55`
- Modify: `packages/engine/src/bounties.ts` (`PickArgs.layers`)
- Test: `packages/engine/test/layers.test.ts`, `bank.test.ts`, `territory.test.ts`, `crewMap.test.ts`, `bounties.test.ts`

**Interfaces:**
- Produces:
  - `type LayerKey = string`: the unit id (wall or region id).
  - `LayerState` without `tier`; `key === unit`.
  - `scoreLayers(...)` returns `Map<LayerKey, LayerState>`, keyed by wall id.
  - `latestTierOn(sends: ScoredSend[], userId: string, wallId: string): Tier | null`, exported from `layers.ts`: the `tier` of that user's latest counted send on that wall. Later tasks use it to fill stored `tier` columns.
  - `sectionPodium({ sends, layers, regions, weekStart, endsAt })` with no `tier` argument.
  - `territorySummary({ layers, walls, regions, sideOf, prev, month, monthEndsAt })` with no `tier` argument. Its result has no `tier`. Prev keys become `area:<regionId>` and `gym:<yyyy-mm>`.
  - `PickArgs.layers: Array<{ wallId: string; holder: string | null; top: number; second: number }>`.
  - `BankEvent.tier` is still present.

- [ ] **Step 1: Write the failing tests** in `packages/engine/test/layers.test.ts`:

```ts
describe('one holder per wall', () => {
  const easy = [0, 1, 1, 2, 2].map((g, i) => climb(`e${i}`, 'A', g));
  it('a V8 on easy climbs cannot out-point a V2 at their own tier', () => {
    // APEX player on BASE climbs: warm-ups, 25 each, only 2 count. BASE player: at-tier, 100 each.
    const l = run([
      asc('1', 'strong', easy[0], 'APEX', T0), asc('2', 'strong', easy[1], 'APEX', T0 + 1), asc('3', 'strong', easy[2], 'APEX', T0 + 2),
      asc('4', 'new', easy[3], 'BASE', T0 + 3),
    ], T0 + H, easy).get('A')!;
    expect(l.holder).toBe('new');
    expect(l.standings.find((s) => s.userId === 'strong')!.raw).toBe(50);
    expect(l.standings.find((s) => s.userId === 'new')!.raw).toBe(100);
  });
  it('climbers of different tiers share one layer per wall', () => {
    const m = run([asc('1', 'a', core[0], 'BASE', T0), asc('2', 'b', core[1], 'PRIME', T0 + 1)]);
    expect([...m.keys()]).toEqual(['A']);
    expect(m.get('A')!.standings.map((s) => s.userId).sort()).toEqual(['a', 'b']);
  });
  it('a stretch send scores 130 on the shared wall', () => {
    const hard = [climb('h1', 'A', 5)];
    const l = run([asc('1', 'new', hard[0], 'BASE', T0)], T0 + H, hard).get('A')!;
    expect(l.holder).toBe('new');
    expect(l.standings[0].raw).toBe(130);
  });
});
```

Update the existing `.get('A:CORE')` lookups in that file to `.get('A')`.

In `territory.test.ts`, `bank.test.ts`, `crewMap.test.ts` and `bounties.test.ts`, drop every `tier` argument and `tier` field from layer inputs and outputs. Add to `bank.test.ts`: `it('one champion per wall across tiers')`. Two climbers of different tiers hold wall A one after the other, and exactly one `champ30` event is returned for the set. Its `xp` is `Math.floor(cfg.bank.poolPerClimb * <all climbs on the wall> * cfg.bank.champPct)`, and its `tier` is the champion's `latestTierOn`.

- [ ] **Step 2: Run the tests to check they fail.**
Run: `npm test -w packages/engine`
Expected: FAIL. The new `one holder per wall` cases fail (`get('A')` is undefined).

- [ ] **Step 3: Implement.**
- **`layers.ts`:** key = `s.wallId`. Drop `tier` from the accumulator and the output. Add `latestTierOn`.
- **`bank.ts`:**
  - The shared `pool70` pools stay per tier, exactly as now. *(Ruling: they reward sending climbs in your own band, which is participation, not territory.)*
  - The champion moves out of the tier loop. There is one per wall: the longest controller of layer `wallId`, paid `Math.floor(cfg.bank.poolPerClimb * wallClimbs.length * cfg.bank.champPct)`. Its `tier` is `latestTierOn` for the champion, or the tier band of the wall's hardest climb when that is null.
  - `controlIntegral` keys by wall.
- **`territory.ts`:** remove the `tier` filters and parameters.
- **`crewMap.ts`:** look up `layers.get(s.wallId)`.
- **`bounties.ts`:** hold-wall picks keep running per tier band. A band's candidates are the wall layers whose wall has a climb in that band. *(Ruling: hold bounties stay offered per band, but any climber who holds the wall is the holder.)*

- [ ] **Step 4: Run the tests to check they pass.**
Run: `npm test -w packages/engine && npm run typecheck -w packages/engine`
Expected: PASS, with 0 type errors in the engine.

- [ ] **Step 5: Commit.**
`git commit -am "feat(engine): one layer per wall; tier only scores the send"`

---

### Task 2: Shared — wire schema without tier on layers and territory

**Files:**
- Modify: `packages/shared/src/api.ts:134-202`
- Test: `packages/shared/test/api.test.ts`

**Interfaces:**
- Consumes: Task 1's `LayerState` without `tier`.
- Produces:
  - `LayerStateSchema`:
    - `key` is documented as `<unitId>`.
    - `tier: TierSchema.optional()`, documented as "Older servers sent it; ignore."
  - `TerritorySchema`: `tier: TierSchema.optional()`.
  - `TerritoryStateSchema.territory` stays an array. New servers send exactly one entry. Clients read `territory[0]`.

- [ ] **Step 1: Write the failing test.**

```ts
it('parses a layer with and without tier', () => {
  const base = { key: 'A', unit: 'A', unitKind: 'wall', holder: null, heldPct: 0, contested: false, fading: false, standings: [] };
  expect(LayerStateSchema.parse(base).key).toBe('A');
  expect(LayerStateSchema.parse({ ...base, key: 'A:CORE', tier: 'CORE' }).unit).toBe('A');
});
it('parses territory without tier', () => {
  expect(TerritorySchema.parse({ areas: [], gym: { holder: null, counts: {}, endsAt: 0 } }).areas).toEqual([]);
});
```

- [ ] **Step 2: Run it.** `npm test -w packages/shared`. Expected: FAIL, because `tier` is required.
- [ ] **Step 3: Make the two `tier` fields optional** and update their doc comments.
- [ ] **Step 4: Run it.** `npm test -w packages/shared && npm run typecheck -w packages/shared`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "feat(shared): layers and territory carry no tier"`

---

### Task 3: Worker — gym room, bank, routes on wall layers

**Files:**
- Modify: `apps/worker/src/gym-room.ts`:
  - `HeldPiece`, `PodiumPayout`
  - territory at about line 398
  - `layer_events` insert at about line 536
  - podiums at about line 628
  - hold pay at about line 646
  - held pieces at about line 670
- Modify: `apps/worker/src/sets/lifecycle.ts:130`
- Modify: `apps/worker/src/routes/inbox.ts:67`, `apps/worker/src/inbox/takeBack.ts`, `apps/worker/src/inbox/items.ts`, `apps/worker/src/routes/replay.ts`, `apps/worker/src/routes/log.ts`, `apps/worker/src/routes/me.ts`, `apps/worker/src/bounties.ts`
- Test: `apps/worker/test/` (the existing gym-room, inbox-take-back, replay, lifecycle and bounties tests)

**Interfaces:**
- Consumes: Task 1's `latestTierOn`, `sectionPodium` and `territorySummary` signatures; Task 2's schemas.
- Produces:
  - The live snapshot sends one layer per wall (`key === unit === wallId`) with no `tier`, and `territory` with exactly one entry.
  - `HeldPiece = { userId; wallId; tier }`, one row per wall. `tier` = `latestTierOn` for the holder.
  - `PodiumPayout` has one podium per section. `tier` = the winner's `latestTierOn` on any wall in the section, falling back to their `player_tiers` tier.
  - New `layer_events` rows:
    - `layer_key` = wall id
    - `tier` = `latestTierOn(userId, wallId)` for the event's user, or for a holder-less loss the previous holder's
  - Hold bounty pay: the holder of wall layer `wallId` is paid if they sent on that wall during the week, at any tier.

- [ ] **Step 1: Write the failing tests.**
  - **Gym room:** a BASE and a PRIME climber send on one wall. The snapshot has exactly one layer for that wall, and `territory.length === 1`.
  - **Take-back and replay:** a `layer_events` row seeded with `layer_key = 'A:CORE'`, `unit = 'A'` is still returned as a lost wall and as a replay event.
  - **Lifecycle:** banking a wall with two tiers of climbers writes one `champ30` row.
  - Update the existing assertions that expect per-tier layers or a `territory` array of four.
- [ ] **Step 2: Run them.** `npm test -w apps/worker`. Expected: the new cases fail.
- [ ] **Step 3: Implement** per the Interfaces block.
  - Readers of `layer_events` match on `unit`, not `layer_key`.
  - `TIERS.map(...)` loops over territory and podiums become single calls.
- [ ] **Step 4: Run them.** `npm test -w apps/worker && npm run typecheck -w apps/worker`. Expected: PASS. Typecheck may still fail only in `src/characters.ts`, which Task 4 fixes.
- [ ] **Step 5: Commit.** `git commit -am "feat(worker): one holder per wall in the gym room, bank and inbox"`

---

### Task 4: Worker — characters on wall layers

**Files:**
- Modify: `apps/worker/src/characters.ts` (`decideSends` and its layer reads)
- Test: `apps/worker/test/characters.test.ts`

**Interfaces:**
- Consumes: wall-keyed layers from Task 3.
- Produces: `decideSends` reads one layer per wall.
  - **Unchanged:** `MAX_PIECES` (4), `MAX_SENDS_PER_PIECE` (2), `SEND_EVERY_MS` (20 h), `LEFT_ALONE_MS` (7 d), `STEP_ASIDE_AT` (8) and `ACTIVE_DAYS` (14).
  - **Changed:** `MAX_PIECES` now caps the walls one character holds in total. A character still picks climbs in its own tier, and its sends still score through `sendPoints`.

- [ ] **Step 1: Write the failing test** `it('a character holds at most MAX_PIECES walls in total, across tiers')`. Seed layers where one character already holds 4 walls. `decideSends` picks no send on a fifth wall. Update existing cases that look up `wall:TIER` keys.
- [ ] **Step 2: Run it.** `npm test -w apps/worker -- characters`. Expected: FAIL.
- [ ] **Step 3: Implement** with wall-keyed lookups and a wall-count cap.
- [ ] **Step 4: Run it.** `npm test -w apps/worker && npm run typecheck -w apps/worker`. Expected: PASS, with 0 type errors.
- [ ] **Step 5: Commit.** `git commit -am "feat(characters): hold walls, capped in total"`

---

### Task 5: Web — one map for everyone

**Files:**
- Modify: `apps/web/src/screens/Map.tsx`:
  - the tier state at about line 111
  - the `tierTerritory` lookup at about line 324
  - the layer finds at about lines 430 and 550
  - the header pills at about lines 478–510
- Delete: `apps/web/src/map/TierSelector.tsx` and its test, if one exists
- Modify: `apps/web/src/map/GymMap.tsx:880`, `apps/web/src/stack/FloorMap.tsx:32,60`, `apps/web/src/tv/Tv.tsx`, `apps/web/src/map/WallSheet.tsx`, `apps/web/src/map/model.ts` (`wallReadout`), `apps/web/src/map/IsoWall.tsx`, `apps/web/src/map/GymSheet.tsx`, `apps/web/src/replay/SinceLastVisit.tsx`, `apps/web/src/screens/Profile.tsx`, `apps/web/src/screens/Crew.tsx:483`, `apps/web/src/log/takeLine.ts`, `apps/web/src/map/race.ts`, `apps/web/src/log/queue.ts`, `apps/web/src/map/pendingMarks.ts`
- Test: the matching `*.test.ts(x)` files; `apps/web/e2e/map.spec.ts`, `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Consumes: Task 2's schemas and the Task 3 snapshot (one layer per wall, `territory[0]`).
- Produces:
  - **Layers:** `layerFor(wall) = layers.find((l) => l.unit === wall.id)`. The tier pills and the bracket button are gone from the map header.
  - **Grade chips:** they show every graded climb on the wall, not only the viewer's band. *(Spec: "The map stops filtering by it.")*
  - **Bounties:** still shown only for the viewer's own tier: `b.tier === me.tier`.
  - **Replay:** "Since your last visit" captions drop the tier: "You took Comp Wall from Lena". Older events that carry a tier render the same.
  - **`wallReadout(wall, layer)`:** this loses its `tier` parameter and reads "Comp Wall, 62% held".

- [ ] **Step 1: Write and adjust the failing tests.**
  - **`model.test.ts`:** `wallReadout(wall, layer)` returns `"<name>, 62% held …"` with no tier word.
  - **`SinceLastVisit` caption test:** `caption({ type: 'lost', wall: 'Comp Wall', by: 'Lena', tier: 'CORE' })` returns `'Lena took Comp Wall from you'`.
  - **`e2e/map.spec.ts`:** the map has no tier pills (`getByRole('radiogroup', { name: /bracket/i })` has count 0), and one wall's sheet lists a BASE climber and a PRIME climber in its standings, using a fixture with both.
- [ ] **Step 2: Run them.** `npm test -w apps/web`. Expected: the new assertions fail.
- [ ] **Step 3: Implement.** Remove `tier` state from `Map.tsx`. Every `l.tier === tier` filter becomes a match on `l.unit`. Keep the viewer's tier from `me.data.tier.tier` only for bounties.
- [ ] **Step 4: Run them.**
  - Run: `npm run typecheck && npm test && npx playwright test -c apps/web` from the repo root, then restore screenshots and fixtures.
  - Expected: the whole repo typechecks with 0 errors and all unit tests pass. Playwright passes, apart from tests already failing on `origin/main`; list those, with names.
- [ ] **Step 5: Commit.** `git commit -am "feat(map): one map for every climber; tier pills removed"`

---

### Task 6: Check it the way a climber would

**Files:**
- Modify: `docs/STATUS.md` (In progress row: `claude/crown-the-gym`, step 1 of Crown the gym)

- [ ] **Step 1:** Start the dev server with `preview_start` from `.claude/launch.json`. Open Silver Street signed in with the preview login.
- [ ] **Step 2:** At 390 px and at desktop width:
  - Check that the header has no tier pills.
  - Open a wall sheet and check that its standings mix tiers.
  - Log a send and check that the after-log line reads "Taken" or "N sends to take" without a tier word.
  - Read the console and confirm it has no errors.
- [ ] **Step 3:** Save screenshots of the map and an open wall sheet at both widths under `docs/screenshots/crown/`.
- [ ] **Step 4:** Update the `docs/STATUS.md` In progress table and commit: `git commit -am "docs: STATUS lists one holder per wall in progress"`.
