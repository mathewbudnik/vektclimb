# MAP Floor Zones and Hover Highlight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Draw each wall's Plastic floor zone under the existing solid walls. Highlight the wall and zone under the mouse, and let a tap on a zone select its wall.

**Architecture:**
- A nullable `zone` polygon per wall: plan points in the snapshot frame.
- Stored in a new `walls.zone_json` column, served in `GymWall`, and projected on the client like the floor grid.
- SST zones load through an idempotent UPDATE script, because the seed is seed-only and SST already has ascents.
- The web map adds one `FloorZones` layer between the floor grid and the walls. Hover reuses `GymMap`'s existing `hoverId`.

**Tech Stack:** TypeScript, zod (`@vekt/shared`), Hono worker on D1 (node:sqlite in tests, vitest), React + SVG (`apps/web`), Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-11-22-map-floor-plan-design.md`

## Global Constraints

- Plastic access is read-only. Never call Plastic's GraphQL. The SST zones are already captured in `data/snapshots/sst-2026-11-22.zones.json`.
- No ownership colours on the floor. Zones are neutral ink only: `map-ink-1` fill and a `var(--hair-strong)` hairline edge with `vectorEffect="non-scaling-stroke"`.
- Hover emphasis is mouse-only. It never applies on touch or the TV, and never while a wall is selected.
- Muted opacity is `0.45`. The fade is 150 ms, and instant when `useReducedMotion()` is true.
- The hovered wall's face density is today's density `+ 0.25`, clamped to 1. The hovered zone fill is `map-ink-3`.
- Zones never carry `data-wall-id`, because the e2e wall count relies on it. They carry `data-zone-of="<wallId>"`.
- The migration is numbered `0008`. Another session's uncommitted `0007_crew_replay.sql` sits in the tree: do not edit, commit or delete it.
- Leave the other session's uncommitted work alone (crew, replay, `gym-room`, `Tv.tsx`, `session.ts` and so on). Stage only this plan's files.
- Commit only when the owner asks. Each task ends with a "stage, don't commit" step unless the owner has said to commit.
- The vertical hold-colour climb tick is unchanged. It's a placeholder for a later redesign.

## Review Focus

1. **A wall with no zone** (SST Zone 7 and Zone 13). It must render, hover and select exactly as today, with no empty polygon and no console error. Covered by Task 3's tests.
2. **A cached or old payload without `zone`.** `GymPayloadSchema.parse` must succeed and treat it as `null`. Covered by Task 1.
3. **A drag or pinch that starts on a zone.** It must pan or zoom and never select the wall. Covered by Task 4.
4. **Hovering while a wall is selected.** Nothing changes: the lift, wash and sheet stay as they are. Covered by Task 4.
5. **A degenerate zone in data** (fewer than 3 points, or non-finite numbers). The import rejects it, and the route serves `null` instead of crashing the map. Covered by Tasks 1 and 2.

---

### Task 1: `zone` in the payload, the schema and the seed

**Files:**
- Modify: `packages/shared/src/api.ts` (`GymWallSchema`)
- Create: `apps/worker/migrations/0008_wall_zones.sql`
- Modify: `apps/worker/src/db/schema.ts` (`walls` table)
- Modify: `apps/worker/src/db/snapshot.ts` (`Snapshot`, `buildSeedSql`)
- Modify: `apps/worker/src/routes/gym.ts` (`WallRow`, `WALLS_SQL`, `loadGymPayload`)
- Test: `apps/worker/test/gym-route.test.ts`, `apps/worker/test/import-snapshot.test.ts`, `packages/shared` (add `api.test.ts` if there's no test file)

**Interfaces:**
- Produces: `GymWall.zone: [number, number][] | null`. `GymWallSchema.zone = z.array(Pt).nullable().default(null)`.
- Produces: `Snapshot.walls[i].zone?: Pt[] | null`. `buildSeedSql` writes `zone_json`, or NULL when it's absent.
- Produces: `validZone(z: unknown): Pt[] | null`, exported from `apps/worker/src/db/snapshot.ts`. It returns the polygon only if it's an array of at least 3 finite `[x, y]` pairs, and `null` otherwise.

- [ ] **Step 1: Write the failing tests**
  - `api.test.ts`: `GymPayloadSchema.parse` of a payload whose wall has no `zone` key gives `walls[0].zone === null`. With `zone: [[0,0],[10,0],[10,10]]`, the value comes back unchanged.
  - `import-snapshot.test.ts`, test "stores zone_json when the snapshot wall has a zone": give one mini wall `zone: [[1,1],[5,1],[5,5]]`. Seed it, then `SELECT zone_json FROM walls WHERE source_id = '4500'` equals `'[[1,1],[5,1],[5,5]]'` and the other wall's is `NULL`.
  - `gym-route.test.ts`, test "serves zone per wall, null when absent or invalid": set `zone_json` for wall `sst-w4500` to a valid triangle and for `sst-w4501` to `'[[0,0]]'`. The response has the triangle for 4500 and `zone: null` for 4501.
  - `validZone` unit cases: `[[0,0],[1,0]]` → null, `[[0,0],[1,0],[NaN,1]]` → null, `'x'` → null, a valid triangle → itself.

- [ ] **Step 2: Run them to see them fail**
  Run `npm test -w apps/worker -- gym-route import-snapshot` and `npm test -w packages/shared`. Expected: FAIL, because `zone` and `zone_json` don't exist yet.

- [ ] **Step 3: Implement**
  - The migration's whole body is `ALTER TABLE walls ADD zone_json text;`.
  - Add `zoneJson: text('zone_json')` (nullable) to `walls` in `schema.ts`.
  - The seed `insert('walls', …)` adds `zone_json: w.zone ? JSON.stringify(validZone(w.zone) ?? null) : null`. A snapshot zone that fails `validZone` throws, naming the wall.
  - The route selects `w.zone_json` and sets `zone: w.zone_json ? validZone(JSON.parse(w.zone_json)) : null`. Wrap it in try/catch: bad JSON gives `null` plus a `console.warn`, the same way bad polylines are handled.

- [ ] **Step 4: Run the tests and the typecheck**
  Run `npm test -w apps/worker && npm test -w packages/shared && npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Stage, don't commit.** Stage only the files listed above.

### Task 2: SST zones update script

**Files:**
- Create: `apps/worker/src/db/zones.ts`
- Create: `tools/import-zones.ts`
- Modify: `package.json` (script `"zones:import": "tsx tools/import-zones.ts"`)
- Modify: `tools/gym-fixture.ts` (apply the zones SQL after the seed)
- Regenerate: `apps/web/e2e/fixtures/sst-gym.json`
- Test: `apps/worker/test/zones.test.ts`

**Interfaces:**
- Consumes: `validZone` (Task 1), and the zones file format `{ gym: string, zones: Record<sourceId, Pt[] | null> }` (see `data/snapshots/sst-2026-11-22.zones.json`).
- Produces: `buildZonesSql(file: ZonesFile): string`. It returns one `UPDATE walls SET zone_json = <json|NULL> WHERE source_id = '<id>' AND gym_id = (SELECT id FROM gyms WHERE slug = '<gym>');` per entry, sorted by sourceId. It throws on an invalid zone. It never touches any other table.

- [ ] **Step 1: Write the failing tests** (`zones.test.ts`, in-memory DB with migrations and the mini seed, as `import-snapshot.test.ts` does)
  - Applying `buildZonesSql({gym:'sst', zones:{'4500':[[1,1],[5,1],[5,5]], '4501':null}})` sets 4500's `zone_json` and leaves 4501 NULL.
  - Applying it twice gives the same rows (idempotent).
  - With an ascent present it still succeeds, and the ascent and climbs counts don't change (it's not seed-only).
  - An unknown sourceId updates 0 rows without throwing.
  - `zones:{'4500':[[0,0]]}` throws an error that names `4500`.

- [ ] **Step 2: Run them to see them fail.** Run `npm test -w apps/worker -- zones`. Expected: FAIL (the module doesn't exist).

- [ ] **Step 3: Implement** `buildZonesSql`, reusing the `lit()` quoting approach from `snapshot.ts`. Export `lit` from `snapshot.ts` rather than copying it.
  - `tools/import-zones.ts <file> [--apply]`: write `apps/worker/seed/<gym>-zones.sql`. With `--apply`, run it on remote D1 using the same `wrangler d1 execute vektclimb-db --remote --file` call as `import-snapshot.ts`. Without `--apply`, only write the file and print the row count.
  - In `tools/gym-fixture.ts`, after the seed, run `buildZonesSql` on `data/snapshots/sst-2026-11-22.zones.json` if the file exists.

- [ ] **Step 4: Run the tests and regenerate the fixture**
  - `npm test -w apps/worker -- zones` → PASS.
  - Run `npx tsx tools/gym-fixture.ts`. Expected: the "walls 25" line, and `sst-gym.json` now has 23 walls with a non-null `zone`.

- [ ] **Step 5: Stage, don't commit.** Applying to remote D1 (`npm run zones:import -- data/snapshots/sst-2026-11-22.zones.json --apply`) changes production data. Ask the owner before running it, and run it only after the migration has gone out with the owner's go-ahead (`npm run db:migrate:remote`).

### Task 3: `FloorZones` layer and tap-to-select

**Files:**
- Create: `apps/web/src/map/FloorZones.tsx`
- Modify: `apps/web/src/map/GymMap.tsx` (base layer order; `wallIdOf` used by `onPointerDown`, `onPointerOver` and `onKeyDown`)
- Test: `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Consumes: `GymWall.zone` (Task 1), `iso()` from `map/geometry.ts`, and the `map-ink-N` patterns already declared in `MapPatterns`.
- Produces: `FloorZones({ walls, emphasis }: { walls: GymWall[]; emphasis: Map<string, 'hover' | 'muted'> })`. It renders one `<polygon data-zone-of={wall.id} data-emphasis={…}>` per wall with a zone, `aria-hidden`, not focusable.
- Produces: `wallIdOf(el: Element | null): string | null`, which returns `closest('[data-wall-id]')`'s id, or else `closest('[data-zone-of]')`'s `data-zone-of`.

- [ ] **Step 1: Write the failing e2e tests** (`map.spec.ts`)
  - "draws a floor zone for every wall that has one": `[data-layer="base"] [data-zone-of]` count equals `gym.walls.filter(w => w.zone).length` (23). `[data-layer="base"] [data-wall-id]` still equals `gym.walls.length`.
  - "a wall without a zone renders and opens": for the walls with `zone === null`, the wall is visible, and clicking `wallPoint` opens its sheet.
  - "tapping a zone opens its wall's sheet": pick the zone of `Zone 10`. Click a point inside its polygon that isn't covered by any wall face, found by using `document.elementFromPoint` to walk the zone's bounding-box grid until the hit element is the zone. The dialog named `Zone 10` opens, and `[data-layer="lift"]` has `data-wall` set to that wall's id.

- [ ] **Step 2: Run them to see them fail.** Run `npx playwright test e2e/map.spec.ts`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - In the base `<g>`, the order is `<Floor/>`, then `<FloorZones/>`, then the walls.
  - Zone points are `wall.zone.map(([x, y]) => iso(x, y))`. The fill is `url(#map-ink-1)`, or `url(#map-ink-3)` when the wall's emphasis is `'hover'`. The stroke is `var(--hair-strong)` at width 1, non-scaling.
  - Replace the three `closest('[data-wall-id]')` lookups in `GymMap` with `wallIdOf`.

- [ ] **Step 4: Run the tests.** Run `npx playwright test e2e/map.spec.ts && npm run typecheck`. Expected: PASS, including every existing map test unchanged.

- [ ] **Step 5: Stage, don't commit.**

### Task 4: Hover emphasis on walls and zones

**Files:**
- Modify: `apps/web/src/map/IsoWall.tsx` (new `emphasis` prop)
- Modify: `apps/web/src/map/GymMap.tsx` (an `emphasis` map from `hoverId`)
- Modify: `apps/web/src/styles/tokens.css`, or the map's stylesheet where `.map-wall` lives (the opacity transition)
- Test: `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Consumes: `hoverId` and `selectedWallId` in `GymMap`, which already exist. `hoverId` is set only for `pointerType === 'mouse'` and never on the TV.
- Produces: `IsoWall` prop `emphasis?: 'hover' | 'muted'`, rendered as `data-emphasis` on the wall's `<g>`.
  - `'hover'`: each face's density is the `faceFill` density `+ 0.25` (clamped), through a `shade` boost passed into `faceFill`.
  - `'muted'`: group opacity `0.45`. The existing `live === 0` dimming multiplies with it.
- Produces: `emphasisFor(hoverId, selectedWallId, wallIds): Map<string, 'hover' | 'muted'>`, a pure helper in `map/model.ts`. It's empty when `hoverId` is null or `selectedWallId` isn't null. Otherwise the hovered wall gets `'hover'` and every other wall gets `'muted'`.

- [ ] **Step 1: Write the failing tests**
  - `model.test.ts` covers `emphasisFor`:
    - `(null, null, ids)` is an empty Map.
    - `('a', 'b', ids)` is an empty Map.
    - `('a', null, ['a', 'b'])` gives `a: 'hover'` and `b: 'muted'`.
  - `map.spec.ts`, "hovering a wall highlights it and its zone, mutes the rest": `page.mouse.move` to `wallPoint(Zone 10)`. That wall's `data-emphasis` is `hover`, its zone's `data-emphasis` is `hover`, and another wall's is `muted`. After moving the mouse off the map, no `[data-emphasis]` is left.
  - `map.spec.ts`, "hovering a zone highlights its wall": move to a zone-only point (the Task 3 helper), and the wall gets `data-emphasis="hover"`.
  - `map.spec.ts`, "no hover emphasis while a wall is selected": click a wall, then move to another wall. There's no `[data-emphasis]` anywhere.
  - `map.spec.ts`, "a drag that starts on a zone pans and does not select": start the drag at a zone-only point and move 60 px. No dialog opens.

- [ ] **Step 2: Run them to see them fail.** Run `npm test -w apps/web -- model && npx playwright test e2e/map.spec.ts`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - In `GymMap`: `const emphasis = useMemo(() => emphasisFor(tv ? null : hoverId, selectedWallId, payload.walls.map(w => w.id)), …)`. Pass `emphasis.get(w.id)` to each base `IsoWall`, and pass the map to `FloorZones`.
  - Opacity transition: `transition: opacity 150ms` on `[data-emphasis]` and on the wall and zone groups. With reduced motion, set it to none (follow how `GymMap` reads `useReducedMotion`; inline style is fine).

- [ ] **Step 4: Run the tests.** Run `npm test -w apps/web && npx playwright test e2e/map.spec.ts && npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Stage, don't commit.**

### Task 5: Screenshots and full check

**Files:**
- Modify: `apps/web/e2e/map-shots.spec.ts` (add `shot hover`)
- Output: `docs/checkpoints/shots/12-map-zones-*.png`

- [ ] **Step 1:** Add `test('shot hover')`, which hovers Zone 10 and saves `12-map-zones-hover-{390x844,1920x1080}.png`. Re-run `shot default` and save it as `12-map-zones-default-*.png`.
- [ ] **Step 2:** Run `npm run typecheck && npm test && npx playwright test`. Expected: all PASS. Report any failure with its output.
- [ ] **Step 3:** Look at the screenshots yourself and check these points:
  - zones sit under the walls
  - the zones are quieter than the wall faces
  - Zone 7 and Zone 13 have no zone
  - none of the named AI tells were introduced
- [ ] **Step 4:** Stage the shots and hand the change to the owner for review. Don't commit, migrate remote or run `zones:import --apply` without the owner's yes.
