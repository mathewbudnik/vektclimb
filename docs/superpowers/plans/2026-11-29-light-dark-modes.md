# Light and Dark Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The whole app gets a Light mode (periwinkle) and a Dark mode (aubergine). The mode follows the phone by default and can be chosen in Settings, and icons, buttons and the map switch with it.

**Architecture:**
- `html[data-theme]` changes from per-route `paper | obsidian` to `light | dark`.
- The mode comes from a saved choice (`system | light | dark`) and the `prefers-color-scheme` media query.
- An inline script in `index.html` sets `data-theme` before first paint. React keeps it in step afterwards.
- Every colour comes from tokens in `tokens.css`. A typed palette in `palette.ts` holds the same values, so contrast can be unit-tested.
- The map's hard-coded paper and ink move to tokens last, after `claude/map-gaps` merges.

**Tech Stack:** Vite, React 19, TanStack Router, Tailwind v4 (`@theme inline`), Vitest, Playwright (projects `mobile` 390×844 and `desktop` 1920×1080, built preview on :4173).

**Spec:** `docs/superpowers/specs/2026-11-29-light-dark-modes-design.md`

## Global Constraints

**Token values:**

| Token | Light | Dark |
|---|---|---|
| Canvas `--bg` | `#DDD4FF` | `#171326` |
| Tile `--tile` | `#EFEAFF` | `#211B38` |
| `--fg` | `#171326` | `#F4F3EE` |
| `--fg-muted` | aubergine at 68% | paper at 68% |
| `--hair` / `--hair-strong` | indigo `#6F00FF` at 18% / 34% | `#C3A8FF` at 16% / 34% |
| `--grid` | indigo at 8% | paper at 6% |
| "Yours" as text | `#5A00D1` | `#C3A8FF` |
| Rivals as text | `#B0182E` | `#FF6B7B` |
| `--vk-*` icon tokens | Paper row of DESIGN_AUDIT_SPEC §7 | Aubergine row of DESIGN_AUDIT_SPEC §7 |

**Fills are the same in both modes:** indigo `#6F00FF`, red `#F15060`, citron `#E5D849`, and the eight personal and crew inks.

**Contrast:** every text and icon pair is at least 4.5:1, and every non-text mark at least 3:1, against its surface in both modes.

**Modes:**
- Stored at `localStorage['vekt.theme']`, with values `system | light | dark`.
- If missing or unreadable, the mode is `system`.
- `system` follows `prefers-color-scheme` live.
- The TV (`/tv`, `/tv/*`) is always `dark`.
- `meta[name="theme-color"]` equals the current canvas.
- No white flash in Dark: `data-theme` is set before first paint.

**Other rules:**
- Obsidian `#121214` is retired. Paper `#F4F3EE` remains only as an art colour and the hold-pin ring.
- The primary button stays indigo with white text in both modes. Every Settings control is at least 44 px tall.
- **Copy:** the Settings section is titled "Appearance". Its options are "System", "Light" and "Dark", with the note "System follows your phone."
- **Hard rules:** no push, deploy or remote D1 changes. Never use bare `git stash`.

## Review Focus

1. **First visit on a phone in dark mode with nothing saved.** The page must never paint periwinkle or paper before going dark. Test in Task 2.
2. **localStorage throws or is blocked** (private browsing). The app must still load and follow the phone, and choosing a mode must not crash. Tests in Tasks 2 and 3.
3. **The phone switches light/dark while the app is open in System.** The app must follow without a reload. Test in Task 2.
4. **Indigo and coral surfaces inside a dark page.** Icons on the indigo button and on coral badges must keep their own `--vk-*` row, not the dark row. Test in Task 1.
5. **The TV with a saved Light choice.** It must stay dark. Test in Task 2.

---

### Task 1: Tokens and palette

**Files:**
- Create: `apps/web/src/styles/palette.ts`
- Test: `apps/web/src/styles/palette.test.ts`
- Modify: `apps/web/src/styles/tokens.css`. The theme blocks become `:root, :root[data-theme="light"]` and `:root[data-theme="dark"]`. Add a `--tile` token and `--color-tile` in `@theme inline`. Remove `--obsidian` and `--color-obsidian`. In light mode `--ink-vermilion-text` becomes `#B0182E`. Add `--ink-yours-text`. The `--vk-*` blocks key on `[data-theme="light"]` and `[data-theme="dark"]`, and the `data-surface` selectors are kept.
- Modify: every use of the removed `obsidian` token or theme name (`git grep -n obsidian -- apps/web/src ':!*Crest*' ':!*FloorMap*' ':!*identityCatalog*' ':!*PlayerCard*'`).

**Interfaces:**
- Produces: `export type ThemeName = 'light' | 'dark'`.
- Produces: `export const PALETTE: Record<ThemeName, { bg: string; tile: string; fg: string; fgMuted: string; yoursText: string; rivalText: string }>`. All values are opaque hex. `fgMuted` is the flattened 68% mix over `bg`.
- Produces: `export function contrast(a: string, b: string): number`, the WCAG ratio.

- [ ] **Step 1: Write the failing tests** in `palette.test.ts`:
  - `PALETTE.light.bg === '#DDD4FF'`, `PALETTE.light.tile === '#EFEAFF'`, `PALETTE.dark.bg === '#171326'`, `PALETTE.dark.tile === '#211B38'`;
  - for each theme and each of `fg`, `fgMuted`, `yoursText` and `rivalText`: `contrast(x, bg) >= 4.5` and `contrast(x, tile) >= 4.5`;
  - `contrast('#FFFFFF', '#6F00FF') >= 4.5`;
  - `contrast('#6F00FF', PALETTE.light.bg) >= 3`;
  - `tokens.css` contains each `PALETTE[t].bg` and `.tile` inside the `[data-theme="<t>"]` block. Read the file with `readFileSync` and slice it by selector;
  - `tokens.css` has no `--obsidian`;
  - (Review Focus 4) `tokens.css` keeps `[data-surface="indigo"]` and `[data-surface="coral"]` blocks declared after the dark block, so they win by source order.
- [ ] **Step 2: Run** `npx vitest run apps/web/src/styles/palette.test.ts -w apps/web`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `palette.ts` and the `tokens.css` changes. Update `Dither.tsx`'s comment and any `obsidian` theme references.
- [ ] **Step 4: Run** the unit suite and typecheck: `npm test -w apps/web` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(theme): light (periwinkle) and dark (aubergine) tokens, with a contrast-tested palette`.

### Task 2: Mode choice, before-paint script and route theme

**Files:**
- Create: `apps/web/src/design/themeMode.ts`
- Test: `apps/web/src/design/themeMode.test.ts`, `apps/web/e2e/theme.spec.ts`
- Modify: `apps/web/index.html`. Set `<html data-theme="light">`. Add a tiny inline script before the stylesheet that sets `data-theme` from storage and the media query, inside a try/catch that falls back to the media query. Use one `meta[name="theme-color"]` with no `media` attribute.
- Modify: `apps/web/src/router.tsx` (`Shell`'s `useLayoutEffect`) and `apps/web/src/design/TabBar.tsx`. Remove `Theme`, the per-tab `theme` fields and `themeForPath`, and update `design.test.tsx` to match.
- Modify: `apps/web/e2e/shell.spec.ts`. The route-theme test becomes "every tab keeps the chosen mode".

**Interfaces:**
- Produces: `export type ThemeMode = 'system' | 'light' | 'dark'`.
- Produces: `export const THEME_KEY = 'vekt.theme'`.
- Produces: `export function readMode(): ThemeMode`. It never throws.
- Produces: `export function saveMode(m: ThemeMode): void`. It never throws.
- Produces: `export function resolveTheme(mode: ThemeMode, prefersDark: boolean, pathname: string): ThemeName`. A TV path returns `'dark'`.
- Produces: `export function useThemeMode(): [ThemeMode, (m: ThemeMode) => void]`. Setting a mode saves it and re-applies at once. In `system` it listens to `matchMedia('(prefers-color-scheme: dark)')`.
- Consumes: `ThemeName` and `PALETTE` (Task 1). `theme-color` is `PALETTE[theme].bg`.

- [ ] **Step 1: Write the failing unit tests:**
  - `resolveTheme('system', true, '/')` gives `'dark'`, and with `false` gives `'light'`;
  - `resolveTheme('light', true, '/')` gives `'light'`;
  - `resolveTheme('light', false, '/tv/sst')` gives `'dark'` (Review Focus 5);
  - `readMode()` with `localStorage.getItem` stubbed to throw gives `'system'`, and with the junk value `'blue'` gives `'system'` (Review Focus 2);
  - `saveMode('dark')` with `setItem` throwing does not throw.
- [ ] **Step 2: Write the failing e2e tests** in `theme.spec.ts`:
  - **"system follows the phone":** with `page.emulateMedia({ colorScheme: 'dark' })`, `html` has `data-theme="dark"` and `body` background is `rgb(23, 19, 38)`. After `emulateMedia({ colorScheme: 'light' })`, with no reload, it is `light` and `rgb(221, 212, 255)` (Review Focus 3).
  - **"no flash":** `page.addInitScript` records `document.documentElement.dataset.theme` at the first `DOMContentLoaded` into `window.__firstTheme`. On a dark phone it equals `'dark'` (Review Focus 1).
  - **"a saved choice beats the phone and survives reload":** set `localStorage['vekt.theme']='light'` through `addInitScript` on a dark phone, then reload. The page is `light`.
  - **"the TV stays dark":** saved `light`, then go to `/tv`. The page is `dark`.
  - **"theme-color matches the canvas":** the `content` is `#171326` in dark and `#DDD4FF` in light.
- [ ] **Step 3: Run** `npx vitest run apps/web/src/design/themeMode.test.ts -w apps/web`, then `npm run build -w apps/web && npx playwright test apps/web/e2e/theme.spec.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** `themeMode.ts`, the `index.html` script and meta, the `Shell` effect and the `TabBar` clean-up.
- [ ] **Step 5: Run** the same commands plus `npx playwright test apps/web/e2e/shell.spec.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(theme): System, Light or Dark, applied before first paint; the TV stays dark`.

### Task 3: Appearance in Settings

**Files:**
- Modify: `apps/web/src/screens/Settings.tsx`. Add an `Appearance` `Section` as the first section, using `useThemeMode()`.
- Test: `apps/web/e2e/settings.spec.ts`

**Interfaces:**
- Consumes: `useThemeMode()` (Task 2).

- [ ] **Step 1: Write the failing e2e tests:**
  - **"Appearance picks Dark and it sticks":** go to `/settings`. `getByRole('radiogroup', { name: 'Appearance' })` has radios "System", "Light" and "Dark". System is checked by default. Click Dark: `html[data-theme="dark"]`, and after a reload Dark is still checked.
  - **"Appearance controls are 44 px":** every radio's bounding box height is at least 44.
  - **"Appearance works when storage is blocked":** use `addInitScript` to make `Storage.prototype.setItem` throw. Clicking Light still sets `data-theme="light"` for the session, with no page error (Review Focus 2).
  - The note text "System follows your phone." is visible.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/settings.spec.ts` after building. Expected: FAIL.
- [ ] **Step 3: Implement** the section. Use a `role="radiogroup"` with `aria-label="Appearance"`, three `role="radio"` buttons with `aria-checked`, arrow-key movement, and the existing chip style at `min-h-11`.
- [ ] **Step 4: Run** the spec. Expected: PASS.
- [ ] **Step 5: Commit** `feat(settings): Appearance, System, Light or Dark`.

### Task 4: Screens off the map read the theme

**Files:**
- Modify: `apps/web/src/profile/helix/model.ts`, `HelixCanvas.tsx` and `HelixOverlay.tsx`. `HELIX_INK` and `HELIX_PAPER` become `helixColors(theme: ThemeName): { ink: string; paper: string }`. In light, ink is `#171326` and paper is `#EFEAFF`. In dark, ink is `#F4F3EE` and paper is `#211B38`. Canvas code reads the current theme from `document.documentElement.dataset.theme` and redraws when it changes.
- Modify: `apps/web/src/design/icons.tsx` and `PlayerCard.tsx`. When a caller passes no `surface`, don't set `data-surface`, so the glyph inherits the page theme's `--vk-*` row. An explicit `surface` keeps its own row.
- Modify: any element that uses `bg-bg` for a raised card or sheet should use `bg-tile`, starting with the sheets in `apps/web/src/map/*Sheet.tsx`, `TickMoment.tsx` and the Crew and Profile cards. Find them with `git grep -n "bg-bg" -- apps/web/src` and change only elements that sit on top of the canvas.
- Test: `apps/web/src/profile/helix/model.test.ts`, `apps/web/e2e/theme-shots.spec.ts`

**Interfaces:**
- Consumes: `ThemeName` (Task 1) and `useThemeMode` (Task 2).
- Produces: `export function helixColors(theme: ThemeName): { ink: string; paper: string }`.

- [ ] **Step 1: Write the failing tests:**
  - unit: `helixColors('dark').ink === '#F4F3EE'`, and `contrast(helixColors(t).ink, helixColors(t).paper) >= 4.5` for both themes;
  - e2e `theme-shots.spec.ts`: for each of `light` and `dark` (set by `emulateMedia`), for `/stack`, `/crew`, `/profile`, `/settings`, `/privacy`, the signed-out sign-in screen and the send moment (reuse the log flow from `log-shots.spec.ts`), take a full-page screenshot to `docs/screenshots/theme-modes/<screen>-<theme>-<project>.png`;
  - in dark mode, assert that `body` and the first `[data-sheet]`/card background differ, which proves tiles lift off the canvas;
  - in dark mode, assert a primary button keeps `rgb(111, 0, 255)` with white text.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test -w apps/web`, `npm run typecheck`, then build and run `npx playwright test apps/web/e2e/theme-shots.spec.ts apps/web/e2e/profile.spec.ts apps/web/e2e/stack.spec.ts apps/web/e2e/crew.spec.ts`. Expected: PASS. Look at every dark screenshot for unreadable text or invisible icons, and fix them.
- [ ] **Step 5: Commit** `feat(theme): Divisions, Crew, You, Settings and the send moment in both modes`.

### Task 5: The map in both modes (start only after `claude/map-gaps` is merged into `main` and this branch is rebased on it)

**Files:**
- Modify: `apps/web/src/map/print.tsx`. `readableInk(hex: string, bg?: string)` darkens toward 4.5:1 against a light `bg` and lightens toward it against a dark `bg`. `bg` defaults to the current canvas from `PALETTE`. `EDGE.stroke` becomes `var(--fg)`.
- Modify: `apps/web/src/map/IsoWall.tsx`. Unheld faces become `var(--tile)`. The hold-pin ring stays `#F4F3EE`. The pin's inner `#141414` becomes `var(--fg)`.
- Modify: `apps/web/src/map/FloorLines.tsx` and `GymMap.tsx` (wave trail). Change their `#141414` to `var(--fg)`. FloorLines keeps its own opacity.
- Modify: `AreaMarkers.tsx`. The initials' text stroke becomes `#171326` in both modes. Its `PAPER` stays as the badge ring.
- Modify: the overhang lip and pad strokes that map-gaps adds, as the files stand after its merge. Use `var(--fg)` with stroke-opacity `0.42` in light and `0.52` in dark.
- Test: `apps/web/src/map/print.test.ts`, `apps/web/e2e/theme-shots.spec.ts` (add the map cases)

**Interfaces:**
- Consumes: `PALETTE` and `contrast` (Task 1).
- Produces: `readableInk(hex: string, bg?: string): string`. Existing callers keep the one-argument form.

- [ ] **Step 1: Write the failing tests:**
  - unit: for each of the eight inks and `bg` in `[PALETTE.light.bg, PALETTE.dark.bg]`, `contrast(readableInk(ink, bg), bg) >= 4.5`;
  - unit: `readableInk('#6F00FF', PALETTE.dark.bg)` is lighter than `#6F00FF`;
  - e2e: Crew Map, Individual Map, a section sheet and a wall sheet are screenshotted in both modes and both projects into `docs/screenshots/theme-modes/`;
  - e2e: in dark mode, an unheld wall face's computed `fill` is `rgb(33, 27, 56)`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test -w apps/web`, `npm run typecheck`, then build and run the full Playwright suite. Expected: PASS, apart from the known mastery-helix specs that need port 5173. Look at every map screenshot in both modes.
- [ ] **Step 5: Commit** `feat(theme): the map in light and dark`.

### Task 6: DESIGN.md entry and the owner's click-through

**Files:**
- Modify: `DESIGN.md`. Add a dated entry, "Light and dark modes (owner, 2026-11-29)", with the token table from Global Constraints and a pointer to the spec. Replace the "Paper `#F4F3EE` default daylight surface" and "Obsidian" lines with the new canvases.

- [ ] **Step 1: Write the DESIGN.md entry.**
- [ ] **Step 2: Do a browser click-through like a climber.** Use the built-in browser pane and a local worker with seeded data. In each mode, at 390 px and desktop:
  1. change Appearance in Settings;
  2. open the map, tap a section badge, then tap a wall;
  3. log a climb to reach the send moment;
  4. open Divisions, Crew and You.

  Read the console after each step. Save screenshots to `docs/screenshots/theme-modes/clickthrough-*`.
- [ ] **Step 3: Commit** `docs(design): light and dark modes`, including the screenshots.
