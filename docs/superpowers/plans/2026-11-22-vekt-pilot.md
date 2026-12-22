# VEKT Pilot (SST) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working VEKT pilot at Momentum Silver Street: an isometric live map built from real Plastic geometry, one-tap batch logging with offline support, the full territory engine, live gym TV, banking on resets, STACK, PROFILE and CREW, sync, and a flagged Kaya import.

**Architecture:**
- A single Cloudflare Worker (Hono) serves the Vite/React SPA as static assets, the `/api` routes, one `GymRoom` Durable Object per gym, and a cron sync.
- D1 holds the append-only ascent ledger and the gym entities. All game state is derived by a pure TypeScript engine package, used by the DO, the cron and the tests.
- R2 stores recap cards and raw sync snapshots.

**Tech Stack:**
- Language and tooling: TypeScript, npm workspaces, Node 24
- Frontend: Vite + React 19, TanStack Router + Query, Tailwind CSS v4, GSAP, Motion, `idb`, `@fontsource-variable/archivo`, `@fontsource/ibm-plex-mono`
- Backend: Hono, Wrangler, D1 + Drizzle ORM, Better Auth, Zod
- Testing: Vitest, Playwright

**Spec:** `docs/superpowers/specs/2026-11-22-vekt-design.md` (read it first; section numbers below refer to it). Mockups: `design-refs/`.

## Global Constraints

- $0 hosting: Cloudflare free plan only. Worker name `vektclimb`, D1 `vektclimb-db`, R2 bucket `vektclimb-assets`, deployed on `*.workers.dev` (no custom domain yet).
- Exactly 4 tabs: `MAP`, `STACK`, `CREW`, `PROFILE`. Routes in addition: `/tv/sst`, `/onboarding`, `/link-kaya`, `/owner`.
- Lexicon (exact, uppercase in UI): `VEKT`, `VEKT // SST`, `BASE` V0–V2, `CORE` V3–V4, `PRIME` V5–V7, `APEX` V8+, `HELD`, `CONTESTED`, `FADING`, `FRESH SET`, `STRIPPED`, `LOG`, `CREW`, `FEATURE`, `FA`, `NEW SET`. Wall names always come from data, never hardcoded.
- Colors: paper `#F4F3EE`, ink `#141414`, obsidian `#121214`, vermilion `#E84A27`, cobalt `#2B59C3`. Define tokens in OKLCH. Borders use alpha ink. Gradients use `in oklch`.
- Banned: neon glow, blur shadows, `filter: blur` on surfaces, purple/cyan gradients, rounded 3-column cards, Inter anywhere, a 5th tab.
- Type: Archivo (variable) for display, IBM Plex Mono for telemetry. Self-hosted via @fontsource.
- Motion: springs; UI transitions ≤ 300 ms; tap feedback < 100 ms; `prefers-reduced-motion` turns loops off and transitions become ≤ 150 ms cross-fades. Dither via SVG `<pattern>` tiles only (no `feTurbulence`, no blur filters).
- Layout: `100dvh` not `100vh`; touch targets ≥ 44 px; WCAG AA contrast; 4 px spacing scale.
- Security:
  - No secrets in the client bundle or repo (`.dev.vars` is gitignored).
  - Every API route resolves the user from the session and scopes by `user_id`/`gym_id` server-side.
  - Zod on every input.
  - No `dangerouslySetInnerHTML`.
- 13+ only; store birth year only.
- Ledger tables (`ascents`, `xp_ledger`, `bank_events`) are append-only: no UPDATE/DELETE, except clearing `hold_until` by time.
- Kaya import ships disabled (`KAYA_IMPORT_ENABLED="false"`). **Never call any Kaya endpoint**; tests use fixtures only. The first live Kaya call needs the owner's explicit go-ahead in a later session.
- Plastic is read-only. Use it only through the owner's signed-in Chrome (Task 6) or the future service account. Never write to Plastic.
- Every task ends green on: `npm run typecheck && npm test && npm run build` from the repo root.
- UI tasks also end with:
  - Playwright screenshots at 390×844 and 1920×1080, saved to `docs/checkpoints/shots/`
  - a look at it on staging (`docs/staging.md`; `deploy:preview` is gone: live has no preview addresses)
  - a checkpoint note `docs/checkpoints/NN-<slug>.md` listing the preview URL, what shipped, and known gaps
- Commit after every task with Conventional Commit messages ending in `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **The same offline queue gets posted twice** (flaky gym Wi-Fi retry). Expected: no double points; the server dedupes on `client_id`. Test in Task 10.
2. **A queued send's wall was reset before it synced.** Expected: if `tappedAt` is before the set ended, the send records against the old set (counts for that bank only if the bank hasn't run yet; otherwise history + XP only); if `tappedAt` is after the set ended, it's rejected with a quiet notice. Test in Task 10.
3. **Geolocation is denied, times out, or the device has no GPS.** Expected: `LOG` still succeeds, sends are saved `unverified`, the UI says territory didn't count and why, no crash. Test in Tasks 10 and 8 (UI state).
4. **Empty layers and empty gyms** (no players, or no climbs in a tier). Expected: `heldPct` is 0, not NaN; the map shows a neutral state; banking with zero eligible players writes no events and doesn't throw. Test in Tasks 3 and 4.
5. **The client clock is wrong** (`tappedAt` in the future or > 24 h old). Expected: the server clamps future timestamps to now; sends older than 24 h are saved as history-only (no territory). Test in Task 10.

---

## File Structure

```
package.json                    # npm workspaces, root scripts
tsconfig.base.json
packages/engine/                # pure game rules, no I/O
  src/config.ts                 # GymConfig + DEFAULT_CONFIG
  src/types.ts                  # Tier, Climb, Wall, Ascent, LayerKey, LayerState, BankEvent
  src/tiers.ts                  # tierForGrade, placeTier, applyDemotionLock
  src/points.ts                 # sendPoints
  src/layers.ts                 # layerUnitFor, fadeMultiplier, scoreLayers
  src/fresh.ts                  # freshTarget, isFreshComplete, pickFeatures
  src/sets.ts                   # detectReset
  src/bank.ts                   # controlIntegral, bankWall
  src/geo.ts                    # isGeoVerified (haversine)
  src/index.ts
  test/*.test.ts
packages/geometry/              # Plastic polylines -> isometric SVG
  src/iso.ts                    # isoProject, buildIsoWall
  src/regions.ts                # regionsFromGeometry
  test/*.test.ts
packages/shared/                # API contracts shared by web + worker
  src/api.ts                    # zod schemas + inferred types
apps/worker/
  wrangler.jsonc
  migrations/0001_init.sql      # generated by drizzle-kit
  src/index.ts                  # Hono app, routes mount, scheduled(), DO export
  src/db/schema.ts              # Drizzle schema (spec §7.1)
  src/auth.ts                   # Better Auth setup
  src/routes/{gym,log,me,crew,reactions,fa,kaya,owner,tv}.ts
  src/gym-room.ts               # GymRoom Durable Object
  src/sources/{types,snapshot,plastic}.ts
  src/sync/{run,diff}.ts
  src/kaya/{client,match,link}.ts
  src/recap/card.ts             # SVG recap card -> R2
  test/*.test.ts
apps/web/
  index.html, vite.config.ts
  src/main.tsx, src/router.tsx
  src/styles/tokens.css         # OKLCH tokens, fonts, base
  src/design/{Dither.tsx,patterns.ts,Chip.tsx,LogButton.tsx,TabBar.tsx,Frame.tsx,haptics.ts}
  src/map/{GymMap.tsx,IsoWall.tsx,TierSelector.tsx,WallSheet.tsx}
  src/log/{queue.ts,useLogQueue.ts,Payoff.tsx}
  src/live/useGymLive.ts
  src/screens/{Map,Stack,Crew,Profile,Onboarding,LinkKaya,Owner}.tsx
  src/tv/Tv.tsx
  e2e/*.spec.ts                 # Playwright
tools/
  plastic-snapshot.js           # runs inside the Plastic map page via Chrome
  import-snapshot.ts            # snapshot JSON -> SQL seed
  seed-demo.ts                  # demo players + ascents (is_demo = 1)
data/snapshots/                 # sst-YYYY-MM-DD.json
docs/checkpoints/
```

---

### Task 1: Monorepo scaffold and deploy pipeline

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `apps/worker/{package.json,wrangler.jsonc,src/index.ts}`, `apps/web/{package.json,index.html,vite.config.ts,src/main.tsx}`, `packages/{engine,geometry,shared}/package.json`, `playwright.config.ts`, `.gitignore` (already exists; add `test-results/`, `playwright-report/`).
- Test: `apps/worker/test/health.test.ts`

**Interfaces:**
- Produces:
  - root scripts `typecheck`, `test`, `build`, `dev`, `deploy:preview` (since removed: live has no preview addresses), `deploy` (`wrangler deploy`), `e2e` (Playwright), `db:migrate:local`, `db:migrate:remote`
  - `GET /api/health → {ok:true, version:string}`

- [ ] **Step 1:** Write `health.test.ts` using `app.request('/api/health')` and expect status 200 with `{ ok: true }`.
- [ ] **Step 2:** Run `npm test -w apps/worker`. Expected: FAIL (no app).
- [ ] **Step 3:** Create the workspaces. In `wrangler.jsonc`:
  - name `vektclimb`
  - `assets: { directory: "../web/dist", not_found_handling: "single-page-application" }`
  - `run_worker_first: ["/api/*"]`
  - bindings: `DB` (D1 `vektclimb-db`), `ASSETS_BUCKET` (R2 `vektclimb-assets`), `GYM_ROOM` (DO class `GymRoom`, `new_sqlite_classes`)
  - `triggers.crons: ["*/10 * * * *"]`
  - vars: `ENVIRONMENT="preview"`, `KAYA_IMPORT_ENABLED="false"`
  Create the D1 database and R2 bucket with `npx wrangler d1 create vektclimb-db` and `npx wrangler r2 bucket create vektclimb-assets`, and paste the D1 id into the config. Export the Hono `app` and a stub `GymRoom` class.
- [ ] **Step 4:** Run `npm test && npm run typecheck && npm run build`. Expected: PASS.
- [ ] **Step 5:** (Historical: `npm run deploy:preview` is gone, so check on staging, `docs/staging.md`.) Expected: staging's `/api/health` returns `{"ok":true,...}`. If Wrangler isn't authenticated, stop and record that in `docs/checkpoints/00-blocked.md`; continue the remaining non-deploy work, and retry deploys at the end.
- [ ] **Step 6:** Commit `chore: scaffold vektclimb monorepo and deploy pipeline`.

---

### Task 2: Engine config, tiers, points, geo

**Files:**
- Create: `packages/engine/src/{config,types,tiers,points,geo,index}.ts`
- Test: `packages/engine/test/{tiers,points,geo}.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Tier = 'BASE'|'CORE'|'PRIME'|'APEX'
  interface GymConfig {
    tierBands: {tier: Tier; min: number; max: number|null}[]  // BASE 0-2, CORE 3-4, PRIME 5-7, APEX 8-null
    points: {atTier: 100; flash: 120; stretch: 130; warmup: 25; warmupCapPerWall: 2}
    shieldHours: 96; fadePerDay: 0.1; contestedWithin: 0.1; thinLayerMin: 3
    placement: {nth: 4; windowDays: 60; demotionLockDays: 30}
    fresh: {minTarget: 10; medianFactor: 0.6; autoCompleteHours: 72}
    bank: {poolPerClimb: 100; sharedPct: 0.7; champPct: 0.3; eligibilityPct: 0.5}
    geo: {radiusM: 150; maxAccuracyCreditM: 100}
    limits: {sendsPerHour: 30; logsPerMinute: 5; maxBackdateHours: 24}
    outlier: {tierJump: 2; holdHours: 24}
    resetRemovedPct: 0.5; xpPerSend: 10; regionThresholdPx: 40
  }
  const DEFAULT_CONFIG: GymConfig
  tierForGrade(grade: number, cfg: GymConfig): Tier
  parseGrade(label: string): number|null        // "V5"->5, "VIntro"->0, "V4-6"/"V4–6"->4, unknown->null
  tierIndex(t: Tier): 0|1|2|3
  sendPoints(climbTier: Tier, playerTier: Tier, isFlash: boolean, cfg: GymConfig): {points: number; kind: 'at'|'flash'|'stretch'|'warmup'}
  placeTier(sends: {grade: number; at: number}[], now: number, cfg: GymConfig): {tier: Tier; provisional: boolean}
  applyDemotionLock(prev: {tier: Tier; promotedAt: number}|null, next: Tier, now: number, cfg: GymConfig): {tier: Tier; promotedAt: number}
  isGeoVerified(pos: {lat: number; lng: number; accuracy: number}|null, gym: {lat: number; lng: number}, cfg: GymConfig): boolean
  ```
  - All timestamps are epoch ms.
  - A stretch send that is also a flash scores 130. Flash applies only at tier.
  - Warm-ups score 25; the per-wall cap is enforced in `scoreLayers`, not here.

- [ ] **Step 1: Write failing tests.**
  - `tierForGrade`: 0→BASE, 2→BASE, 3→CORE, 4→CORE, 5→PRIME, 7→PRIME, 8→APEX, 12→APEX.
  - `parseGrade`: as listed in the interface.
  - `sendPoints`:
    - (CORE, CORE, false) → 100 `at`
    - (CORE, CORE, true) → 120 `flash`
    - (PRIME, CORE, true) → 130 `stretch`
    - (BASE, CORE, false) → 25 `warmup`
  - `placeTier`:
    - 3 sends → `{BASE, provisional:true}`
    - grades [6,5,5,4,3,2] within 60 days → 4th-hardest is 4 → `{CORE, false}`
    - a V9 sent 61 days ago is ignored
  - `applyDemotionLock`:
    - prev PRIME promoted 10 days ago, next CORE → stays PRIME
    - prev PRIME promoted 31 days ago, next CORE → CORE
    - prev CORE, next PRIME → PRIME with `promotedAt = now`
  - `isGeoVerified` (gym at 29.7604,-95.3698):
    - same point, accuracy 20 → true
    - 200 m away, accuracy 80 → true (credit capped at 100: 200−80 ≤ 150)
    - 400 m away, accuracy 300 → false (credit capped at 100)
    - null → false
- [ ] **Step 2:** Run `npm test -w packages/engine`. Expected: FAIL.
- [ ] **Step 3:** Implement the signatures above. `placeTier` takes the nth-highest grade among sends with `at >= now - windowDays`.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(engine): config, tiers, points, geo check`.

---

### Task 3: Engine layers, fade, control

**Files:**
- Create: `packages/engine/src/layers.ts`, extend `types.ts`
- Test: `packages/engine/test/layers.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  ```ts
  interface Climb { id: string; wallId: string; setId: string; grade: number; spatialIndex: number; holdColor: string; styleTags: string[] }
  interface Wall { id: string; regionId: string|null }
  interface Ascent { id: string; userId: string; climbId: string; wallId: string; setId: string; tierAtSend: Tier; isFlash: boolean; isRepeat: boolean; effectiveAt: number; countsForTerritory: boolean }
  type LayerKey = `${string}:${Tier}`   // unit id (wall or region) + tier
  interface Standing { userId: string; raw: number; live: number; multiplier: number; lastActivityAt: number }
  interface LayerState { key: LayerKey; unit: string; tier: Tier; standings: Standing[]; holder: string|null; heldPct: number; contested: boolean; fading: boolean }
  layerUnitFor(wallId: string, tier: Tier, climbs: Climb[], walls: Wall[], cfg: GymConfig): string
  fadeMultiplier(lastActivityAt: number, now: number, cfg: GymConfig): number
  scoreLayers(args: { ascents: Ascent[]; climbs: Climb[]; walls: Wall[]; cfg: GymConfig; now: number; turfStartAt: Record<string, number|null> /* setId -> flip time; null = still fresh */ }): Map<LayerKey, LayerState>
  ```
- Rules (spec §5.0, §5.2–5.5):
  - A unit is the wall if the wall has ≥ `thinLayerMin` climbs graded in that tier. Otherwise it's the wall's `regionId`, or the wall itself if the wall has no region.
  - Points go to the layer `(unitFor(climb.wallId, ascent.tierAtSend), ascent.tierAtSend)`.
  - Only the first non-repeat ascent per (user, climb, set) scores.
  - Warm-ups are capped at 2 per (user, wall, set).
  - Repeats score 0 but count as activity (one per wall per day).
  - Ascents with `countsForTerritory=false` are ignored.
  - Sends on a set with `turfStartAt[setId] === null` are excluded (still fresh). Once flipped, their activity time is `max(effectiveAt, turfStartAt)`.
  - Shield: multiplier is 1 until `lastActivityAt + 96h`, then `max(0, 1 − 0.1 × daysPastShield)` (fractional days).
  - `heldPct` = top live / sum live, or 0 if the sum is 0.
  - `contested` = second live ≥ 0.9 × top live (and top > 0).
  - `fading` = holder multiplier < 1.
  - Ties go to the later `lastActivityAt`.

- [ ] **Step 1: Write failing tests.**
  - Single player, two at-tier sends → holder, `heldPct` 1, not contested.
  - Two players with 200 vs 190 → contested true.
  - Fade:
    - activity at t0, now = t0+96h → multiplier 1
    - now = t0+96h+2d → 0.8
    - now = t0+96h+12d → 0
  - A repeat at t0+5d resets the shield (multiplier 1 at t0+7d).
  - Warm-up cap: 3 BASE sends by a CORE player on one wall → 50 points.
  - Thin layer: wall A has 2 APEX climbs and region R → APEX sends key to `R:APEX`; CORE sends on A (5 CORE climbs) key to `A:CORE`.
  - Fresh set excluded while `turfStartAt[set]` is null; after flipping at T, a send at T−10h has `lastActivityAt` T.
  - Empty input → empty map. A layer with only zero-live standings → `heldPct` 0, `holder` null.
  - Unverified ascents are ignored.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(engine): layers, fade, control`.

---

### Task 4: Engine fresh set, features, resets, banking

**Files:**
- Create: `packages/engine/src/{fresh,sets,bank}.ts`
- Test: `packages/engine/test/{fresh,sets,bank}.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
  ```ts
  freshTarget(recentFirst72hCounts: number[], cfg: GymConfig): number            // max(10, round(0.6 × median)); [] -> 10
  isFreshComplete(progress: number, target: number, setStartedAt: number, now: number, cfg: GymConfig): boolean
  pickFeatures(climbs: Climb[], cfg: GymConfig): Partial<Record<Tier, string>>   // per tier with >= 3 climbs: hardest; tie -> spatialIndex closest to the median index
  detectReset(prevClimbIds: string[], nextClimbIds: string[], cfg: GymConfig): boolean   // removed/prev >= 0.5
  controlIntegral(args: Parameters<typeof scoreLayers>[0] & { from: number; to: number; stepMs?: number /* default 3_600_000 */ }): Map<LayerKey, Map<string, number>>  // userId -> Σ heldPct share × step
  interface BankEvent { setId: string; tier: Tier; userId: string; xp: number; share: 'pool70'|'champ30' }
  bankWall(args: { wallId: string; setId: string; endedAt: number; ascents: Ascent[]; climbs: Climb[]; walls: Wall[]; cfg: GymConfig; turfStartAt: Record<string, number|null>; setStartedAt: number }): BankEvent[]
  ```
- Banking rules (spec §5.7):
  - Per tier: `pool = 100 × climbs graded in tier on this wall`.
  - Eligible = players who sent ≥ 50 % of those climbs (unique, counts-for-territory, within the set); `pool70` is split equally and floored.
  - Champion:
    - unpooled walls: highest `controlIntegral` on `wall:tier` over [turf start, endedAt]
    - pooled walls: most points from this wall's climbs on that layer; ties → whoever reached it first
  - The champion gets `floor(pool × 0.3)` as `champ30`.
  - No eligible players and no champion → `[]`.

- [ ] **Step 1: Write failing tests.**
  - `freshTarget`:
    - [] → 10
    - [20,30,40] → 18
    - [5,5,5] → 10
  - `isFreshComplete`:
    - progress ≥ target → true
    - progress 0 at start+71h → false
    - progress 0 at start+72h → true
  - `pickFeatures`: 4 CORE climbs graded [3,4,4,3] at spatial indexes [0,1,5,9] → the V4 at index 5. A tier with 2 climbs is absent from the result.
  - `detectReset`:
    - 14 prev, 7 removed → true
    - 3 removed → false
  - `bankWall`:
    - CORE wall with 4 climbs → pool 400
    - A sent 2, B sent 1, A held the whole time → A `pool70` 280 (only eligible) + `champ30` 120
    - A and B each sent 2 → 140 each; champion by integral
    - zero ascents → []
  - Sniping: B holds the layer for 7 days, A overtakes in the final hour → champion is B.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. `controlIntegral` samples `scoreLayers` every `stepMs`; restrict inputs to the one set for speed.
- [ ] **Step 4:** Run. Expected: PASS. The `controlIntegral` test over 8 weeks with 50 ascents runs in < 500 ms.
- [ ] **Step 5:** Commit `feat(engine): fresh set, features, reset detection, banking`.

---

### Task 5: Geometry (isometric walls and regions)

**Files:**
- Create: `packages/geometry/src/{iso,regions,index}.ts`
- Test: `packages/geometry/test/{iso,regions}.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Pt = [number, number]
  isoProject([x, y, z]: [number, number, number]): Pt   // sx = (x − y)·cos30°, sy = (x + y)·sin30° − z
  interface IsoWall { footprint: string; face: string; cap: string; pins: Pt[]; labelAnchor: Pt; bbox: [number, number, number, number] }
  buildIsoWall(polyline: Pt[], pins: Pt[], opts: { height: number; lean?: number /* px of overhang lean at top */; simplifyTolerance?: number }): IsoWall
  regionsFromGeometry(walls: { id: string; polyline: Pt[] }[], thresholdPx: number): string[][]   // connected components where min segment distance ≤ threshold
  ```
- Approach:
  - Simplify the polyline (Ramer–Douglas–Peucker).
  - The face is extruded along the side the pins sit on: compare each pin's signed distance to the nearest segment, and take the majority side.
  - Pins snap to the nearest point on the polyline and get projected at mid-height.
  - Outputs are SVG path `d` strings.

- [ ] **Step 1: Write failing tests.**
  - `isoProject([0,0,0])` → [0,0]; `isoProject([1,0,0])` ≈ [0.866, 0.5]; `isoProject([0,0,1])` → [0,−1].
  - `buildIsoWall` on a straight 100 px polyline with height 40 → `face` has 4 vertices, `pins.length` equals the input, `bbox` is finite.
  - `regionsFromGeometry`:
    - two walls 30 px apart plus one 200 px away, threshold 40 → [[a,b],[c]]
    - a single wall → [[a]]
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(geometry): isometric wall extrusion and regions`.

---

### Task 6: SST snapshot from Plastic, D1 schema, importer

**Files:**
- Create: `tools/plastic-snapshot.js`, `tools/import-snapshot.ts`, `apps/worker/src/db/schema.ts`, `apps/worker/migrations/0001_init.sql` (via `drizzle-kit generate`), `data/snapshots/sst-2026-11-22.json`
- Test: `apps/worker/test/import-snapshot.test.ts` (uses a 2-wall fixture `apps/worker/test/fixtures/mini-snapshot.json`)

**Interfaces:**
- Produces:
  ```ts
  interface Snapshot { gym: { slug: 'sst'; sourceSlug: 'momentumsilverstreet'; name: string; capturedAt: string }
    walls: { sourceId: string; name: string; setDate: string|null; polyline: [number, number][] }[]
    climbs: { sourceId: string|null; wallName: string; grade: string; holdColor: string; setDate: string|null; pin: [number, number]; ascentCount: number|null; tags: string[] }[] }
  ```
  - `npm run snapshot:import -- data/snapshots/<file>.json` writes `apps/worker/seed/sst.sql`, then runs `wrangler d1 execute vektclimb-db --remote --file`.
  - The Drizzle schema follows spec §7.1 exactly, plus `users.is_demo` and `ascents.client_id UNIQUE`.
  - `gyms` row for SST: slug `sst`, timezone `America/Chicago`, `config_json` = DEFAULT_CONFIG. Set lat/lng and open hours to TODO values in config, then look up SST's real address and hours and fill them in.
- Capture procedure (Chrome, owner-authorized, read-only):
  1. Load Chrome tools with one ToolSearch call. Open `https://set.plastick.rocks/map/momentumsilverstreet` in a new tab and select `Bouldering`.
  2. `tools/plastic-snapshot.js` reads:
     - each wall's polyline (`.map-transformer-element svg polyline` points, plus the svg's offset in the map frame)
     - the wall label text (name + set dates)
     - each climb pin's position, its grade text and its fill color
     It also reads the climb cards list for set dates and ascent counts, and opens each wall in the sidebar for per-climb data if needed.
  3. The script returns JSON in ≤ 1,500-char chunks via `window.__snap` slices. Assemble the chunks into the snapshot file.
  4. If DOM extraction can't get per-climb Plastic IDs, set `sourceId: null`; the live sync (Task 17) fills IDs later. Never call Plastic's GraphQL directly.

- [ ] **Step 1:** Write `import-snapshot.test.ts` with the fixture. Assert:
  - the generated SQL inserts 2 walls with `polyline_json` and `iso_geometry_json`
  - the right number of climbs, with `spatial_index` ordered left-to-right along each wall
  - `grade_numeric` parsed with `parseGrade`
  - one `sets` row per wall with status `turf`
  - `regions` computed from `regionsFromGeometry`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the schema, migration and importer. Spatial index = distance along the simplified polyline of the pin's projection.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Capture the real snapshot per the procedure. Validate: ~25 walls and ~319 climbs (within ±10 %), every climb has a grade and pin, and wall names match the Plastic sidebar. Commit the JSON.
- [ ] **Step 6:** Run `npm run db:migrate:remote && npm run snapshot:import -- data/snapshots/sst-2026-11-22.json`. Expected: `select count(*) from climbs` ≈ 319.
- [ ] **Step 7:** Commit `feat(data): D1 schema and SST snapshot import`.

---

### Task 7: Design system and 4-tab shell

**Files:**
- Create: `apps/web/src/styles/tokens.css`, `apps/web/src/design/{patterns.ts,Dither.tsx,Chip.tsx,LogButton.tsx,TabBar.tsx,Frame.tsx,haptics.ts}`, `apps/web/src/router.tsx`, `apps/web/src/screens/{Map,Stack,Crew,Profile}.tsx` (placeholders)
- Test: `apps/web/src/design/patterns.test.ts`, `apps/web/e2e/shell.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  bayerPattern(level: 0..8, size: 4|8): { id: string; cells: [number, number][] }   // level 0 = empty, 8 = solid
  <DitherDefs/>                                        // mounts all <pattern> defs once
  ditherFill(ink: 'vermilion'|'cobalt'|'ink', density: number /*0..1*/): string   // url(#…)
  <Chip grade="V4" color="#…" state="idle|sent|flash" onToggle/>    // tap = sent, tap again = flash, tap again = idle
  <LogButton count={n} disabled onPress/>
  <Frame title="MAP" />                                // header with `VEKT // SST`, crosshair + marks at the corners, hairline frame
  haptic(kind: 'tick'|'commit'|'flip'): void           // navigator.vibrate patterns 8 / 20 / [10,40,10]; no-op if unsupported
  ```
  - Tab routes: `/`, `/stack`, `/crew`, `/profile`. Theme per route: Map and Profile are paper; Stack is obsidian.
  - Press compression: scale 0.96 in 60 ms, spring back. Optional Web Audio click, default off, with a toggle on Profile.

- [ ] **Step 1:** Write `patterns.test.ts`:
  - level 0 → 0 cells; level 8 → 16 cells (size 4)
  - cell counts increase monotonically with level
  - `ditherFill('cobalt', 0.5)` returns the level-4 id
  Write `shell.spec.ts`: 4 tab buttons with exact labels; navigation works; no element uses Inter (computed font-family).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Tokens are OKLCH custom properties mapped to Tailwind v4 `@theme`.
- [ ] **Step 4:** Run unit + e2e. Expected: PASS.
- [ ] **Step 5:** Screenshots at both viewports, preview deploy, checkpoint `docs/checkpoints/01-shell.md`.
- [ ] **Step 6:** Commit `feat(web): design tokens, dither system, 4-tab shell`.

---

### Task 8: MAP and wall sheet (read-only)

**Files:**
- Create: `apps/worker/src/routes/gym.ts`, `packages/shared/src/api.ts`, `apps/web/src/map/{GymMap,IsoWall,TierSelector,WallSheet}.tsx`
- Test: `apps/worker/test/gym-route.test.ts`, `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Consumes: the D1 schema (Task 6), geometry (Task 5), design system (Task 7).
- Produces:
  ```ts
  GET /api/gyms/:slug -> GymPayload {
    gym: { slug; name; config },
    walls: { id; name; regionId; iso: IsoWall; setId; setStatus: 'fresh'|'turf'|'stripped'; setStartedAt; freshProgress; freshTarget }[],
    climbs: { id; wallId; setId; grade: string; gradeNumeric: number; holdColor; spatialIndex; isFeature; faName: string|null }[]
  }
  GET /api/gyms/:slug/state -> { layers: LayerStateDTO[]; asOf: number }   // empty until Task 11; returns { layers: [], asOf }
  ```
  - `GymMap` props: `{ payload; layers; tier; selectedWallId; onSelectWall }`.
  - Map gestures: pan + pinch zoom (pointer events) with tier filtering.
  - Tap a wall: it lifts −6 px on the iso Z axis with a hard 4 px offset shadow (no blur), and other walls drop to 30 % ink. GSAP spring, ≤ 300 ms.
  - Leader-line labels per wall show `NAME // TIER NN% HELD`, or `FRESH SET` / `STRIPPED`.
  - `WallSheet` (Motion drawer): name, set date, the control bar as dither density, holder initials, and climbs as `Chip`s in `spatialIndex` order, with the action dock at the bottom.

- [ ] **Step 1:** Write `gym-route.test.ts`: the seeded mini fixture returns 2 walls and climbs sorted by `wallId, spatialIndex`; an unknown slug → 404.
  Write `map.spec.ts`:
  - the map renders ≥ 20 wall groups for SST
  - tapping a wall opens the sheet with chips in order
  - reduced motion (`page.emulateMedia({ reducedMotion: 'reduce' })`) opens the sheet with no transform animation
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Iso geometry comes precomputed from the API; the client only renders.
- [ ] **Step 4:** Run. Expected: PASS. Check performance in Playwright with 4× CPU throttle: wall-lift frame time stays under 16 ms on average (`performance.measure` around the animation).
- [ ] **Step 5:** Screenshots, preview deploy, checkpoint `02-map.md`.
- [ ] **Step 6:** Commit `feat(map): isometric SST map and wall sheet`.

---

### Task 9: Auth and onboarding

**Files:**
- Create: `apps/worker/src/auth.ts`, `apps/worker/src/routes/me.ts`, `apps/web/src/screens/Onboarding.tsx`
- Test: `apps/worker/test/auth.test.ts`, `apps/web/e2e/onboarding.spec.ts`

**Interfaces:**
- Produces:
  - Better Auth mounted at `/api/auth/*` using the D1 database.
  - Google provider enabled when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` secrets exist.
  - Magic link plugin implemented, but disabled unless `EMAIL_FROM` is set.
  - **Preview login:** `POST /api/auth/preview {key, name}` creates or uses a user. Enabled only when `PREVIEW_LOGIN_KEY` is set and `ENVIRONMENT !== "production"`. Generate the key with `openssl rand -hex 16`, set it as a Worker secret, and write it into `docs/checkpoints/SECRETS-LOCAL.md`, which must be gitignored.
  - `requireUser(c): Promise<{id: string; displayName: string}>` middleware → 401 JSON.
  - `GET /api/me → {id, displayName, birthYear, tier: {tier, provisional}, kaya: {linked: boolean, username?}, crewId}`.
  - `POST /api/me/profile {displayName (2–24, filtered), birthYear}` → 400 if age < 13 this year.
  - Onboarding: sign in → display name + birth year (13+ gate) → optional "Link Kaya" (goes to `/link-kaya`) → 3 how-to screens → MAP.

- [ ] **Step 1:** Write failing tests:
  - `/api/me` without a session → 401
  - preview login with the wrong key → 403
  - preview login when `ENVIRONMENT=production` → 404
  - birth year implying age 12 → 400
  - a display name containing a filtered word → 400
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Cookies are httpOnly, Secure, SameSite=Lax. Add an Origin check middleware on non-GET `/api/*`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(auth): better-auth, preview login, onboarding with 13+ gate`.

---

### Task 10: Logging (ledger API, offline queue, payoff)

**Files:**
- Create: `apps/worker/src/routes/log.ts`, `apps/web/src/log/{queue,useLogQueue,Payoff}.ts(x)`
- Test: `apps/worker/test/log.test.ts`, `apps/web/src/log/queue.test.ts`, `apps/web/e2e/log.spec.ts`

**Interfaces:**
- Consumes: the engine (`isGeoVerified`, `tierForGrade`, `placeTier`, `applyDemotionLock`), auth (Task 9), and the `GymRoom.applyAscents` stub (implemented in Task 11; until then a no-op).
- Produces:
  ```ts
  POST /api/log  body LogRequest {
    gym: 'sst',
    sends: { clientId: uuid; climbId: string; isFlash: boolean; isRepeat: boolean; tappedAt: number;
             geo: { lat; lng; accuracy } | null }[]          // 1..40
  }
  -> LogResponse { accepted: { clientId; ascentId; points: number; kind; countsForTerritory: boolean; reason?: 'unverified'|'outside_hours'|'stale'|'held'|'old_set' }[];
                   rejected: { clientId; reason: 'unknown_climb'|'set_ended_before_tap'|'rate_limited' }[];
                   tier: { tier; provisional } }
  enqueue(send): Promise<void>; pending(): Promise<QueuedSend[]>; flush(post: (req) => Promise<LogResponse>): Promise<LogResponse|null>
  ```
- Server rules:
  - Dedupe on `client_id`: a repeated `clientId` returns the original result.
  - Clamp `tappedAt > now` to now. `tappedAt < now − 24h` → saved, `countsForTerritory=false`, reason `stale`.
  - Geo fail → `unverified`. Outside open hours → `outside_hours`.
  - If the climb's set has ended:
    - tap before the end → record on the old set as history-only with reason `old_set`
    - tap after the end → reject `set_ended_before_tap`
  - Rate limits: 30 sends/hour, 5 requests/minute per user (counted in D1), else `rate_limited`.
  - Outlier: a send ≥ 2 tiers above the player's placement → `hold_until = now + 24h`, reason `held`.
  - Duplicate unique sends of the same climb in the same set → recorded with `is_repeat=1`.
  - Recompute the player's tier after insert. Append `xp_ledger` +10 for each new unique send.
- Client:
  - The chip state machine lives in `WallSheet`.
  - `LOG` enqueues to IndexedDB, plays `Payoff` immediately from a local engine pass, then flushes. Retry with backoff on network errors.
  - A banner shows "N sends waiting to sync" while the queue is non-empty.
  - Geolocation is requested at `LOG` with a 4 s timeout; on failure, `geo: null`.
  - `Payoff`: anticipation pull-back 2 px → dither flood on the affected wall → points tally in mono. Total ≤ 900 ms. Reduced-motion version: a single 150 ms fade plus the text result.

- [ ] **Step 1:** Write `log.test.ts` (failing) covering the five Review Focus cases plus:
  - a verified at-tier send → 100 `at`
  - a 6th request in one minute → `rate_limited`
  - an outlier send → `held`
  - an unknown climb → rejected
  Write `queue.test.ts` (fake-indexeddb): enqueue twice → 2 pending; flush success → 0 pending; flush network error → still 2 pending.
  Write `log.spec.ts`:
  - with geolocation granted at the gym coordinates: tap 2 chips, `LOG` → payoff visible, the queue banner disappears
  - with geolocation denied: an "unverified" notice appears and there's no crash
  - offline (`context.setOffline(true)`): `LOG` still shows the payoff and the banner shows 2 waiting; back online → it clears
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Screenshots, preview deploy, checkpoint `03-log.md`.
- [ ] **Step 6:** Commit `feat(log): batch logging, offline queue, payoff`.

---

### Task 11: GymRoom Durable Object and live updates

**Files:**
- Create/modify: `apps/worker/src/gym-room.ts`, `apps/worker/src/routes/gym.ts` (state + ws), `apps/web/src/live/useGymLive.ts`
- Test: `apps/worker/test/gym-room.test.ts` (`@cloudflare/vitest-pool-workers`)

**Interfaces:**
- Produces:
  ```ts
  class GymRoom extends DurableObject {
    applyAscents(ascents: Ascent[]): Promise<LayerDiff[]>     // RPC
    getState(): Promise<{ layers: LayerStateDTO[]; asOf: number }>
    onSetEvent(e: { type: 'flip'|'reset'|'new_set'; wallId: string; setId: string; at: number }): Promise<void>
    fetch(req): Response                                       // WebSocket upgrade, hibernation API
  }
  type LayerDiff = { key: LayerKey; before: LayerStateDTO|null; after: LayerStateDTO; flipped: boolean /* holder changed */ }
  WS /api/gyms/:slug/live -> server messages: {type:'snapshot', layers} | {type:'diff', diffs: LayerDiff[]} | {type:'set', event}
  useGymLive(slug): { layers: Map<LayerKey, LayerStateDTO>; connected: boolean }   // reconnects with backoff; falls back to polling /state every 30 s
  ```
  - On cold start the DO loads the current sets' ascents, climbs, walls and `turfStartAt` from D1.
  - Because fade is time-based, the DO also sets an alarm every 15 min to recompute and broadcast diffs where a holder changed.
  - `/api/log` calls `applyAscents` after insert.

- [ ] **Step 1:** Write failing tests:
  - applying 2 sends from user A creates the layer with holder A
  - applying B's larger total gives `flipped: true`
  - `getState` after a restart (new DO instance, same id) equals the state before
  - a WebSocket client receives a `diff` after `applyAscents`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Wire the map to `useGymLive`; when a diff has `flipped`, play the flip animation on that wall.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(live): GymRoom durable object and live map`.

---

### Task 12: Gym TV `/tv/sst`

**Files:**
- Create: `apps/web/src/tv/Tv.tsx`, route in `router.tsx`
- Test: `apps/web/e2e/tv.spec.ts`

**Interfaces:**
- Consumes: `GymPayload`, `useGymLive`.
- Produces a read-only obsidian page sized for 1920×1080 with:
  - the full map (left two-thirds)
  - auto-cycling tiers every 20 s
  - a right column showing the top holder per tier, the top 5 crews, fresh-set bars, and the latest FA names
  - live flip animations
  - "LIVE" telemetry with the time in mono
  - no auth and no personal data beyond display names
  - reconnects silently; if the live feed is stale for > 2 min, shows `SIGNAL LOST // RETRYING` in mono

- [ ] **Step 1:** Write `tv.spec.ts`:
  - at 1920×1080 there's no scrollbar
  - after 20 s the tier label changes
  - aborting the WS route shows `SIGNAL LOST` within 2 min (use fake timers via `page.clock`)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Screenshots (1920×1080), preview deploy, checkpoint `04-live-tv.md`.
- [ ] **Step 6:** Commit `feat(tv): live gym TV`.

---

### Task 13: Fresh Set, Feature/FA, NEW SET banking, recap cards

**Files:**
- Create: `apps/worker/src/sets/{lifecycle,fresh}.ts`, `apps/worker/src/routes/fa.ts`, `apps/worker/src/recap/card.ts`
- Test: `apps/worker/test/lifecycle.test.ts`, `apps/worker/test/fa.test.ts`

**Interfaces:**
- Consumes: engine `freshTarget`, `isFreshComplete`, `pickFeatures`, `detectReset`, `bankWall`; `GymRoom.onSetEvent`.
- Produces:
  ```ts
  startNewSet(env, wallId: string, climbs: NewClimb[], at: number): Promise<{ setId: string }>   // status fresh, fresh_target, features marked
  applyFreshProgress(env, wallId: string, delta: number, at: number): Promise<{ flipped: boolean }>   // VEKT sends + Plastic ascent-count deltas
  endSetAndBank(env, wallId: string, at: number): Promise<BankEvent[]>   // atomic D1 batch: set archived, bank_events, xp_ledger, banners; wall -> stripped
  POST /api/fa-name { climbId, name }  // only the FA holder, only while the set is active; 3–24 chars, filtered
  renderRecapCard(data: { user; wall; tier; heldPct; xp; champion: boolean; setDates }): string  // SVG 1080×1920 risograph style
  ```
  - Recap PNGs are optional. Store SVG in R2 at `recap/<setId>/<userId>.svg`. `GET /api/recap/:setId` returns the current user's card.
  - FA rights: the first ascent with `countsForTerritory=true` and `source='vekt'` on a Feature climb.

- [ ] **Step 1:** Write failing tests:
  - a new set with 6 CORE climbs → status fresh, Feature marked on CORE only for tiers with ≥ 3 climbs, target 10 with no history
  - progress reaching the target → flipped, `turfStartAt` set
  - 72 h with no progress → flipped
  - `endSetAndBank` writes the bank events from engine output and sets the wall to `stripped`, all-or-nothing: a forced failure in the 2nd statement leaves no partial rows
  - FA name by a non-holder → 403; a filtered word → 400
  - the recap SVG contains the wall name and is under 200 KB
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. MAP shows `STRIPPED` with hatching; the sheet shows the recap link to banked players.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sets): fresh set, FA, banking, recap cards`.

---

### Task 14: STACK

**Files:**
- Create: `apps/web/src/screens/Stack.tsx`, `apps/web/src/stack/Planes.tsx`
- Test: `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Consumes: `useGymLive`, `/api/me`.
- Produces an obsidian screen with:
  - 4 exploded architectural planes (BASE bottom → APEX top) drawn from the gym footprint
  - the selected tier's plane focused, with others fanned on Y/Z (GSAP spring)
  - an oversized numeral of the player's best `heldPct` in their tier, `SECTOR NN` = the number of layers held
  - a hairline position bar (no generic progress bar: it's a dither strip)
  - the player's own tier preselected
- No glow or bloom (an assertion in e2e: the computed `filter` and `box-shadow` on the planes have no blur).

- [ ] **Step 1:** Write the failing e2e: 4 planes; tapping CORE focuses it (`aria-current`); no blur in computed styles.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(stack): division stack`.

---

### Task 15: PROFILE, style ribbon, XP

**Files:**
- Create: `apps/web/src/screens/Profile.tsx`, `apps/web/src/profile/Ribbon.tsx`, `apps/worker/src/routes/me.ts` (extend)
- Test: `apps/worker/test/profile.test.ts`, `apps/web/e2e/profile.spec.ts`

**Interfaces:**
- Produces:
  - `GET /api/me/profile → { level, xp, xpToNext, styles: Record<'SLAB'|'CRIMP'|'OVERHANG'|'COMPRESSION'|'DYNAMIC', number>, titles: string[], banners: Banner[], faNames: {climbId, name, wall}[], history: { setId, wall, tier, xp, champion }[] }`
  - Level curve: `level = floor(sqrt(xp / 100)) + 1`.
  - Style points = unique sends whose Plastic tags map to a style. The tag→style map lives in config; unknown tags are ignored.
  - Titles unlock at style points 10/25/50 (`<STYLE> I/II/III`).
  - Ribbon: 5 interwoven vermilion/cobalt SVG bands whose widths scale with style share. Breathing loop (paused under reduced motion); tapping a style expands it and shows its tier progress.

- [ ] **Step 1:** Write failing tests: xp 0 → level 1, 100 → 2, 400 → 3; 10 SLAB sends → title `SLAB I`; e2e: ribbon has 5 bands, and reduced motion leaves no running animations (`document.getAnimations().length === 0` after load).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Screenshots, preview deploy, checkpoint `05-stack-profile.md`.
- [ ] **Step 6:** Commit `feat(profile): style ribbon, xp, banners`.

---

### Task 16: CREW, reactions, since-last-visit replay

**Files:**
- Create: `apps/worker/src/routes/{crew,reactions}.ts`, `apps/web/src/screens/Crew.tsx`, `apps/web/src/replay/SinceLastVisit.tsx`
- Test: `apps/worker/test/crew.test.ts`, `apps/web/e2e/crew.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  POST /api/crews { name } -> { id, inviteCode /* 6 chars, A–Z 2–9 */ }
  POST /api/crews/join { inviteCode }   // max 8 members; one crew per user -> 409 if already in one
  POST /api/crews/leave
  GET  /api/crews/mine -> { name, members, score /* layers held by members */, heldWalls }
  POST /api/reactions { targetType: 'ascent'|'banner'|'fa', targetId, kind: 'SEND'|'BURL'|'CLEAN'|'RESPECT' }   // toggle; one per kind per user per target
  GET  /api/replay?since=<ms> -> { events: { type: 'held'|'lost'|'contested'|'fa'|'banked'; wall; tier; at; by? }[] }
  ```
  - Replay shows on app open if anything changed since the last visit (stored in localStorage, wrapped in try/catch).

- [ ] **Step 1:** Write failing tests: a 9th member → 409 `crew_full`; join while already in a crew → 409; the same reaction twice toggles off; replay returns `lost` after another player overtakes.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Screenshots, preview deploy, checkpoint `06-crew.md`.
- [ ] **Step 6:** Commit `feat(crew): crews, reactions, replay`.

---

### Task 17: Sync pipeline (GymDataSource, diff, freeze, cron, owner route)

**Files:**
- Create: `apps/worker/src/sources/{types,snapshot,plastic}.ts`, `apps/worker/src/sync/{run,diff}.ts`, `apps/worker/src/routes/owner.ts`, `apps/web/src/screens/Owner.tsx`
- Test: `apps/worker/test/sync.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface GymDataSource { listWalls(gymSlug): Promise<SourceWall[]>; listClimbs(gymSlug): Promise<SourceClimb[]>; getAscentTotals(gymSlug): Promise<Record<string, number>> }
  class SnapshotSource implements GymDataSource   // reads the latest snapshot JSON from R2 `snapshots/<slug>/latest.json`
  class PlasticSource implements GymDataSource    // throws NotConfiguredError until PLASTIC_* secrets + captured queries exist
  diffGym(current: DbState, incoming: SourceState, cfg): SyncEvent[]   // wall_reset | climb_added | climb_removed | ascent_count_changed
  runSync(env, gymSlug): Promise<{ ok: boolean; frozen: boolean; events: SyncEvent[] }>
  ```
  - Freeze when the fetch throws, the data is empty or malformed, or more than 50 % of the gym's climbs are removed with no new climbs arriving.
  - Frozen means no writes; record it in `sync_runs`; `/owner` shows a red `SYNC FROZEN` banner.
  - Raw response saved to R2 `sync/<slug>/<ts>.json`.
  - `wall_reset` → `endSetAndBank`.
  - New climbs on a stripped wall → `startNewSet`.
  - `ascent_count_changed` deltas → `applyFreshProgress`.
  - `/owner` is allowlisted by the `OWNER_USER_ID` var. It shows sync runs, clears holds, and purges demo users.

- [ ] **Step 1:** Write failing tests:
  - incoming has 8 of 14 climbs removed on Zone 3 → `wall_reset`
  - 1 removed → `climb_removed` only
  - empty incoming → frozen, no DB writes
  - throws → frozen
  - a full-gym reset where all old climbs are gone but new climbs are present → not frozen, a reset per wall
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Wire `scheduled()` to `runSync('sst')` using `SnapshotSource` until Plastic is configured.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sync): gym data source, diff, freeze, cron`.

---

### Task 18: Kaya import (offline, flagged)

**Files:**
- Create: `apps/worker/src/kaya/{client,match,link}.ts`, `apps/worker/src/routes/kaya.ts`, `apps/web/src/screens/LinkKaya.tsx`, `apps/worker/test/fixtures/kaya-ascents.json`
- Test: `apps/worker/test/kaya.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface KayaAscent { id: string; date: string /* YYYY-MM-DD */; climb: { id: string }; grade?: { name: string }; rating?: number }   // shaped like WebAscentFields
  interface KayaClient { searchUser(term: string): Promise<{ id: string; username: string; bio: string|null }[]>; ascentsForUser(userId: string, offset: number, count: number): Promise<KayaAscent[]> }
  class FixtureKayaClient implements KayaClient   // tests and preview only
  class LiveKayaClient implements KayaClient      // implemented, but the constructor throws unless KAYA_IMPORT_ENABLED === "true"
  POST /api/kaya/link/start { username } -> { code /* 6 chars */ }
  POST /api/kaya/link/verify -> { linked: boolean }   // bio contains code; stores kaya_links(user_id, kaya_username, kaya_user_id, linked_at)
  importForUser(env, userId, client: KayaClient): Promise<{ imported: number }>   // newest first, stop at last_seen_ascent_id
  ```
  - Matching: `climb.id` → `climbs.source_id`. Skip ascents dated before `linked_at`'s day and climbs that aren't found.
  - `effectiveAt` = noon in the gym timezone on the ascent's date. `source='kaya'`, `geo_status='none'`, counts for territory (same caps). Never FA-eligible. Dedupe against an existing VEKT ascent of the same climb in the same set.

- [ ] **Step 1:** Write failing tests with `FixtureKayaClient`:
  - link verify succeeds when the bio contains the code, fails otherwise
  - import skips a pre-link ascent, maps a known climb, ignores an unknown climb
  - re-import is idempotent
  - an imported ascent never wins an FA
  - `new LiveKayaClient(env)` with the flag "false" throws
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. `/link-kaya` UI: username → code with copy button → "I've added it" → verify. The cron import loop only runs when the flag is true.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(kaya): link flow and import behind disabled flag`.

---

### Task 19: Demo seed and quality passes

**Files:**
- Create: `tools/seed-demo.ts`, `docs/checkpoints/07-quality.md`
- Modify: whatever the passes find

**Interfaces:**
- Produces: `npm run seed:demo` → 14 demo players (`is_demo=1`, names prefixed `DEMO·`) spread over all 4 tiers, ~400 ascents over the past 3 weeks across SST walls, 3 crews, 2 walls `STRIPPED`, 2 in `FRESH SET`, so the morning review shows every state. Purged from `/owner`.

- [ ] **Step 1:** Seed demo data on preview; verify the map shows HELD, CONTESTED, FADING, FRESH SET and STRIPPED somewhere.
- [ ] **Step 2: Design critique pass.** Use the `design:design-critique` and `frontend-design:frontend-design` skills against the screenshots and the spec's anti-goals and banned list. Fix every banned-list violation and anything that reads as generic.
- [ ] **Step 3: Accessibility pass.** Use the `design:accessibility-review` skill. Contrast AA on paper and obsidian, 44 px targets, focus order, screen reader labels on chips (`"V4 yellow, sent"`).
- [ ] **Step 4: Security pass.** Run `/security-review` or equivalent: authz on every route (try changing ids across users), CSP/headers present, no secrets in `dist/`, rate limits.
- [ ] **Step 5: Performance pass.** Lighthouse mobile ≥ 85 performance on MAP; the wall-lift frame budget holds; the JS bundle for the first route is ≤ 250 KB gzip.
- [ ] **Step 6:** Full suite green, final deploy (`npm run deploy`), checkpoint `07-quality.md` with the production workers.dev URL, preview login instructions (pointing to the gitignored secrets file), and the remaining owner setup items (Google OAuth client, Plastic service account, domain, Kaya go-ahead).
- [ ] **Step 7:** Commit `chore: demo seed and quality passes`.
