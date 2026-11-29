# Mastery Helix on phones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Below 1024 px the You-tab helix is a light SVG renderer with 44 px controls and a readable day-one state; three.js loads only on wide screens or an explicit "3D" tap.

**Architecture:** A pure 2D projection (`projection2d.ts`, built on `geometry.ts`) turns nav refs into screen points and SVG strand paths. `HelixFlat.tsx` draws them with a rAF loop on refs and emits the same `ProjectionFrame` the 3D canvas emits, so `HelixOverlay`, `NodeSheet` and `useHelixNav` stay as they are. `MasteryHelix.tsx` picks the renderer synchronously from `matchMedia`.

**Tech Stack:** React 19, TypeScript, Tailwind 4, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-helix-on-phones-design.md`

## Global Constraints

- Work only in `apps/web/src/profile/helix/`, `apps/web/e2e/mastery-helix.spec.ts`, new `apps/web/e2e/profile-helix-phone.spec.ts`. Do not touch `Profile.tsx`, `router.tsx`, `vite.config.ts`, the shell or tab bar, `HelixCanvas.tsx` internals (one exception in Task 3: an optional `active` prop that drives `frameloop`).
- Wide breakpoint: `(min-width: 1024px)`. Below it: 2D renderer.
- The phone path imports nothing but types from `./HelixCanvas`. `HelixCanvas` stays behind `lazy(() => import('./HelixCanvas'))`.
- No CSS or WAAPI animations in the 2D renderer or overlay additions (`profile.spec.ts` asserts `document.getAnimations().length === 0` under reduced motion). Motion is rAF writing to refs.
- Every helix control below 1024 px is ≥ 44 px tall (`min-h-11`).
- No `truncate` on the archetype heading, the day-one hint or the rung readout.
- Keep every existing `data-*` hook (`data-mastery-helix`, `data-depth`, `data-helix-canvas`, `data-helix-inspect`, `data-pillar-pill`, `data-inspect-pillar`, `data-helix-back`, `data-rung-scrub`, `data-target`, `data-signature-callout`, `data-focal-readout`, `data-day-one-hint`, `data-helix-archetype`, `data-helix-sends`).
- Never bare `git stash`. Commit on the current branch only. No push.
- Tests: `cd apps/web && npx vitest run src/profile` and `npx playwright test -c /private/tmp/claude-501/-Users-mathewbudnik-vektclimb--claude-worktrees-helix-phone-f0b847/3dd1ec6e-e04f-42c1-9806-c5baa29dc32c/scratchpad/perf/helix.pw.config.ts profile mastery-helix` from the repo root (own ports 4391/5391, never reuses another server). Typecheck: `npm run typecheck -w apps/web`.

## Review Focus

- A window resized across 1024 px mid-session (desktop browser narrowed, iPad rotated): the renderer swaps without errors and nav state survives. Owned by Task 2 (renderer hook listens to `change`).
- Helix scrolled off screen or tab hidden: auto-spin stops (no rAF burning battery). Owned by Task 2.
- A vertical swipe that starts on the helix in orbit scrolls the page; a horizontal one turns it, a tap opens Inspect. Owned by Task 2 + e2e in Task 3.
- Day one at 390 px: hint fully readable, no horizontal page overflow. Owned by Task 3.
- "3D" tapped on a phone then Back: returns to 2D orbit, no WebGL left mounted. Owned by Task 3.

---

### Task 1: Pure 2D projection

**Files:**
- Create: `apps/web/src/profile/helix/projection2d.ts`
- Test: `apps/web/src/profile/helix/projection2d.test.ts`

**Interfaces:**
- Consumes: `geometry.ts` (`nodePosition`, `strandPoint`, `edgeArcPoints`, `rungY`, `yAtT`, `HELIX_RADIUS`, `HELIX_Y_MIN`, `frontFacingRung`), `model.ts` (`HelixMastery`, `PillarId`, `PILLAR_IDS`, `helixMetrics`).
- Produces:
  ```ts
  export type FlatView = { yaw: number; pitch: number; panY: number; depth: HelixDepth; width: number; height: number; wireHeight: number };
  export type FlatCamera = { sx: number; sy: number; cx: number; cy: number; worldCy: number };
  export function flatCamera(view: FlatView): FlatCamera;
  export function projectPoint(p: Vec3, view: FlatView, cam: FlatCamera): { x: number; y: number; z: number };
  export type StrandRun = { pillar: PillarId; front: boolean; solid: boolean; d: string };
  export function strandRuns(view: FlatView, cam: FlatCamera, solidHeight: number, steps?: number): StrandRun[];
  export function projectFrame(mastery: HelixMastery, view: FlatView, cam: FlatCamera, out?: ProjectionFrame): ProjectionFrame;
  ```
  (`HelixDepth` from `./useHelixNav`, `ProjectionFrame` type from `./HelixCanvas` — type-only import.)

Rules the code must follow:
- Rotation matches three.js `rotation.y = yaw` then a tilt about X by `pitch`: `x1 = x·cos(yaw) + z·sin(yaw)`, `z1 = −x·sin(yaw) + z·cos(yaw)`, `y2 = y·cos(pitch) − z1·sin(pitch)`, `z2 = y·sin(pitch) + z1·cos(pitch)`. Screen: `x = cx + x1·sx`, `y = cy − (y2 − worldCy)·sy`, returned `z = z2`.
- `sx = min(width·0.28, 150) / HELIX_RADIUS`; `cx = width/2`.
- Orbit: fit world Y range `[HELIX_Y_MIN, yAtT(wireHeight)]` into `[24, height − 72]` (`sy` = available px / range, `worldCy` = range midpoint, `cy` = midpoint of that band).
- Inspect: `sy = (height − 96) / (rungY(4.5) − rungY(0))` (about 4.5 rung gaps visible), `worldCy = panY`, `cy = height/2`. Node: same `sy`, `worldCy = panY − 0.65`.
- `strandRuns`: sample each pillar over `t ∈ [0, wireHeight]` (`steps` default 140), split into contiguous runs whenever front (`z > 0`) or solid (`t ≤ solidHeight`) changes; adjacent runs share their boundary point so no gaps. `d` is `M x,y L x,y …` with 1 decimal.
- `projectFrame`: for every node, `x, y` from `projectPoint(nodePosition(pillar, rung))`, `frontness = z / HELIX_RADIUS`, `inView = x ∈ [−24, width+24] && y ∈ [−24, height+24]`; `frontRung = frontFacingRung(yaw)`; reuses `out` when given (no allocation per frame).

- [ ] **Step 1: Write failing tests** in `projection2d.test.ts`:
  - `faces a node to the front`: with `yaw = yawToFaceNode('terrain', 5)`, `pitch 0`, inspect view 390×700 at `panY = rungY(5)`, `projectFrame(...).nodes['terrain-overhang']` has `frontness > 0.8`, `|x − 195| < 2`, `|y − 350| < 2`.
  - `orbit fits the whole helix`: full mastery fixture (`POWER_MASTERY` or any non-empty fixture from `fixtures.ts`), orbit 390×390, `wireHeight 1`: every node `y` within `[20, 322]` and `x` within `[195 − 110, 195 + 110]`.
  - `day one fills the stage with three rungs`: `OPEN_MASTERY`, `wireHeight = helixMetrics(OPEN_MASTERY).wireHeight`, orbit 390×390, `pitch 0`: rung-0 nodes have `y > 230`, rung-2 nodes have `y < 100` (three rungs span most of the stage).
  - `strand runs cover the strand without gaps`: concatenating the points of runs for one pillar yields `steps + 1 + (runs − 1)` points; there is at least one `front: true` and one `front: false` run; with `solidHeight 0` no run is `solid`.
  - `reuses the out frame`: `projectFrame(m, v, c, f) === f`.
- [ ] **Step 2:** `cd apps/web && npx vitest run src/profile/helix/projection2d.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `projection2d.ts` per the rules above.
- [ ] **Step 4:** Same command → PASS; `npm run typecheck -w apps/web` clean.
- [ ] **Step 5:** Commit `feat(helix): pure 2D projection of the triple helix`.

### Task 2: `HelixFlat` renderer and the renderer switch

**Files:**
- Create: `apps/web/src/profile/helix/HelixFlat.tsx`, `apps/web/src/profile/helix/useWideScreen.ts`
- Modify: `apps/web/src/profile/helix/MasteryHelix.tsx` (renderer choice only)

**Interfaces:**
- Consumes: Task 1 exports; `HelixNavControls` from `./useHelixNav`; `ProjectionFrame` type.
- Produces:
  ```ts
  export function useWideScreen(): boolean; // matchMedia('(min-width: 1024px)'), read in useState initializer, follows 'change'
  export function HelixFlat(props: { mastery: HelixMastery; controls: HelixNavControls; reduced: boolean; onProject: (f: ProjectionFrame) => void; onRungFocus: (rung: number) => void }): JSX.Element;
  ```
  Root element: `<div data-helix-canvas data-helix-renderer="flat" style={{ touchAction: inspecting ? 'none' : 'pan-y' }} className="relative h-full w-full select-none">` containing one `<svg className="size-full">`. In `MasteryHelix`, the 3D wrapper gets `data-helix-renderer="3d"` by wrapping `LazyHelixCanvas` in `<div data-helix-renderer="3d" className="size-full">`.

Behaviour:
- Size from a `ResizeObserver` on the root.
- One rAF loop mirroring `HelixScene`'s `useFrame` target easing in `HelixCanvas.tsx` (lines ~410–460): ease `yaw`/`pitch`/`panY` toward their targets at `min(1, dt·8)`, snap under `reduced`; in orbit and not dragging and not reduced, `yaw += 0.2·dt`. In inspect, call `onRungFocus(rungClosestToY(panY))` when it changes. Each frame: compute `flatCamera`, write `d` of pre-rendered `<path>` elements via refs (React renders the path elements once per `strandRuns` count; a fixed pool of 24 paths per layer, unused ones `d=""`), move node `<g>` via `transform`, then `onProject(projectFrame(...))`.
- Loop runs continuously only when: not reduced, root intersecting the viewport (`IntersectionObserver`) and `document.visibilityState === 'visible'`. Otherwise it draws on demand: on mount, on resize, on nav change, while targets are pending, and on drag moves.
- Layers in order: back strand runs, back nodes, lit edges (`edgeArcPoints` projected, stroke `HELIX_INDIGO`, width 1, opacity 0.4), front strand runs, front nodes. Node visuals are hidden at depth ≠ orbit (the overlay draws chips there).
- Strand styles: solid front `stroke=PILLAR_COLOR` width 6; solid back `PILLAR_SHADE` width 4 opacity 0.45; above reach front `var(--hair-strong)` width 2, back width 1.5 opacity 0.6; day one (`totalSends === 0`) above-reach runs use `PILLAR_COLOR` at opacity 0.5 width 3 (front) / 2 (back). All `strokeLinecap="round"`, never dashed.
- Node visuals: mastered `r 7` indigo + white tick path; progress `r 5` paper fill with 2 px indigo ring; locked `r 3.5` no fill, `var(--hair-strong)` 1.5 px; day one locked nodes on visible rungs: `r 5` no fill, pillar-colour 2 px ring. Back nodes at opacity 0.5.
- Gestures (pointer events on the root, `TAP_SLOP_PX = 6`): orbit horizontal drag `yaw = yaw0 + dx·0.0085` (capture the pointer only after slop; a drag whose `|dy| > |dx|` at slop is abandoned so the page keeps scrolling); tap (moved ≤ 6) in orbit → `controls.enterInspect({ rung: frontFacingRung(yaw) })`. Inspect: horizontal → yaw, vertical → `panY = clamp(panY0 + dy / sy)` with bounds `[HELIX_Y_MIN + 0.4, dayOne ? rungY(EMPTY_VISIBLE_RUNGS − 1) : HELIX_Y_MAX − 0.4]`; wheel (non-passive) in inspect moves `panY` by `deltaY·−0.004`; plain wheel in orbit does nothing.
- `MasteryHelix`: `const wide = useWideScreen();` render `HelixFlat` when `!wide`, else the existing `Suspense` + `LazyHelixCanvas` (unchanged). The `Suspense` and `lazy` stay in this file.

- [ ] **Step 1:** Write `useWideScreen.ts` and `HelixFlat.tsx`, switch `MasteryHelix`.
- [ ] **Step 2:** `npm run typecheck -w apps/web` clean; `cd apps/web && npx vitest run src/profile` PASS.
- [ ] **Step 3:** `npm run build -w apps/web`; confirm the Profile chunk has no three: `grep -l WebGLRenderer apps/web/dist/assets/*.js` lists only the HelixCanvas chunk.
- [ ] **Step 4:** Run the isolated Playwright command (Global Constraints) for `profile mastery-helix`. Expected: all pass on both projects (the existing specs already exercise `data-helix-canvas` touch-action, drag-changes-pixels under reduced motion, scrub to rung 5 then tap `node:terrain-overhang`). If a mobile assertion fails, fix the renderer, not the spec.
- [ ] **Step 5:** Commit `feat(helix): light SVG helix below 1024 px; three.js only on wide screens`.

### Task 3: Phone polish, explicit 3D, phone spec

**Files:**
- Modify: `apps/web/src/profile/helix/MasteryHelix.tsx`, `apps/web/src/profile/helix/HelixOverlay.tsx`
- Create: `apps/web/e2e/profile-helix-phone.spec.ts`

**Interfaces:**
- Consumes: `useWideScreen`, `HelixFlat`, `data-helix-renderer`.
- Produces: `data-helix-3d` button (aria-pressed) in the Inspect header on phones.

Changes:
- `MasteryHelix`: `const [force3d, setForce3d] = useState(false)`; reset to false whenever `nav.depth === 'orbit'`. Renderer = 3D when `wide || force3d`. In the expanded header on phones, the right-hand hint text is replaced by a `data-helix-3d` toggle button labelled "3D" / "2D" (`min-h-11 px-3 rounded-full border border-hair-strong text-[14px] font-semibold`). Wide screens keep the existing hint text.
- `min-h-11` on: pillar pills, Inspect pillar switcher buttons, Back. Archetype `h2` loses `truncate` (wraps).
- Mobile UI plan (`/Users/mathewbudnik/vektclimb/docs/superpowers/specs/2026-11-28-mobile-ui-plan-design.md`, "You" + rules 9–11), phones only (`!wide`):
  - Order inside `[data-mastery-helix]`: header (archetype + level/sends), then the pillar mix as text (the proportion line + the three `data-pillar-pill` buttons, which carry the % text), then the stage. Wide screens keep today's order (stage, then mix).
  - Orbit stage height `h-[300px]` (day one `h-[220px]`), so the mix row plus the stage stays under 360 px. Wide keeps `lg:h-[500px]`.
  - The 3D path (wide, or phone after "3D") mounts `LazyHelixCanvas` only after the stage has intersected the viewport once (`IntersectionObserver` in `MasteryHelix`, `data-helix-pending` placeholder text "Drawing your helix…" until then), and passes a new optional prop `active?: boolean` (default true) to `HelixCanvas`, which sets `frameloop={!active ? 'never' : reduced ? 'demand' : 'always'}` — `active` is false while the stage is off screen or `document.visibilityState === 'hidden'`. This is the only change inside `HelixCanvas.tsx`.
- Inspect legibility on phones (found in the Task 2 screenshots: the grade ticks are spread evenly down the stage, so "V4" sits beside Lip, a V7 style):
  - `ProjectionFrame` (type in `HelixCanvas.tsx`) gains optional `rungYs?: number[]` (screen y of each rung's centre, length `RUNG_COUNT`). `projectFrame` in `projection2d.ts` fills it (reusing the array) from `rungY(r)` through the camera at x = 0, z = 0. The 3D canvas leaves it undefined.
  - `HelixOverlay`: when `frame.rungYs` is present and depth ≠ orbit, each `data-rung-scrub` button is absolutely positioned at its rung's y (`transform: translate3d(0, y px, 0) translate(0, -50%)`, written in `applyFrame` via refs) and hidden when the y is outside the stage; otherwise today's flex column stays.
  - `HelixFlat`: in Inspect/Node, strands of pillars other than `nav.focusPillar` (when set) draw at opacity 0.18; lit edges draw at opacity 0.16 in Inspect, and in Node only the selected node's links draw (opacity 0.6).
  - Phone spec addition: `inspect grade ticks line up with the drawing`: open Inspect via `[data-pillar-pill="terrain"]` (slab-free `ME` profile is fine), then for every visible `[data-target^="node:"]` whose rung tick `[data-rung-scrub="<rung>"]` is visible, `|chip.centerY − tick.centerY| <= 12` (rung from the node id via `STYLE_SPECS` imported from `../src/profile/helix/model`).
- `HelixOverlay`: Inspect button `min-h-11`; day-one hint and focal readout lose `truncate`, get `leading-snug` and the bar container becomes `items-end` with the pill `rounded-2xl` so two lines look right; signature callout buttons get `min-h-11` with the visible pill moved into an inner `span` (button itself transparent); rung scrub buttons `min-h-11`; node chip buttons `min-h-11`. Day-one hint text stays "Scout a climb you sent to light its style".

- [ ] **Step 1: Write the phone spec** `profile-helix-phone.spec.ts` (uses `mockProfile`, `ME`, `ZERO_PROFILE` from `./profile.fixture`; tests other than the last call `test.skip(testInfo.project.name !== 'mobile')`):
  - `phone You never downloads three.js`: record every `response` whose URL ends `.js`; open `/profile`, wait for `[data-mastery-helix]` and 1500 ms; `[data-helix-renderer="flat"]` visible; no recorded body contains `WebGLRenderer`. Then tap `[data-helix-inspect]`, tap `[data-helix-3d]`: `[data-helix-renderer="3d"]` visible and a body containing `WebGLRenderer` was received. Tap `[data-helix-back]`: depth `orbit`, `[data-helix-renderer="flat"]` visible, `[data-helix-renderer="3d"]` count 0.
  - `helix controls are thumb sized`: for every visible element matching `[data-pillar-pill], [data-helix-inspect], [data-signature-callout]` in orbit, then (after `[data-pillar-pill="terrain"]`) `[data-inspect-pillar], [data-helix-back], [data-helix-3d], [data-rung-scrub]` and visible `[data-target^="node:"]`: `boundingBox().height >= 44`.
  - `day one reads in full`: `mockProfile(page, ME, ZERO_PROFILE)`; `[data-day-one-hint]` visible, its `scrollWidth <= clientWidth` and its text is exactly `Scout a climb you sent to light its style`; `document.documentElement.scrollWidth <= clientWidth`; archetype `Uncharted`.
  - `a vertical swipe over the orbit helix stays in orbit`: touch-like pointer drag of 0,−200 px over `[data-helix-canvas]` with `page.mouse` (down, move in 8 steps, up): depth stays `orbit`. A tap (down/up without move) on the helix's centre → depth `inspect`.
  - `phone helix block is compact, mix first`: at 390, `[data-helix-stage]` height `<= 300`; the first `[data-pillar-pill]`'s `boundingBox().y` is less than `[data-helix-stage]`'s `y`. Same block at viewport 375×667 (`page.setViewportSize`) with no horizontal overflow.
  - `wide screens draw the 3D helix`: `test.skip(testInfo.project.name !== 'desktop')`; `/profile`: `[data-helix-renderer="3d"]` visible.
  - `@perf no long task over 50 ms when You opens on a phone` (perf-mobile project): `page.goto('/settings')`, wait 2500 ms, add a `longtask` PerformanceObserver via `page.evaluate`, CDP `Emulation.setCPUThrottlingRate {rate: 4}`, tap `nav[aria-label="Main"] a[href="/profile"]`, wait for `[data-mastery-helix]` then 4000 ms; max long-task duration `<= 50`.
- [ ] **Step 2:** Run the isolated Playwright command with `profile-helix-phone` → the new tests FAIL (no `data-helix-3d`, sizes under 44, hint truncated).
- [ ] **Step 3:** Make the changes above.
- [ ] **Step 4:** Isolated command for `profile mastery-helix` (includes the new file and the perf project) → all PASS; typecheck clean; vitest PASS.
- [ ] **Step 5:** Commit `feat(helix): 44 px helix controls, wrapped copy, explicit 3D on phones`.

### Task 4 (controller): measure, check by hand, report

- [ ] Rebuild, rerun the scratch perf script 3× (`helix.perf.spec.ts`), record before/after table in the spec's "after" section.
- [ ] Browser pane on this worktree's dev server at 390 px and desktop: signed out, day one, signed in; orbit → drag → pill → scrub → node → Goes with → Back → 3D → Back. Console clean. Screenshots sent.
- [ ] Commit `docs(helix): phone results`.
