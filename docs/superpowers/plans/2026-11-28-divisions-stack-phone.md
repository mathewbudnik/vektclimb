# Divisions Stack on Phones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Divisions floor stack opens with no long task over 50 ms and animates at ≥ 55 fps on a 4×-throttled 390×844 phone, and reads cleanly: opaque division-coloured slabs, one gym map on the focused floor, labels clear of the slabs, a chip row that never clips at both edges.

**Architecture:** `Planes.tsx` keeps its props and GSAP spring. Each floor becomes a small plain-slab `<svg data-slot>` (transform-only animation) plus a separate small label `<svg data-plane>` that moves vertically. One `FloorMap` overlay draws the gym on the focused floor, mounted after first paint and re-inked (never remounted) on tier change. Pure geometry and colour helpers live in `plate.ts` with unit tests.

**Tech Stack:** React 19, GSAP 3, Tailwind 4, Vitest, Playwright (Chromium + CDP).

**Spec:** `docs/superpowers/specs/2026-11-28-divisions-stack-phone-design.md`

## Global Constraints

- Stay inside `apps/web/src/stack/`, `apps/web/src/screens/Stack.tsx`, `apps/web/e2e/stack*.spec.ts`, `apps/web/e2e/division-ranks.spec.ts`. Do not touch `router.tsx`, `vite.config.ts`, the app shell, `apps/web/src/profile/helix/`, `apps/web/src/map/` (import from it only), or other screens.
- No CSS `filter` (any value) and no `drop-shadow`/blur anywhere in the stack. `will-change` on stack layers is `transform` only.
- Opacity is only animated for the reduced-motion 150 ms cross-fade and the map overlay's 150 ms fade-in.
- Pre-mixed colours: focused = true division colours; rest = `color-mix(in srgb, C 55%, var(--bg))`; locked = `color-mix(in srgb, C 30%, var(--bg))` with outline `var(--hair)`.
- Planes' public props (`gym, floors, mine, maxFloor, focus, onFocus, layers, viewer`) do not change.
- Never bare `git stash`. Commit only to the current branch. No push.
- E2E runs use the isolated config `pw.stack.config.ts` at the repo root (untracked, port 4291, builds first; never commit it): `npx playwright test -c pw.stack.config.ts --project=mobile --project=desktop <spec>`; perf: `--project=perf-mobile stack-perf`. Do not commit `pw.stack.config.ts`, `test-results-stack/`, `apps/web/e2e/zz-*.spec.ts`.
- Unit tests: `npm test -w apps/web -- src/stack`. Typecheck: `npm run typecheck -w apps/web`.

## Review Focus

1. Window resize / rotation mid-spring: slabs, labels and the map overlay must snap together to the new layout (no map left floating at the old slot).
2. Tapping a new floor before the previous spring lands: the map must end on the last-tapped floor only, and must not flash on the floor being left.
3. Reduced motion: no travel; map visible at once on the new floor; slot opacity ends at 1.
4. Signed out (`mine = null`, `maxFloor = 0`): floors 1–8 render locked, floor 0 focused with its map; no underline.
5. Gym changes (other gym's payload): plate geometry and map recompute from the new `gym`.

Pinned tests: (1) in Task 3's "resize keeps the map on the focused slab", (2) in Task 3's "double tap ends with the map on the last floor", (3) existing reduced-motion test (Task 2 keeps it green), (4) existing signed-out test plus Task 2's locked-ink assertion, (5) covered by `useMemo` deps on `gym` — reviewer checks.

---

### Task 1: Plate geometry and slab ink helpers

**Files:**
- Create: `apps/web/src/stack/plate.ts`
- Create: `apps/web/src/stack/plate.test.ts`

**Interfaces:**
- Produces:
  - `export const VIEW = { angle: Math.PI / 8 }`, `export const SLAB = 14`
  - `export type Plate = ReturnType<typeof plateOf>`; `export function plateOf(gym: GymPayload)` — moved verbatim from `Planes.tsx:33-58`.
  - `export const pt = (p: Pt) => string` — moved from `Planes.tsx:269`.
  - `export function slabSides(plate: Plate): { a: Pt; b: Pt; left: boolean }[]` — moved from the `sides` memo in `Planes.tsx:213-223`.
  - `export type InkState = 'full' | 'rest' | 'locked'`
  - `export function slabInk(floor: number, state: InkState): { top: string; left: string; right: string; stroke: string; strokeWidth: number }` — `full`: `top = meta.topFill`, `left = meta.rimLight`, `right = meta.rimDark`, `stroke = meta.accent`, width 2.4; `rest`: each of top/left/right/stroke as `color-mix(in srgb, X 55%, var(--bg))`, width 1.3; `locked`: same at 30%, `stroke = 'var(--hair)'`, width 1.

- [ ] **Step 1: Write failing tests** in `plate.test.ts`:
  - `slabInk(2, 'full')` equals `{ top: divisionMeta(2).topFill, left: divisionMeta(2).rimLight, right: divisionMeta(2).rimDark, stroke: divisionMeta(2).accent, strokeWidth: 2.4 }`.
  - `slabInk(5, 'rest').top === \`color-mix(in srgb, ${divisionMeta(5).topFill} 55%, var(--bg))\``.
  - `slabInk(7, 'locked').stroke === 'var(--hair)'` and `.left` contains `30%`.
  - For every floor 0–8 and every state, no value contains `saturate` or `filter`.
  - `slabSides(plateOf(gym))` for the fixture gym (`apps/web/e2e/fixtures/sst-gym.json`, read with `readFileSync`) returns exactly 2 sides, one with `left: true`.
- [ ] **Step 2:** Run `npm test -w apps/web -- src/stack/plate` → FAIL (module missing).
- [ ] **Step 3:** Create `plate.ts` with the moved code and `slabInk`; make `Planes.tsx` import `VIEW`, `SLAB`, `plateOf`, `pt`, `slabSides` from it and delete its local copies (no behaviour change yet).
- [ ] **Step 4:** Run unit tests and `npm run typecheck -w apps/web` → PASS.
- [ ] **Step 5:** Commit `feat(stack): plate geometry and pre-mixed slab ink helpers`.

---

### Task 2: Plain slabs, small layers, labels outside the scaled layers

**Files:**
- Modify: `apps/web/src/stack/Planes.tsx`
- Modify: `apps/web/e2e/stack.spec.ts`
- Create: `apps/web/e2e/stack-perf.spec.ts` (already drafted, untracked, in the worktree: commit it in this task; add `test.skip(({ viewport }) => (viewport?.width ?? 0) >= 640, 'phone measurement')` at the top)

**Interfaces:**
- Consumes: Task 1's `plate.ts` exports.
- Produces (DOM contract later tasks and tests rely on):
  - Slab: `<svg data-slot={i}>` — absolutely positioned, sized to the plate box `plate.width*k + 2*16` × `(plate.height*k + SLAB + 2*16)`, CSS-transformed by GSAP (`x`, `y`, `scale`, `transformOrigin` at the plate centre), `will-change: transform`, z-order bottom floor first and focused on top (z 20). Contains `<g transform="scale(k) …">` with `data-ink={'full'|'rest'|'locked'}`, and `data-reached` on that group when `i <= maxFloor` (exactly one per reached floor). Slab polygons have `pointer-events` and `onClick={() => onFocus(i)}`; the svg is not a tab stop.
  - Label: `<svg data-plane={i} role="button" tabIndex={0} aria-label={name} aria-current={i===focus?'true':undefined}>` — contains `<rect data-hit>` (≥ 44 px tall on desktop, `min(44, 0.78·g)` on phone as today), the `DivisionCrest`, `<text>` with the name, the leader `<line data-leader>`, and the mine underline `<rect fill={COLOR.c}>` only on your floor. Moves by GSAP `y` only (`will-change: transform`), same ease/duration/delay as its slab. Enter/Space call `onFocus`.
  - `slotAt` gains the label y: `labelY = slotY + cy + (plate.leftY*k - cy) * scale` where `cy = plateH/2` (the plate's left corner after scaling about its centre).
- Layout rules (phone `< 640` and desktop): labels right-aligned (`textAnchor="end"`) to a column whose right edge is the slab's left corner x at rest scale minus 8 px; crest drawn left of the name; leader from the name's end + 4 px to the slab's left corner at rest scale. Nothing of a label is left of its crest. Remove the vertical spine tick. `layoutFor` keeps its sizing logic but must leave `colW` room for the focused (1.16×) slab not to cover labels.
- No map, no zones, no walls, no tier flourishes, no `url(#map-ink-*)` in slabs in this task (Task 3 adds the map overlay). Remove `filter` and opacity from the GSAP `set`/`to` calls (except the reduced-motion cross-fade). Remove the `inked` state (Task 3 reintroduces landing for the map).

- [ ] **Step 1: Update and add e2e tests in `stack.spec.ts`:**
  - Lines 33–34: `[data-plane="N"] [data-reached]` → `[data-slot="N"] [data-reached]`.
  - Lines 216–217 become: `await expect(page.locator('[data-slot="3"] [data-ink="full"]')).toHaveCount(1); await expect(page.locator('[data-slot="4"] [data-ink="locked"]')).toHaveCount(1);`
  - 'nine slabs' test: replace the `art` locator with `[data-slot="7"] [data-ink]`.
  - New test `labels clear of every slab, leaders start at their label, no overlaps` — for focus in `[0, 5, 8]` (click `[data-floor-pick=F]`, wait 900 ms): collect every `[data-plane] text` and `[data-plane] [data-leader]` box and every `[data-slot] [data-ink]` box; assert: each text's right ≤ min slab left + 1; each leader's left ≥ its own label text's right − 1; no two label text boxes intersect; every label and slab box lies inside the `figure` box (±1 px).
  - New test `no stack element uses a CSS filter` — every element under `figure` has computed `filter === 'none'` and `will-change` not containing `filter`, after the intro and after a tap.
- [ ] **Step 2:** Run `npx playwright test -c pw.stack.config.ts --project=mobile --project=desktop stack.spec` → new/changed tests FAIL.
- [ ] **Step 3:** Rewrite `Planes.tsx` to the contract above (slab component draws `slabSides` faces and plate polygon with `slabInk(floor, state)` where state = `i === focus ? 'full' : i <= maxFloor ? 'rest' : 'locked'`; Alphane keeps `url(#alphane-prism)` stroke on its top when full; the shared defs svg keeps only `alphane-prism`).
- [ ] **Step 4:** Run `stack.spec`, `division-ranks.spec` (mobile + desktop) → PASS. Run perf: `npx playwright test -c pw.stack.config.ts --project=perf-mobile stack-perf --reporter=line` and record the `open:`/`change:` lines in the commit message body. Expect open ≤ 50 ms; if open still has a task > 50 ms, mount the slab list inside `startTransition` after the first measured size (render nothing on the first commit but the wrapper) and re-measure.
- [ ] **Step 5:** Commit `perf(stack): plain opaque slabs on small transform-only layers; labels outside the scale` with the measured numbers.

---

### Task 3: One gym map overlay on the focused floor

**Files:**
- Create: `apps/web/src/stack/FloorMap.tsx`
- Modify: `apps/web/src/stack/Planes.tsx`
- Modify: `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Consumes: `plate.ts` (`VIEW`, `Plate`, `pt`), Task 2's slab box and `slotAt`.
- Produces: `export const FloorMap = memo(function FloorMap(props: { gym: GymPayload; plate: Plate; k: number; floor: number; layers: Map<string, LayerStateDTO>; viewer: Viewer }): JSX.Element)` — returns an SVG `<g data-map={floor} transform="scale(k)">` in the same local coordinates as a slab's `data-ink` group: the `PrintPatterns`/`MapPatterns` defs it needs, the plate clip, `FloorLines`, `FloorZones`, the walls (`IsoWall`, `mode="lift"`, keyed by wall id), and the tier flourishes moved from the old `PlaneArt` (Platinum+ fins, Spectre/Jade/Terranova/Alphane sparks and bolts, all keyed CSS animations kept). `placeWall` results are memoised on `gym` only; `floor` changes only change ink props.
- In `Planes.tsx`: one overlay `<svg data-map-layer>` with the slab box size, z 30, `will-change: transform`, positioned with the same `slotAt` transform as the **landed** floor (`inked` state, set when the focused slab's tween completes, at once under reduced motion, and on resize). At tap: `gsap.set(overlay, { opacity: 0 })`. On land: set its transform to the focused slot, `startTransition(() => setInked(focus))`, then `gsap.to(overlay, { opacity: 1, duration: 0.15 })`. First mount: render `FloorMap` only after the first paint (`useEffect` → `startTransition(() => setMapReady(true))`).

- [ ] **Step 1: Write failing e2e tests** in `stack.spec.ts`:
  - `the gym map draws once, on the focused floor`: after load, `[data-map]` count 1 with attribute `data-map="2"`; `[data-slot] [data-wall]` count 0; `[data-map-layer] [data-wall]` count = fixture walls length. Click `[data-floor-pick="8"]`, expect.poll `[data-map]` attr `8`.
  - `double tap ends with the map on the last floor`: click picks 3 then 6 within 100 ms; poll `[data-map]` = `6`; overlay computed opacity polls to `1`.
  - `resize keeps the map on the focused slab`: after load, `page.setViewportSize` to 700×900 then back; after 300 ms the overlay's bounding box top-left equals `[data-slot="2"]`'s (±2 px).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `FloorMap.tsx` and the overlay in `Planes.tsx`.
- [ ] **Step 4:** Run `stack.spec`, `division-ranks.spec` (mobile + desktop), unit tests, typecheck → PASS. Run perf 2× → every run: open and change max long task ≤ 50 ms, both ≥ 55 fps. If the tap's land re-ink exceeds 50 ms, keep the walls mounted and only pass the new `tier`/`layer` (verify with React that `IsoWall` keys are stable) before anything else.
- [ ] **Step 5:** Commit `perf(stack): draw the gym once, on the focused floor` with the perf lines.

---

### Task 4: Phones get the standings first; the stack opens from "See the ladder"

(Replaces the earlier chip-row task: the parent session's mobile UI plan, `/Users/mathewbudnik/vektclimb/docs/superpowers/specs/2026-11-28-mobile-ui-plan-design.md` § Divisions, moves the stack off the top on phones, and the floor chip row belongs to the layout-pass session. Do not change `FloorPicker`'s markup or scroll behaviour.)

**Files:**
- Create: `apps/web/src/stack/LadderSheet.tsx`
- Create: `apps/web/src/stack/useWide.ts`
- Modify: `apps/web/src/screens/Stack.tsx` (layout only; `FloorPicker` untouched)
- Modify: `apps/web/src/stack/Board.tsx` (league card only)
- Modify: `apps/web/e2e/stack.spec.ts`, `apps/web/e2e/division-ranks.spec.ts`, `apps/web/e2e/stack-perf.spec.ts`

**Interfaces:**
- Consumes: `Planes` (props unchanged).
- Produces:
  - `export function useWide(): boolean` — `true` when `matchMedia('(min-width: 1024px)')` matches, live-updating on change (same breakpoint as Tailwind `lg`).
  - `export function LadderSheet(props: { onClose: () => void; children: ReactNode }): JSX.Element` — a bottom sheet: `role="dialog"`, `aria-modal="true"`, `aria-label="The ladder"`, `data-ladder`, a backdrop (click closes), a grab handle, one title line "The ladder", a 44×44 close button `aria-label="Close"`, Escape closes, focus moves to the close button on open. Body is a `relative` box of height `min(70vh, 560px)` holding `children`. Slides up 0.2 s (`motion/react`, as `WeekResult` does); reduced motion: fade only. Respects `env(safe-area-inset-bottom)`.
  - `Board` gains `onLadder?: () => void`. When given, the league card shows a "See the ladder" button (`data-see-ladder`, ≥ 44 px tall, `vekt-chip` style) and, on phones (`lg:hidden`), a one-line short rule `data-rule-short` inside the card: `Top {up} up to {above} · bottom {down} down to {below}` (omit a part when its count is 0 or the floor has no neighbour; no "Ties…" sentence). The existing `data-rule` paragraph stays in the DOM, `hidden lg:block`. The league card's padding and crest shrink on phones so the card is ≤ 96 px tall at 375 px.
- `Stack.tsx` layout:
  - `useWide()` true (≥ 1024 px): exactly today's layout (stack figure on the right, board on the left), no ladder button.
  - false: no stack figure in the page (Planes is not mounted at all). Order: `FloorPicker`, `Board` (with `onLadder={() => setLadder(true)}`). When `ladder` is true, render `<LadderSheet onClose={…}><Planes …same props…/></LadderSheet>` inside `AnimatePresence`. Picking a floor in the sheet calls `setPicked` and keeps the sheet open.

- [ ] **Step 1: Write failing e2e tests** in `stack.spec.ts`:
  - Add helper `async function ladder(page: Page)` — if `page.viewportSize()!.width < 1024`, click `[data-see-ladder]` and wait for `[data-ladder] [data-plane]` count 9; otherwise no-op. Call it in every existing test that reads `[data-plane]`, `[data-slot]` or `[data-map]`, right after the page shows the board. The 'nine slabs' test's last block becomes: on `< 1024`, heading and `[data-row="p1"]`..`p3` in viewport (before opening the ladder), then open the ladder and expect `[data-plane="0"]` and `[data-plane="8"]` in viewport; on `≥ 1024` unchanged.
  - `phone first screen: chips, compact card, week switch and three rows` — `test.skip` at ≥ 1024; `page.setViewportSize({ width: 375, height: 667 })`; expect `[data-floor-pick="0"]` visible, league heading visible, `[data-rule-short]` has text `Top 4 up to Platinum · bottom 3 down to Silver` (default board fixture, Gold), `This week` button visible, `[data-row="p1"]`, `p2`, `p3` each `toBeInViewport({ ratio: 1 })`; `figure` count 0; `document.documentElement.scrollWidth === innerWidth`.
  - `the ladder sheet opens, picks a floor and closes` — `< 1024` only: click `[data-see-ladder]`; dialog `The ladder` visible; click `[data-plane="3"] [data-hit]`; Platinum heading visible behind; press Escape; dialog count 0.
  - `desktop keeps the stack beside the board at 1280` — `≥ 1024` only: `setViewportSize({ width: 1280, height: 800 })`; `[data-see-ladder]` count 0; `figure [data-plane]` count 9; every `[data-plane] text` box inside the `figure` box.
  - `division-ranks.spec.ts:73`: open the ladder first on `< 1024` (same helper, copied locally).
- [ ] **Step 2:** Run `npx playwright test -c pw.stack.config.ts --project=mobile --project=desktop stack.spec division-ranks` → new tests FAIL.
- [ ] **Step 3:** Implement `useWide`, `LadderSheet`, the `Board` card changes and the `Stack.tsx` layout.
- [ ] **Step 4:** Update `stack-perf.spec.ts`: on phones "open" now means tapping `[data-see-ladder]` (sample starts, then the click), and "change" taps `[data-plane="8"] [data-hit]` inside the sheet. Run stack.spec + division-ranks (mobile + desktop), unit tests, typecheck, and perf ×2 → PASS; record the perf lines in the commit body.
- [ ] **Step 5:** Commit `feat(stack): phones show the standings first; the stack opens from See the ladder`.

---

### Task 5: The floor row uses layout-pass's shared ChipRow

(layout-pass committed the shared scrolling chip row in fea3c70 on `refs/heads/claude/layout-pass-75a7d1` and asked Divisions to use it. Copy the file byte-for-byte so both branches add the identical file and merge cleanly; never edit it here.)

**Files:**
- Create: `apps/web/src/design/ChipRow.tsx` — exactly `git show fea3c70:apps/web/src/design/ChipRow.tsx` (verify with `git diff --no-index` against that output: no difference).
- Modify: `apps/web/src/screens/Stack.tsx` (`FloorPicker` only)
- Modify: `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Consumes: `ChipRow({ label?: string; role?: AriaRole; activeIndex?: number; onKeyDown?: KeyboardEventHandler<HTMLDivElement>; className?: string; children: ReactNode })` — one div with `data-chip-row`, `overflow-x-auto`, snap, `gap-2`, 16 px edge fade only where more lies beyond, scrolls `children[activeIndex]` to the centre on mount and change.
- `FloorPicker` renders `<ChipRow role="group" label="League floors" activeIndex={focus} className="-mx-4 mb-4 border-b border-hair px-4 lg:mx-0 lg:gap-0 lg:px-0 @container">` with the same chip buttons as today (`data-floor-pick`, `aria-pressed`, `title`, crest, name, your-floor dot, ≥ 44 px tall). Delete FloorPicker's own scroll effect and `row` ref.

- [ ] **Step 1: e2e** in `stack.spec.ts`: `the floor row is the shared chip row` — `[role="group"][aria-label="League floors"]` has attribute `data-chip-row`; at < 640 after picking chip 8 (wait 600 ms) `[data-floor-pick="8"]` is fully inside the row's box; at ≥ 1024 the row does not overflow (existing assertions stay).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Copy the file, change `FloorPicker`. **Step 4:** Run stack.spec + division-ranks (mobile + desktop) → PASS; typecheck.
- [ ] **Step 5:** Commit `refactor(stack): the floor row uses the shared ChipRow (from layout-pass fea3c70)`.
