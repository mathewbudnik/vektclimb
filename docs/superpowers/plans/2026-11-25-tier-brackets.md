# Stand-in Tier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a wall with no climbs in your tier this set, the hardest tier below yours that has climbs there scores as your grade, so every wall is winnable on every tier.

**Architecture:** One pure engine function decides a wall's stand-in tier from the grades on that wall's set. `sendPoints` takes it as an optional argument. The four places that turn a send into points (territory scoring, the log response, the instant payoff, the wall sheet) all go through it. Layer pooling is untouched.

**Tech Stack:** TypeScript, Vitest (engine, worker on node:sqlite), React 19, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-25-tier-brackets-design.md`

## Global Constraints

- Sends count on **your tier's map only** (`tierAtSend`); never on more than one tier.
- Stand-in sends score as at-tier: 100, flash 120, kind `at` / `flash`, no warm-up cap.
- A wall with at least one climb at your tier: unchanged (easier climbs stay warm-ups, 25, cap 2).
- No stand-in when no tier below yours has climbs on the wall. Ungraded climbs are never a stand-in.
- `layerUnitFor` and `thinLayerMin` pooling are unchanged: the area stays the prize.
- No change to placement, bank, league veks or XP. No new log `kind`.
- Sheet copy: "No {Tier} climbs here this set. {StandIn} climbs count as {Tier}." with the tier names the map shows.

## Review Focus

1. A wall whose set has climbs in two lower tiers (e.g. Base and Prime, no Apex): only the nearest lower tier (Prime) is the stand-in; Base climbs stay warm-ups for an Apex climber.
2. Repeats and duplicate sends on a stand-in climb still score 0 (the repeat path in `scoreLayers` is unchanged).
3. The worker log response and GymRoom must agree: both read the same climbs (the wall's set, graded only), or the payoff shows 100 while the map scored 25.
4. A signed-out viewer or another tier's map: the sheet lists by the map tier as today, with no stand-in line.
5. A Base player: no tier below, so no stand-in; harder climbs stay stretches (130).

---

### Task 1: `standInTier` and `sendPoints` with a stand-in

**Files:**
- Modify: `packages/engine/src/points.ts`, `packages/engine/src/index.ts` (export)
- Test: `packages/engine/test/points.test.ts`

**Interfaces:**
- Produces: `standInTier(grades: number[], tier: Tier, cfg: GymConfig): Tier | null` (grades = the graded climbs on one wall's set) and `sendPoints(climbTier, playerTier, isFlash, cfg, standIn?: Tier | null)`.

- [ ] **Step 1: Write the failing tests**

```ts
describe('standInTier', () => {
  it('null when the wall has a climb at your tier', () => expect(standInTier([9, 6], 'APEX', cfg)).toBeNull());
  it('the hardest tier below yours that is on the wall', () => expect(standInTier([1, 6, 5], 'APEX', cfg)).toBe('PRIME'));
  it('skips an empty tier to the next one down', () => expect(standInTier([1, 2], 'APEX', cfg)).toBe('BASE'));
  it('null for Base: nothing is below', () => expect(standInTier([3, 4], 'BASE', cfg)).toBeNull());
  it('null when only harder climbs are on the wall', () => expect(standInTier([8, 9], 'PRIME', cfg)).toBeNull());
  it('null for an empty wall', () => expect(standInTier([], 'CORE', cfg)).toBeNull());
});
describe('sendPoints with a stand-in', () => {
  it('a stand-in climb scores at tier', () => expect(sendPoints('PRIME', 'APEX', false, cfg, 'PRIME')).toEqual({ points: 100, kind: 'at' }));
  it('and flashes at 120', () => expect(sendPoints('PRIME', 'APEX', true, cfg, 'PRIME')).toEqual({ points: 120, kind: 'flash' }));
  it('a climb below the stand-in stays a warm-up', () => expect(sendPoints('BASE', 'APEX', false, cfg, 'PRIME')).toEqual({ points: 25, kind: 'warmup' }));
  it('no stand-in: unchanged', () => expect(sendPoints('PRIME', 'APEX', false, cfg, null)).toEqual({ points: 25, kind: 'warmup' }));
});
```

- [ ] **Step 2:** `npx vitest run packages/engine/test/points.test.ts` → FAIL (`standInTier` not exported).
- [ ] **Step 3:** Implement both in `points.ts`; `sendPoints` treats `climbTier === standIn` as `climbTier === playerTier`. Export `standInTier` from `index.ts`.
- [ ] **Step 4:** Same command → PASS; existing `sendPoints` tests still pass.

### Task 2: `scoreLayers` scores stand-in sends at tier

**Files:**
- Modify: `packages/engine/src/layers.ts` (`scoreLayers` only)
- Test: `packages/engine/test/layers.test.ts`

**Interfaces:**
- Consumes: Task 1's `standInTier`, `sendPoints(..., standIn)`.

- [ ] **Step 1: Write the failing tests** (helpers `climb`, `asc`, `walls` from the file)

```ts
it('an Apex player on an all-Prime wall: 100 a send, no warm-up cap', () => {
  const prime = [1, 2, 3, 4].map((i) => climb(`p${i}`, 'A', 6));
  // No Apex climbs on A, so its Apex layer pools into area R (unchanged pooling).
  const l = run(prime.map((c, i) => asc(`${i}`, 'u', c, 'APEX', T0)), T0 + H, prime).get('R:APEX')!;
  expect(l.standings[0]!.raw).toBe(400);
});
it('one Apex climb on the wall: Prime sends stay warm-ups (25, cap 2)', () => {
  const cs = [climb('x', 'A', 9), ...[1, 2, 3].map((i) => climb(`p${i}`, 'A', 6))];
  const ls = run(cs.slice(1).map((c, i) => asc(`${i}`, 'u', c, 'APEX', T0)), T0 + H, cs);
  expect([...ls.values()].find((l) => l.tier === 'APEX')!.standings[0]!.raw).toBe(50);
});
it('Base climbs below a Prime stand-in stay warm-ups', () => {
  const cs = [climb('p', 'A', 6), climb('b1', 'A', 1), climb('b2', 'A', 1), climb('b3', 'A', 1)];
  const ls = run(['b1', 'b2', 'b3'].map((id, i) => asc(`${i}`, 'u', cs.find((c) => c.id === id)!, 'APEX', T0)), T0 + H, cs);
  expect([...ls.values()].find((l) => l.tier === 'APEX')!.standings[0]!.raw).toBe(50);
});
it('a repeat of a stand-in climb scores 0', () => {
  const prime = [1, 2, 3].map((i) => climb(`p${i}`, 'A', 6));
  const ls = run([asc('1', 'u', prime[0]!, 'APEX', T0), asc('2', 'u', prime[0]!, 'APEX', T0 + 1, { isRepeat: true })], T0 + H, prime);
  expect([...ls.values()].find((l) => l.tier === 'APEX')!.standings[0]!.raw).toBe(100);
});
```

- [ ] **Step 2:** `npx vitest run packages/engine/test/layers.test.ts` → the first and repeat tests FAIL (raw 50 / 25).
- [ ] **Step 3:** In `scoreLayers`, cache the stand-in per `wallId|setId|tierAtSend`, computed with `standInTier` from `climbs` filtered to that wall and set, and pass it to `sendPoints`. Leave `layerUnitFor` and the repeat path alone.
- [ ] **Step 4:** Same command → PASS; `npx vitest run --root packages/engine` all green.

### Task 3: the log response reports stand-in points

**Files:**
- Modify: `apps/worker/src/routes/log.ts` (`resultOf` and its callers)
- Test: `apps/worker/test/log.test.ts`

**Interfaces:**
- Consumes: `standInTier`, `sendPoints(..., standIn)`.

- [ ] **Step 1: Write the failing test** in the log suite, using its existing gym/set fixtures: a player placed Apex sends a Prime climb on a set with no Apex climbs → `accepted[0]` `{ points: 100, kind: 'at' }`; the same player on a set that has an Apex climb → `{ points: 25, kind: 'warmup' }`.
- [ ] **Step 2:** `cd apps/worker && npx vitest run test/log.test.ts` → FAIL (25, warmup).
- [ ] **Step 3:** Read each sent climb's set grades with the same filter GymRoom uses (`SELECT grade_numeric FROM climbs WHERE set_id = ? AND grade_numeric IS NOT NULL`, one query for all sets in the request), compute `standInTier` per row with `row.tier_at_send`, and pass it to `sendPoints` in `resultOf`.
- [ ] **Step 4:** Same command → PASS; full worker suite green.

### Task 4: the payoff and the wall sheet

**Files:**
- Modify: `apps/web/src/log/Payoff.tsx` (`predictPoints`), `apps/web/src/map/WallSheet.tsx`
- Test: `apps/web/src/log/Payoff.test.ts` (create if missing), `apps/web/e2e/` (the spec that covers the wall sheet)

**Interfaces:**
- Consumes: `standInTier`, `sendPoints(..., standIn)`.
- Produces: `predictPoints(sends, tier, bands, wallGrades: number[])`.

- [ ] **Step 1: Write the failing tests.** Unit: `predictPoints([{ climb: prime, isFlash: false }], 'APEX', bands, [6, 5])` → 100; with `wallGrades` `[9, 6]` → 25. E2E: signed in as an Apex player, open the Apex map, tap a wall whose climbs are all Prime → the sheet shows `No Apex climbs here this set. Prime climbs count as Apex.` and lists those Prime climbs; on the Core map the same wall lists by map tier, with no stand-in line.
- [ ] **Step 2:** Run both → FAIL.
- [ ] **Step 3:** `predictPoints` computes `standInTier(wallGrades, tier, cfg)` once and passes it on. In `WallSheet`, when the map tier is the viewer's own tier, the wall has no climbs at it and `standInTier` returns a tier, `mine` becomes the stand-in tier's climbs and the line above replaces "No {tier} climbs on this wall right now." Pass the wall's graded grades to `predictPoints`.
- [ ] **Step 4:** Both PASS; `npx vitest run` in `apps/web` and the full Playwright run green.

### Task 5: rescore and check it like a climber

- [ ] **Step 1:** Clear the local GymRoom cache so layers rebuild from D1 (move `apps/worker/.wrangler/state/v3/do` to the scratchpad, as before), restart the worker.
- [ ] **Step 2:** In the browser at 390 px and desktop, signed in as an Apex demo player: open the Apex map, tap Portside, check the stand-in line and climbs, log one, and check that the payoff shows 100 and the console is clean. Screenshot the end state.
- [ ] **Step 3:** Commit only when the owner asks.
