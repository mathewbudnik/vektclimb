# Territory: two maps — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One set of territory rules under two views. The Individual Map is per band, with no pooling and per-climber section podiums. The Crew Map is whole-gym, with sections held by crews, scored across bands and balanced by a divisor.

**Architecture:**
- The engine gets one per-send scorer (`scoreSends`). Wall layers, section podiums and the Crew Map are all derived from it, so a send's points are computed in one place.
- The Crew Map is a pure engine function (`crewMap`) that GymRoom runs next to `territorySummary`. It is shipped as an optional `crewMap` field on the existing territory payload, so older clients and the TV keep parsing.
- The web gets a Crew Map view that replaces today's crew view behind the existing `ViewSwitch`.

**Tech Stack:** TypeScript, Vitest, Hono on Cloudflare Workers + D1, a Durable Object (GymRoom), React 19, Tailwind v4, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-territory-two-maps-design.md` (approved by the owner on 2026-11-28).

**Precondition (owner's yes needed):**
- This plan builds on branch `gemini-v2` (now `87831c5`, multi-gym merged in: Individual inks, `players.ink`, `ViewSwitch`, `mapViewStorage`, `individualInks`, migration 0020).
- Before Task 1, either `gemini-v2` is merged into `multi-gym`, or this work branches from `gemini-v2`.
- CLAUDE.md forbids merging without the owner's yes, so ask the owner first.
- All file paths and line numbers below are as of `gemini-v2` 5c67093.

## Global Constraints

- Points are unchanged: `points: { atTier: 100, flash: 120, stretch: 130, warmup: 25, warmupCapPerWall: 2 }`. Stand-in climbs are unchanged.
- Fade is unchanged: `shieldHours: 96`, `fadePerDay: 0.1`.
- The new config fields, with these exact defaults:
  - `contestedWithinPoints: 100`
  - `contestedWindowHours: 48`
  - `crew: { repeatShare: 0.3, repeatTaper: [1, 1, 0.7, 0.5, 0.35], repeatRefreshDays: 7 }`
- `contestedWithin` and `thinLayerMin` are deleted from `GymConfig`.
- Bounty eligibility stays `second >= top / 2`. Don't touch it.
- Section podium XP stays 30 / 20 / 10.
- Copy:
  - A group of walls is a "section" ("Zones 6–12 section").
  - A wall keeps its Plastic name ("Zone 8").
  - The "Zones" button becomes "Sections".
  - No player-facing "zone" may mean an area.
  - Code identifiers (`region`, `area`, `zone`) stay.
- Colours:
  - your crew is always indigo `#6F00FF`;
  - other crews use the eight `INKS` (`packages/shared/src/inks.ts`);
  - selection is citron `#E5D849`;
  - indigo and red `#F15060` are never crew inks.
- At most 6 signal kinds per view, and the map key lists exactly the spec's signals table for that view.
- Hard rules (CLAUDE.md):
  - no deploy, push, merge or remote D1 migration without the owner's yes;
  - commit only when the owner has asked for this plan to be executed;
  - nothing is "done" without a browser click-through and a screenshot at 390 px and desktop.

## Review Focus

1. **A climber with no crew on the Crew Map.** They are a side of one. Their section floor uses their own ink (`players.ink` ?? `defaultInk(userId)`), never indigo unless it's the viewer. Covered by a test in Task 5.
2. **A section whose walls are all on fresh sets, or that has no ascents.** It shows "Open", gets no badge initials, and adds nothing to any crew's n. Covered by a test in Task 4.
3. **A wall with `regionId` null.** It scores on the Individual Map and is ignored by `crewMap`, without crashing the region lookup. Covered by a test in Task 4.
4. **A tie on adjusted score after a recompute.** The previous holder keeps the section. A cold GymRoom with no `prev` falls back to the earliest `reachedAt`, then the lower id, and never flip-flops between two recomputes with the same input. Covered by a test in Task 4.
5. **An old saved territory (`tf: 2`) or an old client payload without `crewMap`.** The server rebuilds (format 3). The web falls back to "Crew Map loading" and never crashes on `crewMap` being undefined. Covered by tests in Tasks 5 and 7.

---

### Task 1: Per-send scoring and the new contested rule

Extract the scoring loop from `scoreLayers` so every later rule reads the same per-send points. Remove pooling. Replace the contested rule.

**Files:**
- Modify: `packages/engine/src/types.ts` (GymConfig: remove `contestedWithin` and `thinLayerMin`; add `contestedWithinPoints`, `contestedWindowHours`, `crew`)
- Modify: `packages/engine/src/config.ts:24-25`
- Modify: `packages/engine/src/layers.ts` (all of it)
- Modify: `packages/engine/src/bank.ts:3,77` and `apps/worker/src/sets/lifecycle.ts:5,130` (`layerUnitFor` → the wall id)
- Test: `packages/engine/test/layers.test.ts`, `packages/engine/test/bank.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ScoredSend = {
    ascent: Ascent; wallId: string; setId: string; tier: Tier;   // tier = a.tierAtSend
    kind: 'first' | 'repeat';
    points: number;          // first: sendPoints after the warm-up cap; repeat: 0
    firstPoints: number;     // repeat: the points this user's first send of the climb scored; first: = points
    at: number;              // activityAt (turf flip clamp)
  };
  export function scoreSends(args: { ascents: Ascent[]; climbs: Climb[]; cfg: GymConfig; turfStartAt: Record<string, number | null> }): ScoredSend[];
  export function scoreLayers(args: { ascents; climbs; walls; cfg; now; turfStartAt }): Map<LayerKey, LayerState>; // signature unchanged
  ```
- `LayerState.unit` is always the wall id from now on. `layerUnitFor` is deleted.
- `Standing.reachedAt` keeps its meaning: the time of the last point-earning send.

- [ ] **Step 1: Write the failing tests** in `layers.test.ts`. Delete or rewrite every test that asserts pooling (search for `thinLayerMin` and `regionId` units).

```ts
test('no pooling: a wall with 1 climb at a tier is its own layer', () => {
  // wall w1 in region r1 has one CORE climb; one CORE send
  expect([...layers.keys()]).toEqual(['w1:CORE']);
});
test('one send never takes more than one wall', () => {
  // region r1 = w1..w7, each with 1 BASE climb; one BASE send on w1
  expect([...layers.values()].filter((l) => l.holder === 'u1')).toHaveLength(1);
});
test('contested: challenger within 100 live points who sent in the last 48h', () => {
  // holder u1 300 pts; u2 220 pts, last point-earning send 47h before now
  expect(layer.contested).toBe(true);
});
test('not contested once 48h pass since the challenger\'s last scoring send', () => {
  // same, u2's last send 49h ago
  expect(layer.contested).toBe(false);
});
test('not contested when the gap is over 100', () => {
  // u1 300, u2 199, sent 1h ago
  expect(layer.contested).toBe(false);
});
test('a repeat does not keep a wall contested', () => {
  // u2 within 100, scoring send 49h ago, repeat 1h ago
  expect(layer.contested).toBe(false);
});
test('a repeat refreshes fade at most once per 7 days', () => {
  // u1 first send day 0; repeats on day 5 and day 8; now = day 12
  // day 5 refresh counts, day 8 doesn't (within 7 days of day 5): lastActivityAt === day5
  expect(standing.lastActivityAt).toBe(day(5));
});
test('scoreSends: a repeat carries the first send\'s points', () => {
  // flash at tier (120), then a repeat
  expect(sends.map((s) => [s.kind, s.points, s.firstPoints])).toEqual([['first', 120, 120], ['repeat', 0, 120]]);
});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm -w packages/engine test -- layers`
Expected: FAIL (`scoreSends` is not exported, and pooled keys like `r1:CORE` appear).

- [ ] **Step 3: Implement.**
  - `scoreSends` is the current dedup, warm-up cap and stand-in loop (layers.ts:58–113), returning rows instead of touching accumulators.
  - `scoreLayers` folds those rows. Keyed on `${wallId}:${tier}`:
    - a first send touches as today;
    - a repeat touches only where the user already has a standing, and only moves `last` when `at - lastRepeatRefresh >= crew.repeatRefreshDays` days (track `lastRepeatRefresh` per acc, starting at −∞).
  - Contested: `top.live > 0 && standings.slice(1).some((s) => top.live - s.live <= cfg.contestedWithinPoints && now - s.reachedAt <= cfg.contestedWindowHours * HOUR_MS && s.live > 0)`.
  - `bank.ts` and `lifecycle.ts` key layers by `${wallId}:${tier}`.

- [ ] **Step 4: Run the engine and worker tests**

Run: `npm -w packages/engine test && npm -w apps/worker test -- bank lifecycle gym-room`
Expected: PASS. Fix any worker test that asserted a region-keyed layer by switching it to the wall key.

- [ ] **Step 5: Commit**

```bash
git add packages/engine apps/worker/src/sets/lifecycle.ts apps/worker/test
git commit -m "feat(engine): per-send scoring, no pooling, contested = within 100 in 48h"
```

---

### Task 2: Worker and web follow the end of pooling

Everything that read a region-keyed layer now reads the wall's own layer.

**Files:**
- Modify: `apps/worker/src/gym-room.ts` (`TERRITORY_FORMAT = 3` at :14; `holdBountiesAt` :568–572 drops the region fallback; `toDto` keeps `unitKind: 'wall'`)
- Modify: `apps/worker/src/bounties.ts:41-46` (wall layer only)
- Modify: `packages/engine/src/territory.ts:54-57` (`heldBy` reads `layerOf.get(wallId)` only)
- Modify: `apps/web/src/map/IsoWall.tsx:153`, `apps/web/src/map/model.ts:69`, `apps/web/src/map/race.ts:32` (remove the "pooled" and "Held as part of" copy)
- Test: `apps/worker/test/gym-room.test.ts`, `apps/worker/test/bounties.test.ts`, `apps/web/src/map/race.test.ts`, `apps/web/src/map/model.test.ts`

**Interfaces:**
- Consumes: Task 1's wall-only layer keys.
- Produces: `TERRITORY_FORMAT = 3`. A stored `tf < 3` rebuilds on load. Follow the pattern from commit ad9da7a.

- [ ] **Step 1: Write the failing tests.**
  - `gym-room.test.ts`: "a saved territory with tf 2 is rebuilt on load". Seed storage with `tf: 2`, call `getState`, and expect the stored `tf` to be 3.
  - `race.test.ts`: "no wall sentence mentions its area". `raceSentence(...)` never matches `/part of|with its area|pooled/`.
- [ ] **Step 2: Run them and confirm they fail:** `npm -w apps/worker test -- gym-room && npm -w apps/web test -- race model`.
- [ ] **Step 3: Implement the edits listed under Files.**
- [ ] **Step 4: Run** `npm test` at the repo root and `npm run typecheck` (or `npx tsc -b`). Expected: all pass, with no references to `layerUnitFor`, `thinLayerMin` or `contestedWithin` left (`grep -rn` returns nothing outside `docs/`).
- [ ] **Step 5: Commit** `fix(territory): walls are their own layers everywhere`.

---

### Task 3: Section podiums by climber

**Files:**
- Modify: `packages/engine/src/territory.ts`: add `sectionPodium`; delete `zonePodium` and `ZONE_PODIUM_XP` once there are no callers.
- Modify: `apps/worker/src/gym-room.ts:516-555` (`podiumAt`)
- Test: `packages/engine/test/territory.test.ts`, `apps/worker/test/league.test.ts` (or wherever `podiumAt` is covered: `grep -rn podiumAt apps/worker/test`)

**Interfaces:**
- Consumes: `scoreSends` and `scoreLayers` (Task 1).
- Produces:
  ```ts
  export function sectionPodium(args: {
    sends: ScoredSend[]; layers: Map<LayerKey, LayerState>;
    regions: Array<{ id: string; wallIds: string[] }>;
    tier: Tier; weekStart: number; endsAt: number;
  }): Array<{ regionId: string; userId: string; place: 1 | 2 | 3; xp: 30 | 20 | 10; points: number }>;
  ```
  - A climber's points in a section = Σ `points` of their `kind: 'first'` sends with `weekStart <= ascent.effectiveAt < endsAt`, on that section's walls, at `tier`. Each send is multiplied by the climber's `multiplier` on that wall's layer at `endsAt` (or 1 if there's no standing).
  - Rank by points descending, then the earliest last-scoring send in the week, then the lower userId.
  - A climber needs points > 0 to place, which is the "sent that week" guard.
- `PodiumPayout` is unchanged. `podiumAt` now pays per climber: crews are no longer read for podiums.

- [ ] **Step 1: Write the failing tests** in `territory.test.ts`:

```ts
test('section podium ranks climbers by points that week, not crews by walls', () => {
  // r1 = w1,w2. Week sends at CORE: ann 230 (100 + 130), bo 100, cy 25. Cy and ann share a crew (irrelevant).
  expect(podium.map((p) => [p.userId, p.place, p.xp])).toEqual([['ann', 1, 30], ['bo', 2, 20], ['cy', 3, 10]]);
});
test('sends before weekStart do not count toward the podium', () => {
  expect(podium.find((p) => p.userId === 'old')).toBeUndefined();
});
test('repeats never place a climber on the podium', () => {
  expect(podium).toEqual([]);
});
```

- [ ] **Step 2: Run** `npm -w packages/engine test -- territory`. Expected: FAIL (`sectionPodium` is not exported).
- [ ] **Step 3: Implement `sectionPodium`, then rewrite `podiumAt`** to call it for each `TIERS` tier with `standingsAt(endsAt)`'s ascents. The `prevAt:` snapshot is no longer needed by `podiumAt`. Keep `snapshotPrevHolders`, because Task 5 uses it for the crew gym title.
- [ ] **Step 4: Run** `npm -w packages/engine test && npm -w apps/worker test`. Expected: PASS. Update any worker podium test whose expectations assumed crew ranking.
- [ ] **Step 5: Commit** `feat(divisions): section podiums rank climbers by points that week`.

---

### Task 4: The Crew Map rules (engine)

**Files:**
- Create: `packages/engine/src/crewMap.ts`; export it from `packages/engine/src/index.ts`
- Test: `packages/engine/test/crewMap.test.ts`

**Interfaces:**
- Consumes: `ScoredSend`, `scoreLayers`'s standings (for the per-wall, per-tier fade multiplier), and `partsIn` / `localMidnight` (for the gym-day).
- Produces:
  ```ts
  export type CrewSection = {
    regionId: string;
    holder: string | null;            // side id; null = open
    contested: boolean;
    challenger: string | null;        // the runner-up side when contested
    standings: Array<{ side: string; raw: number; repeat: number; adjusted: number; held: number }>; // best first
    contributions: Array<{ userId: string; side: string; points: number }>; // live + repeat points, this section's current sets
  };
  export type CrewMap = { sections: CrewSection[]; gym: { holder: string | null; counts: Record<string, number>; endsAt: number } };
  export function crewMap(args: {
    sends: ScoredSend[]; layers: Map<LayerKey, LayerState>;
    walls: Wall[]; regions: Array<{ id: string; wallIds: string[] }>;
    sideOf: (userId: string) => string; prev: Map<string, string>;
    cfg: GymConfig; now: number; timeZone: string; month: string; monthEndsAt: number;
  }): CrewMap;
  ```
  - prev keys: `crew:${regionId}` for a section and `crewgym:${month}` for the gym.

Rules to implement (from the spec):
- **Live points:** Σ over every layer whose wall is in the section, every band, of each standing's `live`, credited to `sideOf(userId)`.
- **Repeat points:** each `kind: 'repeat'` send in the section on a current set scores `firstPoints × crew.repeatShare × taper[min(n, 4)]`.
  - n is the user's 0-based repeat count on that wall that gym-day (a day starts at `localMidnight` in `timeZone`).
  - The result is multiplied by the user's fade multiplier on that wall's layer at that tier (1 if there's no standing).
- **raw** = live + repeat.
- **Allocation (ruled 2026-11-28, replaces the two-pass rule):** every side starts at held 0. Repeatedly, over all open sections and every side with raw > 0 there, take the pair with the highest `raw / (held[side] + 1)`; that side holds that section and `held[side]++`. Ties on the quotient: the side matching `prev.get('crew:'+id)` for that section, then the earliest `reachedAt` among the side's standings in that section, then the lower side id, then the lower regionId.
  - `adjusted`: the holder's = raw / held[holder] (final count); every other side's = raw / (held[side] + 1). `held` in standings = the final count. Standings sort: holder first, then adjusted descending.
- **Contested:** the runner-up's `holder.adjusted - runnerUp.adjusted <= cfg.contestedWithinPoints`, and some member of the runner-up side has a send (first or repeat) in the section with `now - at <= contestedWindowHours`.
- **Edge cases:** walls with `regionId` null are skipped. A section with no raw > 0 is `holder: null` and adds nothing to n.
- **Gym:** counts = sections held per side. holder = the most sections; a tie keeps `prev.get('crewgym:'+month)`, then the earliest reachedAt.

- [ ] **Step 1: Write the failing tests** in `crewMap.test.ts`:

```ts
test('a V2 and a V8 climber each with one at-band send add the same 100', () => {
  expect(section.standings[0]).toMatchObject({ side: 'crewA', raw: 200 });
});
test('a repeat scores 30% of its first value toward the crew map only', () => {
  // first send 100, one repeat same day
  expect(section.standings[0]!.repeat).toBeCloseTo(30);
  expect(layers.get('w1:CORE')!.standings[0]!.live).toBe(100);
});
test('repeat taper per wall per gym-day: 100, 100, 70, 50, 35, 35%', () => {
  // six repeats of a 100-pt climb on one wall, same local day
  expect(section.standings[0]!.repeat).toBeCloseTo(30 * (1 + 1 + 0.7 + 0.5 + 0.35 + 0.35));
});
test('the taper restarts after local midnight in the gym time zone', () => {
  // America/Chicago; repeats at 23:30 and 00:30 local both count as the 1st of their day
  expect(section.standings[0]!.repeat).toBeCloseTo(60);
});
test('holding more costs more: raw / sections held', () => {
  // crewBig raw 900 in s1, 800 in s2, 300 in s3; crewSmall raw 250 in s3
  // big takes s1 (900), s2 (800/2=400); s3: big 300/3=100 < small 250/1 → small holds s3
  expect(map.sections.find((s) => s.regionId === 's3')!.holder).toBe('crewSmall');
});
test('a big crew does not sweep the gym on headcount (11-23 simulation)', () => {
  // 6 sections, crew of 8 vs two crews of 3, even per-climber output (fixture from the simulation)
  expect(map.gym.counts.big).toBe(4); // trimmed, not inverted (two-pass gave 0) and not a sweep
  expect(Object.values(map.gym.counts).reduce((a, b) => a + b, 0)).toBe(6);
});
test('contested section: runner-up within 100 adjusted and sent there in 48h', () => {
  expect(section).toMatchObject({ contested: true, challenger: 'crewB' });
});
test('a repeat keeps a section contested (activity), unlike a wall', () => {
  expect(section.contested).toBe(true);
});
test('a tie on adjusted keeps the previous holder', () => {
  expect(crewMap({ ...args, prev: new Map([['crew:s1', 'crewB']]) }).sections[0]!.holder).toBe('crewB');
});
test('the same input twice gives the same holders (no flip-flop without prev)', () => {
  expect(crewMap(args)).toEqual(crewMap(args));
});
test('a section with no scoring sends is open and adds nothing to n', () => {
  expect(open).toMatchObject({ holder: null, contested: false });
});
test('a wall with no region is ignored on the crew map', () => {
  expect(() => crewMap(argsWithNullRegion)).not.toThrow();
});
test('a crewless climber is a side of one', () => {
  expect(section.holder).toBe('solo-user-id');
});
test('gym title: most sections; a tie keeps last recompute\'s holder', () => {
  expect(map.gym.holder).toBe('crewA');
});
```

- [ ] **Step 2: Run** `npm -w packages/engine test -- crewMap`. Expected: FAIL (the module isn't found).
- [ ] **Step 3: Implement `crewMap`** following the rules above.
  - Build the simulation fixture for the "doesn't sweep" test from `docs/` 11-23 simulation numbers: `grep -rln "41%" docs/`.
  - If no fixture is reusable, write one: 6 sections × 4 walls, a crew of 8 and two crews of 3, each climber 2 at-band sends a week spread round-robin. Assert the 8-crew holds at most half the sections.
- [ ] **Step 4: Run** `npm -w packages/engine test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): crew map — sections by crew, repeat stream, held-count divisor`.

---

### Task 5: Crew ink and the crew map on the wire

**Files:**
- Create: `apps/worker/migrations/0021_crew_ink.sql`. One line, `ALTER TABLE crews ADD ink text;`, plus a comment mirroring 0020. Local only: apply it with `npx wrangler d1 migrations apply DB --local`. The remote apply needs the owner's yes.
- Modify: `apps/worker/src/db/schema.ts` (crews: `ink: text('ink')`)
- Modify: `apps/worker/src/routes/crew.ts`: add `POST /api/crew/ink`
- Modify: `packages/shared/src/api.ts:164-168` (`TerritoryStateSchema` gets an optional `crewMap`)
- Modify: `apps/worker/src/gym-room.ts` (`computeTerritory`, `readCrews`, `TERRITORY_FORMAT` stays 3 from Task 2)
- Test: `apps/worker/test/crew.test.ts`, `apps/worker/test/gym-room.test.ts`, `packages/shared/src/api.test.ts`

**Interfaces:**
- Consumes: `crewMap`, `CrewMap` (Task 4).
- Produces:
  ```ts
  // packages/shared/src/api.ts
  export const CrewMapSchema = z.object({
    sections: z.array(z.object({
      regionId: z.string(), name: z.string(),
      holder: z.string().nullable(), contested: z.boolean(), challenger: z.string().nullable(),
      standings: z.array(z.object({ side: z.string(), raw: z.number(), repeat: z.number(), adjusted: z.number(), held: z.number() })),
      contributions: z.array(z.object({ userId: z.string(), side: z.string(), displayName: z.string(), points: z.number() })),
    })),
    gym: z.object({ holder: z.string().nullable(), counts: z.record(z.string(), z.number()), endsAt: z.number() }),
  });
  // TerritoryStateSchema gains: crewMap: CrewMapSchema.optional()
  // sides entries gain: ink: InkIdSchema.nullable().optional()   // crew: crews.ink; solo: players.ink; null = hidden/none
  export type CrewMapDTO = z.infer<typeof CrewMapSchema>;
  ```
  - Scores are rounded to 0.1.
  - `contributions` are cut to the top 8 per section, which is `CREW_MAX_MEMBERS`. Names come from `this.names` (the same `fillNames` path, so a hidden climber shows as their hidden name).
- `POST /api/crew/ink` takes body `{ ink: InkId }`.
  - It sets `crews.ink` for the caller's crew; any member may set it.
  - Response: 200 `{ ok: true }`; 400 `{ error: 'invalid', field: 'ink' }`; 409 `{ error: 'no_crew' }`.
  - Then call `forgetEverywhere` like `/api/me/ink` does (me.ts:138–152), so live maps re-read it.

- [ ] **Step 1: Write the failing tests.**
  - `crew.test.ts`:
    - "a member sets the crew ink";
    - "an unknown ink is 400";
    - "no crew is 409";
    - "indigo is not an ink" (posting `'indigo'` gives 400).
  - `gym-room.test.ts`:
    - "state carries a crewMap: a section held by a crew, with its name and the crew's ink in sides";
    - "a crewless climber's side carries their own ink".
  - `api.test.ts`: "a territory payload without crewMap still parses".
- [ ] **Step 2: Run** `npm -w apps/worker test -- crew gym-room && npm -w packages/shared test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `computeTerritory` runs `scoreSends` once (share it with `scoreLayers` by passing the rows through `recompute`). Then it calls `crewMap` with `prev` from `this.prevHolders`, and writes back `crew:*` / `crewgym:*` keys exactly as `area:*` keys are written (gym-room.ts:342–348).
  - `readCrews` also selects `c.ink`.
  - Solo inks come from `this.inks`.
  - Section names use `markerName(region.name)` semantics on the client. The server sends the raw region name, as `areas[].name` does.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(crew-map): crew ink and the crew map in the territory payload`.

---

### Task 6: The Crew Map view (web)

The crew side of `ViewSwitch` becomes the Crew Map and the default. The TV route (`/tv`) is untouched.

**Files:**
- Create: `apps/web/src/map/crewMapView.ts`. It holds pure helpers:
  ```ts
  export function sectionInk(side: string | null, viewerSide: string | null, sides: TerritoryState['sides']): string | null; // indigo for viewerSide, else inkHex(sides[side].ink ?? defaultInk(side)); null when open
  export function sectionBadge(s: CrewMapDTO['sections'][number], viewerSide: string | null, sides): { initials: string | null; name: string; line: 'holds' | 'Contested' | 'Open'; ink: string | null; challengerInk: string | null };
  export function crewHeader(map: CrewMapDTO, viewerSide: string | null, sides): string; // "Low Tide holds 3 of 6 sections" | "Nobody holds a section yet" | "No crew holds a section yet"
  export function crewLegend(map: CrewMapDTO, sides): Array<{ side: string; name: string; ink: string; held: number }>;
  export function individualHeader(layers: LayerStateDTO[], viewerId: string, tier: Tier): string; // "4 held · 2 contested"
  ```
  - `line: 'holds'` renders as `${name} holds`.
- Modify: `apps/web/src/map/FloorZones.tsx`. Take `fills: Record<regionId, { ink: string; challengerInk?: string }>`: a solid halftone tint for the holder, or a linear blend of the two inks when contested. Reuse `blendStops` from print.tsx.
- Modify: `apps/web/src/map/AreaMarkers.tsx` and `apps/web/src/map/areaPlacement.ts`:
  - one badge per section, placed inside the section's floor polygon (`avoidWalls` already exists; anchor to the polygon centroid, not the walls' bbox);
  - contested = a split circle with crossed swords in both inks (the existing sword icon from `apps/web/src/design/icons.tsx`);
  - open = a dashed circle;
  - selected = a citron `#E5D849` ring.
- Modify: `apps/web/src/map/IsoWall.tsx`:
  - accept `plain: boolean`: outline and paper faces, no territory ink;
  - selection top is citron for both views (replacing the indigo ring at :217 and the dashed indigo selection outline);
  - hold pins: a circle in `c.holdColor` with a 1.5 px paper `#F4F3EE` ring (:224); the face carries no per-climb hold stripe (`ClimbBand` at :69 is removed from faces).
- Modify: `apps/web/src/map/GymMap.tsx` and `apps/web/src/screens/Map.tsx:69-110,279-336`. When `view === 'crew'`:
  - no `TierSelector`;
  - walls `plain`;
  - floors and badges from `live.territory.crewMap`;
  - the header shows `crewHeader`;
  - the legend shows `crewLegend`;
  - while `crewMap` is undefined, the header reads "Crew Map loading".
- Modify: the same two files, for `view === 'individual'`:
  - floors stay blank and there are no section badges (`AreaMarkers` is not rendered); only bounty badges show;
  - the header reads `individualHeader(layers, viewerId, tier)`, which gives "4 held · 2 contested" (with "· 0 contested" dropped).
- Modify: `apps/web/src/map/IsoWall.tsx` and `apps/web/src/map/StateGlyph.tsx`. Fade shows only as thinner halftone, so remove the hourglass glyph and the fading hatch from walls in both views. The stripped-wall dash stays: that's a set state, not fade.
- Modify: `apps/web/src/map/mapViewStorage.ts` (default `'crew'` already); `ViewSwitch` labels stay "Crew" and "Individual".
- Test: `apps/web/src/map/crewMapView.test.ts`, `apps/web/src/map/print.test.ts`, `apps/web/src/map/areaPlacement.test.ts`

**Interfaces:**
- Consumes: `CrewMapDTO`, `TerritoryState['sides'][x].ink` (Task 5), and `INKS`, `inkHex`, `defaultInk`, `INDIGO` (`packages/shared/src/inks.ts`).
- Produces: `viewerSide = me.crew?.id ?? me.id`. Read it from the same `me` query Map.tsx already uses. If `me` has no crew field, use `useCrew()` from `../crew/useCrew`.

- [ ] **Step 1: Write the failing tests** in `crewMapView.test.ts`:

```ts
test('your crew\'s section is indigo whatever its picked ink', () => expect(sectionInk('c1', 'c1', sides)).toBe('#6F00FF'));
test('another crew uses its picked ink, or its default from the id', () => {
  expect(sectionInk('c2', 'c1', { c2: { name: 'Low Tide', crew: true, ink: 'teal' } })).toBe('#00838A');
  expect(sectionInk('c3', 'c1', { c3: { name: 'X', crew: true, ink: null } })).toBe(inkHex(defaultInk('c3')));
});
test('an open section has no ink and a dashed badge', () => expect(sectionBadge(open, 'c1', sides)).toMatchObject({ initials: null, line: 'Open', ink: null }));
test('a contested section names both inks', () => expect(sectionBadge(fight, 'c1', sides)).toMatchObject({ line: 'Contested', challengerInk: '#00838A' }));
test('header: "Low Tide holds 3 of 6 sections"', () => expect(crewHeader(map, 'c2', sides)).toBe('Low Tide holds 3 of 6 sections'));
test('individual header counts your held and contested walls on this band', () => expect(individualHeader(layers, 'me', 'CORE')).toBe('4 held · 2 contested'));
test('no crew word "zone" in any crew map copy', () => expect(JSON.stringify([crewHeader(map, null, sides), sectionBadge(fight, null, sides)])).not.toMatch(/zone(?!s? \d)/i));
```

  Also add to `areaPlacement.test.ts`: "a section badge sits inside its own floor polygon, never over another section's walls", using the SST fixture regions.

- [ ] **Step 2: Run** `npm -w apps/web test -- crewMapView areaPlacement print`. Expected: FAIL.
- [ ] **Step 3: Implement the helpers, then wire the components as listed under Files.**
- [ ] **Step 4: Run** `npm -w apps/web test && npm -w apps/web run build`. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Commit** `feat(map): the Crew Map — section floors in crew ink, one badge per section, plain walls`.

---

### Task 7: Sheets, key and words

**Files:**
- Modify: `apps/web/src/map/MapKey.tsx`. It takes `view: MapView` and lists exactly the spec's signals table rows for that view. The copy:
  - Individual:
    - "Wall ink — who holds the wall"
    - "Darker dots — held more strongly; it thins as the holder fades"
    - "Two inks and swords — someone is within one send of taking it"
    - "Pins — the climbs, in their hold colour"
    - "Yellow — what you've selected"
    - "Bounty — a wall worth extra XP this week"
  - Crew:
    - "Floor ink — the crew holding that section"
    - "Badge — who holds the section, or Open"
    - "Two inks and swords — another crew is within one send of taking it"
    - "Pins — the climbs, in their hold colour"
    - "Yellow — what you've selected"
- Modify: `apps/web/src/map/WallSheet.tsx` and `apps/web/src/map/race.ts`:
  - The lead sentence is "{Holder} holds {Wall} with {n}. You have {m}, {k} send(s) takes it." `k` = ceil((holder − you + 1) / 100), using the copy in `race.ts`.
  - On the Crew Map, add "Counts toward the {section} section."
  - Drop the gap clause when you hold it, and print "Open. One send takes it." when it's unheld.
- Modify: `apps/web/src/map/GymSheet.tsx` and `apps/web/src/map/territoryCopy.ts`. On the Crew Map, the section view shows:
  1. crew standings rows: name, raw, adjusted, sections held;
  2. "What your crew added this set": `contributions` filtered to `viewerSide`;
  3. "Section podium · {band}": this week's podium for the viewer's band. Read it from the existing league/podium endpoint if one serves it; otherwise omit the block and log a Check item in the ledger.
- Modify: `apps/web/src/screens/Crew.tsx`. Add a "Crew ink" row: the eight `INKS` as swatches, posting to `POST /api/crew/ink` (Task 5) and invalidating `CREW_KEY` and the gym state. Show the note "Your crew always looks indigo to you." Model it on the personal ink picker that gemini-v2 added: `grep -rn "api/me/ink" apps/web/src`.
- Copy sweep: rename the "Zones" button to "Sections" (`grep -rn "'Zones'\|>Zones<" apps/web/src`). Every player-facing string where "zone" means an area becomes "section". `areaName.ts` formats "Zones 6–12 section".
- Test: `apps/web/src/map/race.test.ts`, `apps/web/src/map/territoryCopy.test.ts`, `apps/web/src/map/areaName.test.ts`, plus a new `apps/web/src/map/MapKey.test.tsx`

- [ ] **Step 1: Write the failing tests.**
  - "the crew key lists exactly 5 rows and the individual key 6";
  - "wall sentence: Ana holds Zone 8 with 300. You have 220, one send takes it.";
  - "crew wall sheet adds Counts toward the Zones 6–12 section.";
  - "areaName formats a region as 'Zones 6–12 section'";
  - "no rendered GymSheet string matches /\bzones? (?!\d)/i" (an area called a zone).
- [ ] **Step 2: Run** `npm -w apps/web test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm -w apps/web test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(map): plain map key per view, wall and section sheets, "sections" copy`.

---

### Task 8: End-to-end and the owner's screenshot check

**Files:**
- Create: `apps/web/e2e/crew-map.spec.ts`, with a fixture extending `apps/web/e2e/areas.fixture.ts` that adds a `crewMap` payload: 3 crews, 6 sections, one contested and one open.
- Modify: `apps/web/e2e/map.spec.ts`:
  - tests that assumed the crew view had a tier selector or crew-inked walls now pass `?view=individual`;
  - "the tier selector re-weights…" (:705) runs on the Individual Map.

- [ ] **Step 1: Write the e2e tests** (mobile 390×844 and desktop projects):
  - "the Crew Map opens by default with no tier selector and the crew header";
  - "an open section shows a dashed badge reading Open";
  - "a contested section badge has swords and reads Contested";
  - "tapping a section badge rings it citron and opens the section sheet with crew standings";
  - "tapping a wall on the Crew Map says which section it counts toward";
  - "switching to Individual shows the tier selector and no section badges";
  - "the map key lists the crew signals on Crew and the individual signals on Individual";
  - "picking a crew ink in Crew recolours that crew's sections for other viewers" (two contexts);
  - "the TV still shows the per-band crew view" (`/tv`, unchanged).
- [ ] **Step 2: Run** `npx playwright test crew-map map --project=mobile --project=desktop` from `apps/web`. Expected: PASS. The stale opt-in shot specs (areas-shots gym sheet, map-states "first day", stack CORE focused) are known stale. Don't count them as regressions; update them if they touch the crew view.
- [ ] **Step 3: Browser click-through, as CLAUDE.md requires.**
  - Seed the local demo league (`apps/worker/seed/local-demo-league.sql`, `sst-zones.sql`) and start the dev server via `preview_start` (`.claude/launch.json`).
  - If all preview slots are taken, run a headless Playwright script against `npm -w apps/web run build && preview`.
  - At 390 px and desktop:
    1. open the map, which should be the Crew Map;
    2. tap a contested section badge;
    3. tap a wall;
    4. switch to Individual and back;
    5. open the key.
  - Read the console for errors.
  - Save screenshots to `docs/screenshots/two-maps/` (crew-390.png, crew-desktop.png, section-sheet-390.png, individual-390.png).
- [ ] **Step 4: Commit** `test(map): crew map e2e and screenshots`.
- [ ] **Step 5: Report to the owner** with the screenshots (SendUserFile). Remind them:
  - the remote D1 migration 0021 and the deploy each need their yes;
  - live holders will change on deploy, because pooled walls split and the Crew Map scores across bands;
  - the "Smoke Log Tester" live territory is still waiting on a yes for its removal.
