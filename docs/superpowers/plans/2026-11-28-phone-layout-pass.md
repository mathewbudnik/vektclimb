# Phone Layout Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the five phone/desktop layout defects D1–D5 found by the 2026-11-28 audit.

**Architecture:** Each fix is a Tailwind class change in one component, pinned by a Playwright assertion added to the e2e spec that already mocks that screen. No new components.

**Tech Stack:** React 19, Tailwind v4, Playwright (`apps/web/e2e`).

**Spec:** `docs/superpowers/specs/2026-11-28-phone-layout-pass.md`

## Global Constraints

- Do not edit `apps/web/src/stack/`, `apps/web/src/screens/Stack.tsx`, `apps/web/src/profile/helix/`, `apps/web/src/router.tsx`, `apps/web/vite.config.ts`, `apps/web/src/design/TabBar.tsx` (other sessions own them).
- Touch targets ≥ 44 px (`min-h-11`), per DESIGN.md.
- Every new test sets its own viewport with `page.setViewportSize(...)` (the config runs each test at 390 and 1920).
- Run e2e on an isolated config: copy `playwright.config.ts` to a scratch file with a free port (e.g. 4391) in `baseURL`, `storageState` origin, and the webServer command, `reuseExistingServer: false`, and drop the second (5173 dev) webServer unless running `mastery-helix.spec.ts`. Never use the shared 4173/5173 servers.
- Commit only on branch `claude/layout-pass-75a7d1`. Never `git stash`. Never push.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A crew with a long name and 8 members at 320: D1's fix must hold with real content, not just the empty crew → the D1 test uses the `CREW` fixture (4 members, 4 feed items).
- Desktop must not change for D1/D4: `lg:grid-cols-12` must still apply; the tall-screen badge stays 144 px → D4 test also asserts the badge is 144 px at 390×844.
- The switch's bigger hit area must not swallow taps on the row text or a neighbour → D3 test taps 6 px above the switch and expects the switch to get it, nothing more.
- Inbox on phones must be unchanged (edge-to-edge rows) → D5 test asserts full width at 390.

---

### Task 1: Crew fits a 320 px phone (D1)

**Files:**
- Modify: `apps/web/src/screens/Crew.tsx:383` (the in-crew screen's outer `grid`)
- Test: `apps/web/e2e/crew.spec.ts`

- [ ] **Step 1: Write the failing test** in `crew.spec.ts`:

```ts
test('in a crew at 320 px: nothing runs off the right edge', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockCrew(page, ME_IN_CREW, CREW);
  await page.goto('/crew');
  const leave = page.getByRole('button', { name: 'Leave', exact: true });
  await expect(leave).toBeVisible();
  expect((await leave.boundingBox())!.x + (await leave.boundingBox())!.width).toBeLessThanOrEqual(320);
  const header = page.locator('[data-crew-header]');
  expect((await header.boundingBox())!.x + (await header.boundingBox())!.width).toBeLessThanOrEqual(320);
  // The sub-tabs scroll inside their own row instead of widening the page.
  const nav = page.getByRole('navigation', { name: 'Crew views' });
  expect((await nav.boundingBox())!.x + (await nav.boundingBox())!.width).toBeLessThanOrEqual(320);
});
```

- [ ] **Step 2: Run it, expect FAIL** (Leave's right edge > 320).
- [ ] **Step 3: Add `grid-cols-1` to the grid at `Crew.tsx:383`** (`grid grid-cols-1 gap-6 … lg:grid-cols-12 …`). Tailwind v4's `grid-cols-1` is `repeat(1, minmax(0, 1fr))`.
- [ ] **Step 4: Run `crew.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(crew): the crew screen fits a 320 px phone`.

### Task 2: Tier pills are 44 px touch targets (D2)

> Superseded by Task 6 (the ChipRow task does D2's change and its test). Do not run separately.

**Files:**
- Modify: `apps/web/src/map/TierSelector.tsx:51` (`h-9` → `min-h-11`)
- Test: `apps/web/e2e/map.spec.ts`

- [ ] **Step 1: Write the failing test** in `map.spec.ts` (use the file's existing gym mock, `serveGym`, as its other Individual-view tests do):

```ts
test('the tier pills are at least 44 px tall, like the view switch above them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveGym(page);
  await page.goto('/?view=individual');
  for (const radio of await page.getByRole('radiogroup', { name: 'Tier' }).getByRole('radio').all())
    expect((await radio.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
```

- [ ] **Step 2: Run, expect FAIL** (36).
- [ ] **Step 3: Change `h-9` to `min-h-11`** in the pill class list.
- [ ] **Step 4: Run `map.spec.ts`, expect all PASS** (tests that read the map's top strip positions may shift by 8 px; fix only an assertion that hard-codes the old pill height, and say so in the report).
- [ ] **Step 5: Commit** `fix(map): tier pills are 44 px touch targets`.

### Task 3: Switches have a 44 px hit area (D3)

**Files:**
- Modify: `apps/web/src/screens/Settings.tsx:127`, `apps/web/src/push/NotificationSettings.tsx:38`
- Test: `apps/web/e2e/privacy.spec.ts`

- [ ] **Step 1: Write the failing test** in `privacy.spec.ts`:

```ts
test('the switch takes a tap 6 px above its drawn edge (44 px hit area)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const posts = await mockApi(page);
  await page.goto('/settings');
  const toggle = page.getByRole('switch', { name: 'Show my name to everyone' });
  const b = (await toggle.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y - 6);
  await expect(toggle).not.toBeChecked();
  expect(posts).toEqual([{ showName: false }]);
});
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Add `after:absolute after:-inset-x-1 after:-inset-y-2 after:content-['']` to both switch buttons** (both already `relative`; 28 + 2×8 = 44). Leave the knob `<span>` as is.
- [ ] **Step 4: Run `privacy.spec.ts settings.spec.ts notifications.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(settings): switches get a 44 px hit area`.

### Task 4: The scout step fits above Continue on a 375×667 phone (D4)

**Files:**
- Modify: `apps/web/src/log/TickMoment.tsx:231` (column gap) and `:238` (badge size)
- Test: `apps/web/e2e/log.spec.ts`, inside `test.describe('scout and lock')`

- [ ] **Step 1: Write the failing test**, reusing that describe's setup (`mockApi`, `net.scout = () => scoutState({ scouts: 1 })`, `tapTwo`, `LOG 2`):

```ts
test('on a 375×667 phone the scout grade row sits above Continue; a tall phone keeps the big badge', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  // …same setup as the 'a counting send offers the scout step' test, up to the scout step being visible…
  const harder = moment(page).locator('[data-scout-step]').getByRole('button', { name: 'Harder' });
  const cont = moment(page).getByRole('button', { name: 'Continue' });
  const h = (await harder.boundingBox())!;
  expect(h.y + h.height).toBeLessThanOrEqual((await cont.boundingBox())!.y);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await moment(page).locator('[data-tick-badge]').boundingBox())!.height).toBe(144);
});
```

- [ ] **Step 2: Run, expect FAIL** on the first assertion.
- [ ] **Step 3: Implement.** Badge: `size-36 [@media(max-height:700px)]:size-24`. Column: `gap-6 [@media(max-height:700px)]:gap-4`. If the assertion still fails, also drop the headline block's gap and the tiles' height under the same query; stop there and report if it still can't fit.
- [ ] **Step 4: Run `log.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(tick): the scout step fits above Continue on short phones`.

### Task 5: Inbox column is capped on desktop (D5)

**Files:**
- Modify: `apps/web/src/screens/Inbox.tsx:103` (the `<ul data-inbox-list>`)
- Test: `apps/web/e2e/inbox.spec.ts`

- [ ] **Step 1: Write the failing test** in `inbox.spec.ts`:

```ts
test('the list is a 720 px column on desktop and edge to edge on a phone', async ({ page }) => {
  await mockInbox(page, ME, FULL);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/inbox');
  expect((await page.locator('[data-inbox-list]').boundingBox())!.width).toBeLessThanOrEqual(720);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await page.locator('[data-inbox-list]').boundingBox())!.width).toBe(390);
});
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Add `lg:mx-8 lg:mt-6 lg:max-w-[720px]`** to the list's classes.
- [ ] **Step 4: Run `inbox.spec.ts`, expect all PASS.**
- [ ] **Step 5: Commit** `fix(inbox): cap the list at 720 px on desktop`.

## Second pass (D6–D14, spec "Second pass")

Execution order after Task 1: 6, 7, 8, 9, 10, 11, 12, 13, 14, then 3, 4, 5, then 15.

Extra global constraints for these tasks:
- Copy stays as is unless a task names new copy. Accessible names `Crew`, `Individual`, `Key`, `Fit`, `Sections`, `Tier`, `Crew views` stay (specs select by them).
- New icons go in `apps/web/src/design/icons.tsx` in its `{ fill, line }` 256×256 duotone format. No package to copy from: draw simple placeholder glyphs (DESIGN.md: Phosphor-duotone placeholders until the icon pass).
- Phone rules come from the UI plan: 16 px gutter, 8 px rhythm, nothing truncates mid-sentence (names/titles only), touch ≥ 44 px.
- A test that hard-codes old geometry (positions, heights) may be updated to the new layout; say which in the report.

### Task 6: ChipRow, the shared horizontal scroller (D6, folds in D2)

**Files:**
- Create: `apps/web/src/design/ChipRow.tsx`
- Modify: `apps/web/src/map/TierSelector.tsx` (use ChipRow; pills `h-9` → `min-h-11`)
- Test: `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Produces: `export function ChipRow(props: { label?: string; role?: AriaRole; activeIndex?: number; onKeyDown?: KeyboardEventHandler<HTMLDivElement>; className?: string; children: ReactNode }): JSX.Element`. Renders one `div` with `role`/`aria-label` (only when given), `data-chip-row`, `overflow-x-auto`, `snap-x snap-proximity` (children snap to start), no visible scrollbar, `gap-2`, and a 16 px edge fade (CSS mask) on a side only while more content lies beyond it (recomputed on scroll and resize). When `activeIndex` changes (and on mount), the child at that index is scrolled into view with `{ inline: 'center', block: 'nearest' }` and `behavior: 'smooth'` unless reduced motion. Divisions (another session) will import it, so keep the props exactly as above.

- [ ] **Step 1: Write the failing tests** in `map.spec.ts` (gym mock as the file's other Individual-view tests):
  - `the tier pills are at least 44 px tall and sit in a chip row` — 390×844, `/?view=individual`: every radio in `radiogroup "Tier"` has height ≥ 44; the radiogroup has `data-chip-row`.
  - `on a 320 px phone the tier row scrolls and the picked tier comes into view` — 320×568: `document.documentElement.scrollWidth` ≤ 320; click radio `/Apex/`; its box's right edge ≤ 320 and left ≥ 0 (after `expect.poll`).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Create `ChipRow`; make `TierSelector` render its radios inside `<ChipRow label="Tier" role="radiogroup" activeIndex={TIERS.indexOf(tier)} onKeyDown={onKeyDown}>`; pills `min-h-11`.**
- [ ] **Step 4: Run `map.spec.ts` and `map-states-shots.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `feat(design): ChipRow, the scrolling chip row; tier pills use it at 44 px`.

### Task 7: Crew leads with Start and Join; sub-tabs scroll (D7)

**Files:**
- Modify: `apps/web/src/screens/Crew.tsx` (`Empty`/`RosterSheet` at lines ~40–60; the `Crew views` nav at ~464)
- Test: `apps/web/e2e/crew.spec.ts`

**Interfaces:** Consumes `ChipRow` from Task 6.

- [ ] **Step 1: Write the failing tests** in `crew.spec.ts`:
  - `no crew at 375×667: Start and Join are on the first screen, no placeholder lines` — `mockCrew(page, ME, null)`, `/crew`: button `Create` and the join code field are inside the viewport and above the tab bar (`box.y + box.height <= tabBar.y`, tab bar = `navigation "Main"`); `page.getByText('No climbers yet')` has count 0.
  - `signed out at 375×667: the sign-in link is on the first screen` — `mockCrew(page, null)`: link `Sign in` box bottom ≤ tab bar top.
  - `in a crew: the sub-tabs are a chip row and the picked one is in view at 320` — `ME_IN_CREW, CREW`, 320×568: `navigation "Crew views"` contains `[data-chip-row]`; click `Activity`; its box right edge ≤ 320.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Delete `RosterSheet` and `EMPTY_ROWS`; `Empty` becomes a top-aligned column (`flex flex-col gap-4 px-4 py-6 lg:max-w-[420px] lg:px-8 lg:py-10`) holding its children. Inside `<nav aria-label="Crew views" className="border-b border-hair">`, put the tab buttons in `<ChipRow activeIndex={…current tab index…}>`.
- [ ] **Step 4: Run `crew.spec.ts crew-shots.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `fix(crew): Start and Join lead the empty crew screen; sub-tabs scroll`.

### Task 8: Segmented control; the map view switch uses it (D8)

**Files:**
- Create: `apps/web/src/design/Segmented.tsx`
- Modify: `apps/web/src/map/ViewSwitch.tsx`
- Test: `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Produces: `export function Segmented<T extends string>(props: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; dataAttr?: Record<string, string> }): JSX.Element` — a `radiogroup` (aria-label `label`) drawn as one rounded track (`border border-hair-strong bg-bg rounded-full p-0.5 shadow-sm`), segments `min-h-10` inside a 44 px track, the selected one `bg-fg text-bg`; roving tabindex and arrow keys as ViewSwitch has now; `pressFeedback('tick')` and `stopPropagation` on pointer down as now.

- [ ] **Step 1: Failing test** `the view switch is one 44 px segmented control` — 390×844, `/`: `radiogroup "Map view"` box height is 44 (±1) and both radios lie inside it; clicking `Individual` checks it (existing behaviour).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement `Segmented`; `ViewSwitch` keeps its props, `data-map-view` and keyboard behaviour, and renders `Segmented`.**
- [ ] **Step 4: Run `map.spec.ts crew-map.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `feat(design): segmented control; the map view switch uses it`.

### Task 9: The Key describes today's map (D10)

**Files:**
- Modify: `apps/web/src/map/MapKey.tsx`, `apps/web/src/map/MapKey.test.tsx`

**Interfaces:**
- Produces: `MapKey({ view, extra }: { view: MapView; extra?: ReactNode })` — `extra` renders at the top of the popover above the rows, under a hairline. Task 10 passes the Individual climber list there.

- [ ] **Step 1: Failing unit test** in `MapKey.test.tsx`: `MapKeyRows` for both views contains no row titled `Pins`; `MapKey` with `extra={<p>Ink list</p>}` shows `Ink list` when opened.
- [ ] **Step 2: Run `npx vitest run src/map/MapKey.test.tsx` in `apps/web`, expect FAIL.**
- [ ] **Step 3: Remove both `pin` rows (and the `pin` swatch art if now unused); add `extra`.**
- [ ] **Step 4: Run the unit test and `map.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `fix(map): the Key no longer explains Pins`.

### Task 10: Map HUD in two rows; corner tool stack (D9)

**Files:**
- Modify: `apps/web/src/screens/Map.tsx` (HUD block ~440–490, Sections button ~495, `hudAway`), `apps/web/src/map/GymMap.tsx` (~1010–1025: Compass, Key, Fit), `apps/web/src/map/MapKey.tsx` (trigger button only), `apps/web/src/design/icons.tsx`, `DESIGN.md` (Map row + one dated line)
- Delete: `apps/web/src/map/Compass.tsx` if nothing else imports `Compass` (keep `northDeg` if used: move it into `GymMap.tsx` or leave the file with only `northDeg`)
- Test: `apps/web/e2e/map.spec.ts` (and fix `map.spec.ts:624`, which clicks `Reset map direction`)

**Interfaces:** Consumes `ChipRow` (Task 6), `Segmented` via `ViewSwitch` (Task 8), `MapKey extra` (Task 9). `GymMap` gains `tools?: ReactNode`, rendered at the top of its corner stack.

- [ ] **Step 1: Failing tests** in `map.spec.ts`, each at 390×844 and again at 375×667 where noted:
  - `the HUD is at most two rows: about 96 px` — Crew view and Individual view: `[data-map-hud]` content height (bounding box of its first child) ≤ 100 (both sizes).
  - `Key, Fit and Sections are a stack of 44 px round buttons in the bottom-right corner` — buttons `Sections`, `Key`, `Fit`: each 44×44 (±1), same x (±1), stacked vertically, right edge ≥ viewport width − 72.
  - `no north arrow; Fit turns the map back` — `button "Reset map direction"` count 0; after the existing turn gesture used at `map.spec.ts:~615`, clicking `Fit` restores the opening angle (port the old assertion from the reset test).
  - `the HUD steps aside while the sections sheet is open on a phone` — click `Sections`; `[data-map-hud]` is not visible; close the sheet; it is visible again.
  - `the Individual climber list is in the Key` — `/?view=individual`, open `Key`: the popover contains the IndividualKey list; `[data-map-hud]` does not.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - HUD row 1: `ViewSwitch` + status as plain 13 px `text-fg-muted` text, truncating (a status is a line, not a sentence) — `MapHeader` loses its pill border.
  - HUD row 2: Individual → `TierSelector`; Crew → `CrewLegend` inside `ChipRow` on one line.
  - `IndividualKey` moves out of the HUD into `MapKey extra` (Individual view).
  - Corner stack: bottom-right, `right-3 bottom-3` (`lg:right-8 lg:bottom-6`), `flex flex-col gap-2`; each tool a 44 px round button (`rounded-full border border-hair-strong bg-bg shadow-sm`) with an icon and `aria-label` (`Sections` keeps `data-open-zones`; `Key` keeps the popover; `Fit` calls the existing reset-angle and then the fit). The popover opens to the left of the stack. Drop the bottom text row (the desktop "Drag to turn" hint may stay as text at bottom-left on `lg`).
  - Icons: add `fit` (four corner brackets), `sections` (stacked layers), `key` (an `i` in a circle).
  - `hudAway = (Boolean(wall) || zonesOpen) && !wide`.
  - DESIGN.md Map row: replace the HUD description with the two-row HUD and the corner stack; add the date (owner 2026-11-28 via the mobile UI plan).
- [ ] **Step 4: Run `map.spec.ts log.spec.ts crew-map.spec.ts areas.spec.ts`-style specs: `npx playwright test -c playwright.layout.config.ts map crew-map log areas map-states gym-picker multi-gym-fixes --project=mobile`, expect PASS** apart from `multi-gym-fixes` and `crew-map:135`, which hard-code port 4173 (known artifacts). Camera-fit assertions that move because the HUD is shorter may be updated; list them.
- [ ] **Step 5: Commit** `feat(map): a two-row HUD and a corner tool stack`.

### Task 11: Sheets: one-line title, notice in the flow (D11)

**Files:**
- Modify: `apps/web/src/map/GymSheet.tsx` (`h2` at ~167 and ~216), `apps/web/src/map/WallSheet.tsx` (`data-log-notice` block at ~659)
- Test: `apps/web/e2e/areas.fixture.ts` users — put the title test in `map.spec.ts` (sections sheet) and the notice test in `log.spec.ts`

- [ ] **Step 1: Failing tests:**
  - `the sections sheet title is one line at 375` — open `Sections` (with the territory mock the zones tests use): the sheet's `h2` height ≤ 40 and has `title` = the gym name.
  - `an unverified log's notice sits above the climb rows, in the list` — use log.spec's geolocation-denied setup that produces `[data-log-notice]`: the notice's top < the first `[data-climb-row]`'s top, and both are inside the same scrolling element.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `h2`: `truncate min-w-0` + `title={gymName}`. Move the notice block into the sheet's scroll container, before the rows (keep `role="status"` and `data-log-notice`; drop `border-t`, use `border-b`).
- [ ] **Step 4: Run `map.spec.ts log.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `fix(sheets): one-line sheet title; the log notice sits above the rows`.

### Task 12: Onboarding: gym first, full screen, content at the top (D12)

**Files:**
- Modify: `apps/web/src/screens/Onboarding.tsx`, `apps/web/src/gym/GymFirstRun.tsx`
- Test: `apps/web/e2e/onboarding.spec.ts` (and `gym-select.spec.ts` if a first-run test assumed the dialog on `/onboarding`)

**Interfaces:** Gym storage/context: `useGym().setGym`, `readGym()` from `gym/storage`, `PLAYABLE_GYMS`, `postHomeGym` — as `GymFirstRun` uses them now.

- [ ] **Step 1: Failing tests** in `onboarding.spec.ts`, 375×667, storage without `vekt.gym` (override `storageState` as `gym-select.spec.ts` does), a signed-in account whose profile is not complete:
  - `the first step picks the gym: a full-screen list, no dialog` — `/onboarding`: `getByRole('dialog')` count 0; buttons `Silver Street` and `Memorial City` visible; `navigation "Main"` is covered (`document.elementFromPoint` at its centre is not inside it).
  - `after the gym, the profile step: content at the top, Save on screen` — click `Silver Street`: heading `Profile` box top ≤ 120; the step's main button is inside the viewport.
  - With `vekt.gym` already set, `/onboarding` starts at the profile step (no gym step).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `GymFirstRun` returns `null` on `/onboarding`. `OnboardingScreen` adds a `'gym'` step before `profile`, shown when no gym is remembered and the URL names none; it lists `PLAYABLE_GYMS` as 44 px rows and on pick does what `GymFirstRun.choose` does. The step counter counts it. The onboarding screen renders as `fixed inset-0 z-40 overflow-y-auto bg-bg` with top/bottom safe-area padding, so it covers the tab bar. `Panel` aligns to the top on phones (`justify-start`), and its main action sits in a `sticky bottom-0` bar with `pb-[max(env(safe-area-inset-bottom),1rem)]`.
- [ ] **Step 4: Run `onboarding.spec.ts gym-select.spec.ts privacy.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `fix(onboarding): pick the gym first, full screen, content at the top`.

### Task 13: 56 px header with the top safe area (D13)

**Files:**
- Modify: `apps/web/src/design/Frame.tsx`
- Test: `apps/web/e2e/settings.spec.ts`

- [ ] **Step 1: Failing test** `the header bar is 56 px on a phone` — 390×844, `/settings` and `/inbox` (mocked signed in): the `header` containing the `h1` is 56 px tall (±1).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Header `h-14` at every width plus `pt-[env(safe-area-inset-top)]` with `box-content`, so the bar is 56 px below the inset.
- [ ] **Step 4: Run the full e2e on the mobile project** (header height moves everything 8 px; fix only assertions that hard-code positions and list them).
- [ ] **Step 5: Commit** `fix(frame): 56 px header that clears the top safe area`.

### Task 14: The climb tile and the focus tag never overlap (D14)

**Files:**
- Modify: `apps/web/src/map/GymMap.tsx` (`Callouts` for the selected wall; `climbTile`), `apps/web/src/map/ClimbTile.tsx`
- Test: `apps/web/e2e/map.spec.ts`

- [ ] **Step 1: Failing test** `with a wall open at 390, the tile carries the focus line and no floating tag overlaps it` — open the wall the existing climb-tile tests use, at 390×844: no `[data-label]` callout box for the selected wall intersects the tile's box; the tile contains the wall's state line text (e.g. `base 57% held` from the fixture's layer state, or whatever the tag showed before).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `ClimbTile` gains `line?: string`, shown under its title in 12.5 px muted text. When `climbTile` is shown, `GymMap` passes the selected wall's tag text as `line` and does not draw that wall's callout.
- [ ] **Step 4: Run `map.spec.ts map-states-shots.spec.ts`, expect PASS.**
- [ ] **Step 5: Commit** `fix(map): the climb tile carries the focus line; no tag over the tile`.

### Task 15 (controller, not a subagent): verify

- [ ] `npm test` and `npm run typecheck` pass.
- [ ] Full e2e on the isolated config passes (failures only in specs hard-coding 4173/5173 are known port artifacts; list them).
- [ ] Rebuild, re-run the audit script against the local worker, compare before/after, and send before/after screenshots at 390 and desktop for each fixed screen.
