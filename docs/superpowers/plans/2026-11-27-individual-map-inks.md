# Individual Map Inks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Crew | Individual switch to the map. In Individual view, each wall shows its holder's personal ink as a halftone, softly blended with the runner-up's ink by share. You are always indigo on your own screen.

**Architecture:**
- **Shared:** the palette and the default-ink hash live in `@vekt/shared`.
- **Worker:**
  - stores each player's picked ink;
  - resolves each shown climber's ink where it already resolves public names (`names.ts`);
  - sends that ink on every holder and standing in the live layers (GymRoom).
- **Web:** a pure blend model (`individualInks`) feeds a new face renderer: a user-space gradient masked by a shared dot screen. The crew view keeps today's code path untouched.

**Tech Stack:** Cloudflare Worker (Hono, D1, Durable Object), Drizzle schema, Zod, Vite, React 19, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-individual-map-inks-design.md`

## Global Constraints

- **Palette:** exactly these eight ids and hexes, in this order:
  - `teal #00838A`
  - `pink #FF48B0`
  - `sunflower #FFB511`
  - `green #00A95C`
  - `orange #FF6C2F`
  - `aqua #5EC8E5`
  - `burgundy #914E72`
  - `blue #3255A4`
- **Reserved colours:** indigo `#6F00FF` means "you" and red `#F15060` means "rival". Neither is on the palette.
- **The viewer's own share always prints indigo `#6F00FF`.** A signed-out viewer or the TV has no "you".
- **Hidden climbers** (shown as "A climber") print neutral grey `#8C8A84`. The server sends `ink: null` for them.
- **Default ink** before a player picks: `defaultInk(userId)`, a stable hash into the palette.
- **Blend:**
  - share = holderLive / (holderLive + runnerUpLive);
  - gradient stops at `share − 0.25` and `share + 0.25`, clamped to [0, 1];
  - the holder's ink sits at the face's first point (`pts[0]`) and the runner-up's at `pts[1]`;
  - when there's no runner-up, the face is one ink.
- **Same ink:** if the holder and runner-up resolve to the same hex, the runner-up uses `tint(hex)`, a 50 % mix with paper `#F4F3EE`.
- **Views:** Crew stays the default and must render exactly as today, with no DOM changes in crew view. The TV stays on crew.
- **Remembering the view:** `?view=individual` on the map route. The last choice is remembered per device in localStorage key `vekt:mapView`, with try/catch around storage.
- **Migration:** `0020_player_ink.sql` plus a `_journal.json` entry, idx 20. If twin-climbs lands a 0020 first, renumber on merge.
- **Duel bar** in individual view: holder against runner-up, in their inks and names.
  - Ruling: when you are one of the two, this is "you against the holder", as the spec asks. When you aren't, it still shows the fight on the wall, rather than summing rivals (fixes playtest #23).
- **Turn frames** use the holder ink as their flat colour, not the exact mean colour of the blend.
  - Ruling: frames last under 300 ms, and an exact mean costs a colour mix per face per frame.
- **Repo rules:**
  - Commit only when the owner asks. This plan's commit steps run only after the owner's go-ahead for this build.
  - No deploy, push or remote migration.

## Review Focus

1. **The holder isn't the top standing** (hysteresis keeps an earlier holder). The ink must follow `layer.holder`, and the runner-up is the best standing that isn't the holder. Test: Task 4, `holder-not-top`.
2. **Layers saved before this deploy have no `ink` field.** The client must read a missing `ink` as `defaultInk(userId)`, not as hidden grey. Test: Task 4, `missing-ink-uses-default`. Server half: `refreshSavedNames` refills inks (Task 3).
3. **A climber changes their ink.** Live maps elsewhere update without a reload (`forgetEverywhere`). Test: Task 3, `ink change reaches the room`.
4. **Contested with no holder.** The first standing takes the holder slot, and the face still blends. Test: Task 4, `no-holder-contested`.
5. **A signed-out viewer** gets no indigo, and every climber shows in their own ink. Test: Task 4, `signed-out-no-indigo`.

---

### Task 1: Shared palette and DTO fields

**Files:**
- Create: `packages/shared/src/inks.ts`, `packages/shared/src/inks.test.ts`
- Modify: `packages/shared/src/index.ts` (export), `packages/shared/src/api.ts:124-136` (LayerStateSchema), `api.ts` MeSchema (~line 214)

**Interfaces:**
- Produces:
  - `INKS: readonly { id: InkId; hex: string; name: string }[]` (the order in Global Constraints)
  - `type InkId = 'teal' | 'pink' | 'sunflower' | 'green' | 'orange' | 'aqua' | 'burgundy' | 'blue'`
  - `InkIdSchema` (z.enum)
  - `inkHex(id: InkId): string`
  - `defaultInk(userId: string): InkId`
  - `INDIGO = '#6F00FF'`, `HIDDEN_GREY = '#8C8A84'`, `tint(hex: string): string`
  - LayerState `holder` and each `standings[]` entry gain `ink: InkIdSchema.nullable().optional()`. Missing means an old server; null means hidden.
  - Me gains `ink: InkIdSchema.nullable().default(null)`: the picked ink, null if not picked.

- [ ] **Step 1: Write the failing tests** in `inks.test.ts`:
  - `INKS.map(i => i.id)` equals the eight ids in order, and no hex is `#6F00FF` or `#F15060`.
  - `defaultInk('user-123') === defaultInk('user-123')`.
  - `new Set(['a','b','c','d','e','f','g','h','i','j','k','l'].map(defaultInk)).size >= 4` (spreads across the palette).
  - `tint('#00838A') === '#7ABBBC'`: the channel-wise rounded mean with `#F4F3EE`.
  - `InkIdSchema.safeParse('indigo').success === false`.
  - `LayerStateSchema.parse({...layerWithout ink})` succeeds and `holder.ink` is `undefined`.
- [ ] **Step 2: Run** `npx vitest run packages/shared/src/inks.test.ts`. Expected: FAIL, the module isn't found.
- [ ] **Step 3: Implement `inks.ts`.**
  - `defaultInk` is a 32-bit FNV-1a hash of the userId, mod 8.
  - Add the schema fields in `api.ts` and the export in `index.ts`.
- [ ] **Step 4: Run** `npx vitest run packages/shared` and `npm run typecheck -w packages/shared`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shared): personal ink palette and ink on layer standings`

### Task 2: Store and set a player's ink

**Files:**
- Create: `apps/worker/migrations/0020_player_ink.sql`
- Modify:
  - `apps/worker/migrations/meta/_journal.json` (idx 20, tag `0020_player_ink`)
  - `apps/worker/src/db/schema.ts` (players: `ink: text('ink')`)
  - `apps/worker/src/routes/me.ts` (GET `/` adds `ink`; new POST `/ink`)
- Test: `apps/worker/test/me-route.test.ts`

**Interfaces:**
- Consumes: `InkIdSchema` (Task 1).
- Produces:
  - `POST /api/me/ink {ink: InkId}` → `{ ok: true }`;
  - 400 `{ error: 'invalid', field: 'ink' }` for anything off the palette;
  - same deleted and suspended refusals as `POST /profile`;
  - on success it calls `forgetEverywhere(env, [userId])` (from `names.ts`) so live rooms re-read the ink. It's best effort, inside try/catch, like `refreshNames` in `routes/reports.ts`.
  - `GET /api/me` returns `ink: string | null`.

- [ ] **Step 1: Failing tests** in `me-route.test.ts`:
  - `"POST /ink saves a palette ink and /me returns it"`: post `{ink:'teal'}` → 200; `GET /api/me` → `ink === 'teal'`.
  - `"POST /ink refuses indigo"`: post `{ink:'indigo'}` → 400 with `field: 'ink'`.
  - `"/me has ink null before a pick"`.
- [ ] **Step 2: Run** `npx vitest run apps/worker/test/me-route.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The migration is one line, `ALTER TABLE \`players\` ADD \`ink\` text;`, with a header comment in the style of 0019. Read `ink` in the existing `privacy` SELECT in GET `/`.
- [ ] **Step 4: Run** `npx vitest run apps/worker` and `npm run typecheck -w apps/worker`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(me): pick your personal ink`

### Task 3: Ink on live layers

**Files:**
- Modify:
  - `apps/worker/src/names.ts`: add `publicPlayers`. `publicNames` becomes a thin map over it, so its callers don't change.
  - `apps/worker/src/gym-room.ts`: an `inks` cache beside `names`, filled in `fillNames`; set in `withNames` and `toDto`; nulled in `hideSavedNames`; deleted in `forgetNames`.
- Test: `apps/worker/test/names.test.ts`, `apps/worker/test/gym-room.test.ts`

**Interfaces:**
- Consumes: `defaultInk`, `InkId` (Task 1); `players.ink` (Task 2).
- Produces:
  - `publicPlayers(db, ids): Promise<Map<string, { name: string; ink: InkId | null }>>`. `ink` is null exactly when `name === HIDDEN_NAME`; otherwise it's the picked ink, else `defaultInk(id)`.
  - Every `LayerStateDTO` the room sends carries `ink` on its holder and on each standing.

- [ ] **Step 1: Failing tests:**
  - names: `"publicPlayers gives the picked ink, the default before a pick, and null for a private player"`.
  - gym-room: `"layers carry each shown climber's ink"`. Seed ua with `ink='pink'` and ub with none; after a send, the snapshot has `holder.ink === 'pink'` and ub's standing has `ink === defaultInk('ub')`.
  - gym-room: `"ink change reaches the room"`. Update ua's ink and call `forgetNames(['ua'])`; the diff has `holder.ink === 'green'`.
- [ ] **Step 2: Run** `npx vitest run apps/worker/test/names.test.ts apps/worker/test/gym-room.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add `ink` to the `playerNames` SELECT, then build `publicPlayers` on the same rows and held check. `withNames` must treat an ink change as a change, so the `dtoJson` comparison covers it.
- [ ] **Step 4: Run** `npx vitest run apps/worker`. Expected: PASS, including the existing privacy, names-forget and blocks tests.
- [ ] **Step 5: Commit** `feat(gym-room): send each climber's ink with the live layers`

### Task 4: Blend model

**Files:**
- Modify: `apps/web/src/map/print.tsx` (add exports; `inkFor` untouched)
- Test: `apps/web/src/map/print.test.ts`

**Interfaces:**
- Consumes: `INDIGO`, `HIDDEN_GREY`, `inkHex`, `defaultInk`, `tint` (Task 1); `Viewer` (existing).
- Produces:
  - `type Blend = { a: string; b: string | null; share: number; aUser: string; bUser: string | null }`
  - `individualInks(layer: LayerStateDTO | undefined, viewer: Viewer): Blend | null`: null when there's no holder and no standings.
  - `blendStops(share: number): [number, number]`
  - `climberHex(userId: string, ink: InkId | null | undefined, viewer: Viewer): string`: indigo if `userId === viewer.userId`, grey if `ink === null`, `inkHex(defaultInk(userId))` if `ink === undefined`, else `inkHex(ink)`.

- [ ] **Step 1: Failing tests** (each `it` name in quotes):
  - `'single holder is one ink'`: holder ua pink with live 300 and nobody else → `{a:'#FF48B0', b:null, share:1}`.
  - `'share by top two'`: holder ua 300 pink, ub 200 sunflower → `share` 0.6, `b` `'#FFB511'`.
  - `'holder-not-top'`: holder ua with standings `[ub 320, ua 300]` → `aUser` ua, `bUser` ub, `share` ≈ 0.484.
  - `'viewer is indigo'`: viewer.userId ub → `b === '#6F00FF'`.
  - `'signed-out-no-indigo'`: viewer.userId null → neither colour is `#6F00FF`.
  - `'hidden is grey'`: standing ink null → `'#8C8A84'`.
  - `'missing-ink-uses-default'`: ink undefined → `inkHex(defaultInk(id))`.
  - `'same ink tints the runner-up'`: both teal → `b === tint('#00838A')`.
  - `'no-holder-contested'`: holder null, standings `[ua 100, ub 100]` → `aUser` ua, share 0.5.
  - `blendStops(0.6)` → `[0.35, 0.85]`; `blendStops(0.1)` → `[0, 0.35]`; `blendStops(1)` → `[0.75, 1]`.
- [ ] **Step 2: Run** `npx vitest run apps/web/src/map/print.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The runner-up is the highest-`live` standing whose userId isn't `aUser`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(map): blend model for personal inks`

### Task 5: Draw individual walls

**Files:**
- Modify:
  - `apps/web/src/map/print.tsx`: `PrintPatterns` gains a `ht-dots` mask, a white halftone at the dense screen's grid 2.4 and r 1.25, counter-scaled by `k`.
  - New `IndividualFace({ face, blend, id, edge })`.
  - `apps/web/src/map/IsoWall.tsx`: new prop `view: 'crew' | 'individual'`, default `'crew'`. In individual view, faces use `IndividualFace` and the top fills with `blend.a` at 0.35 opacity.
  - `apps/web/src/map/FloorZones.tsx`: `ZoneInk` widens to `'c' | 'v' | 'both' | { hex: string }`.
  - `apps/web/src/map/GymMap.tsx`: new `view` prop, threaded to IsoWall and the `zoneInk` memo, which uses `{hex: blend.a}` in individual view.
- Test: `apps/web/e2e/map.spec.ts` (new describe "individual view")

**Interfaces:**
- Consumes: `individualInks`, `blendStops`, `Blend` (Task 4).
- Produces:
  - In individual view, each held wall's `<g data-wall-id>` carries `data-ink-a`, `data-ink-b` (when blended) and `data-share` (two decimals).
  - `GymMap` prop `view?: 'crew' | 'individual'`.
- **The face:**
  - a `linearGradient` with `gradientUnits="userSpaceOnUse"` from `face.pts[0]` to `face.pts[1]`, id `ig-${wall.id}-${face.key}`;
  - stops from `blendStops`;
  - the face fills with the gradient (or `blend.a`), with `mask="url(#ht-dots)"`, then the existing 1 px edge.
  - Turn frames use the flat path: fill `blend.a` at 0.77 opacity, no mask.

- [ ] **Step 1: Failing e2e.** Use the map fixture with a layer holder ua (pink, 300) and ub (sunflower, 200) on one wall. Open `/?view=individual`.
  - `'individual view blends holder and runner-up'`: that wall's `[data-wall-id]` has `data-ink-a="#FF48B0"`, `data-ink-b="#FFB511"` and `data-share="0.60"`.
  - `'crew view is unchanged'`: at `/` no element has `data-ink-a`, and the wall still has its `data-p="dense"` polygons.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/map.spec.ts -g "individual view|crew view is unchanged"` on an isolated port. Expected: FAIL.
- [ ] **Step 3: Implement** as above. Do not change any crew-view markup.
- [ ] **Step 4: Run** the same command plus the whole `map.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(map): draw individual walls in blended personal inks`

### Task 6: The view switch, key and duel bar

**Files:**
- Create:
  - `apps/web/src/map/ViewSwitch.tsx`: a segmented "Crew | Individual" control with `role="radiogroup"`, 44 px targets, `data-map-view`.
  - `apps/web/src/map/IndividualKey.tsx`: a "Climbers on this tier" list, one ink dot and name per climber in the tier's layers, you first in indigo, at most 8 rows then "+N more".
- Modify:
  - `apps/web/src/router.tsx:114`: `validateSearch` for `view: 'crew' | 'individual'`, defaulting to the stored choice.
  - `apps/web/src/screens/Map.tsx`: switch beside TierSelector; passes `view` to GymMap; shows `IndividualKey` in individual view.
  - `apps/web/src/map/WallSheet.tsx`: `SegmentDuel` gains `view`. In individual view it shows holder against runner-up using `individualInks` colours and their names (`{name} · {live}`); crew view is unchanged.
- Test: `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Consumes: `GymMap` `view` (Task 5); `individualInks` (Task 4).
- Produces: `ViewSwitch({ view, onChange })`, `IndividualKey({ layers, viewer })`.

- [ ] **Step 1: Failing e2e:**
  - `'switch flips to individual and back'`: click Individual → URL has `view=individual` and walls carry `data-ink-a`; click Crew → none do.
  - `'choice is remembered'`: pick Individual, reload `/` → still individual.
  - `'duel bar names both climbers'`: in individual view, open the wall → `[data-segment-duel]` contains `Ada · 300` and `Bo · 200`.
  - `'TV stays crew'`: `/tv` has no `data-ink-a`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole `map.spec.ts` and `live.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(map): Crew | Individual switch, climber key and ink duel bar`

### Task 7: Pick your ink on the You tab

**Files:**
- Create: `apps/web/src/profile/InkPicker.tsx`
- Modify:
  - `apps/web/src/screens/Profile.tsx`: `<Section title="Your ink">` above "Name your features".
  - `apps/web/src/safety/api.ts` or a new `profile/api.ts`: `postInk(ink: InkId): Promise<void>`.
- Test: `apps/web/e2e/profile.spec.ts`

**Interfaces:**
- Consumes: `INKS`, `defaultInk` (Task 1); `POST /api/me/ink` (Task 2).
- Produces: `InkPicker({ current: InkId })`.
  - Eight swatches as a `role="radiogroup"`, with each swatch's `aria-label` set to its ink name. The checked swatch is `me.ink ?? defaultInk(me.id)`.
  - A note under it: "This is how other climbers see you on the map. You always see yourself in indigo."
  - It saves optimistically, invalidates `ME_KEY`, and rolls back with "Couldn't save. Try again." on failure.

- [ ] **Step 1: Failing e2e:**
  - `'ink picker saves'`: with mocked `/api/me` (`ink: null`), the default swatch is checked; click Sunflower → a POST to `/api/me/ink` with `{ink:'sunflower'}`, and Sunflower is checked.
  - `'ink picker rolls back on error'`: a 500 → the previous swatch is checked and the error shows.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole `profile.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(profile): pick your ink`

### Task 8: Whole-app check

- [ ] **Run** `npm run typecheck`, `npm test` and `npm run build -w apps/web`. Expected: all green.
- [ ] **Run** `npx playwright test` on an isolated port, not 4173. Expected: all pass.
- [ ] **Play it like a climber** on a local worker with the local DB migrated to 0020. In Claude in Chrome, at desktop width and at 390 px (iframe), with two preview climbers fighting over one wall:
  - Climber 1 picks Pink on the You tab.
  - Climber 2 sends on the same wall.
  - Climber 1's map in Individual view shows indigo blending into Climber 2's ink.
  - Climber 2's map shows Pink blending into indigo.
  - The Crew view looks as before.
  - Check the console for errors.
  - Screenshot each end state.
- [ ] **Commit** any fixes the check finds as `fix(map): …`.
