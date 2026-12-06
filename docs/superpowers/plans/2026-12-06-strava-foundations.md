# Strava pass, step 1: foundations. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every screen picks up the Strava pass at once: plain white / near-black page, one rationed indigo, Chivo capped at 600, round indigo pill buttons, Remix Line icons (Fill on the active tab) and a five-tab bar with Log as a plain icon.

**Architecture:** Change the shared layer only: `styles/tokens.css` (tokens, button classes, page patterns), `styles/palette.ts` (the hex mirror used by tests and canvas code), `index.html` (pre-paint colours, font weights), `design/remixIcons.tsx`, `design/TabBar.tsx`, `design/Frame.tsx`. Screens change through the tokens, not through edits.

**Tech Stack:** Vite, React 19, Tailwind v4 (`@theme` variables drive utilities such as `font-bold`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-strava-pass-design.md` (on branch `claude/divisions-redesign-c0b4b9`, PR #20, not merged yet).

## Global Constraints

- Colour table (light / dark): `--bg` `#FFFFFF` / `#121214`; `--tile` `#F2F2F4` / `#1C1C1F`; `--fg` `#16141C` / `#F2F2F3`; `--fg-muted` `#6B6875` / `#9A99A1`; `--hair` `#E4E3E8` / `#2A2A2E`; `--indigo` (accent fill) `#6F00FF` / `#7C1FFF`; accent as text (`--ink-yours-text`) `#5A00D1` / `#B38BFF`; accent tint indigo 7% / 16%.
- Progress-bar fill in dark is `#B38BFF` (light: `#6F00FF`).
- Text 4.5:1 and marks 3:1 on page and tile, both modes. Computed: fg 18.25 / 16.72, muted on page 5.44 / 6.63, muted on tile 4.86 / 6.03, accent text on page 8.92 / 7.18, on tint 7.83 / 6.53, white on button 6.73 / 6.01, bar on track 5.27 / 5.48.
- Chivo at 400, 500, 600 only.
- Primary button: indigo pill, 44–48 px, white semibold; press scales to 0.97 and darkens, springs back with `--spring`. Cut corners retired. `pressFeedback` haptics stay.
- Remix Icon 4.3.0, Apache 2.0. Line for UI and tabs, Fill only for the active tab.
- Do not edit: `apps/web/src/log/*`, `screens/Profile.tsx`, `profile/*`, `sessions/*` (other sessions own them). The map floor halftone (`--screen`) stays as is. Division crests keep their light-surface tones.

## Review Focus

1. A screen still painting a periwinkle/aubergine page: `index.html` pre-paint and `theme-color` must use `#FFFFFF` / `#121214`, or the first frame flashes the old colour. Test in Task 1.
2. Owned files that use `font-bold`/`font-black` (log, Profile): the cap must work without editing them, so it goes in `@theme` (`--font-weight-bold/extrabold/black: 600`). Test in Task 2.
3. Disabled primary button: must still read as disabled (grey pill, muted text), not an indigo pill. Test in Task 3.
4. Map tool buttons (`map/ToolButton.tsx` uses `vekt-cta vekt-key`): must stay 44 px round, not become indigo. Test in Task 3.
5. Tab bar Log on the map with a wall sheet open: `data-log-anywhere` hiding still applies. Test in Task 4.

---

### Task 1: Colour tokens

**Files:**
- Modify: `apps/web/src/styles/tokens.css` (theme blocks, `--vk-*` blocks, `@theme inline`, the `html[data-tab=…]` page patterns)
- Modify: `apps/web/src/styles/palette.ts` (`PALETTE`)
- Modify: `apps/web/index.html` (theme-color meta and pre-paint script), `apps/web/public/manifest.webmanifest` (`background_color`, `theme_color` → `#FFFFFF`), `apps/web/public/locate.html` (its `:root` page colours → the new table), `apps/web/src/router.tsx` (delete `TAB_SURFACE` and the `dataset.tab` effect, orphaned by the page-pattern removal), `apps/web/src/screens/Onboarding.tsx` (the `data-onboarding-progress` fill uses `bg-bar`)
- Test: `apps/web/src/styles/palette.test.ts`

**Interfaces:**
- Produces: CSS vars `--yours-tint` and `--bar` per theme; Tailwind colours `bg-yours-tint`, `bg-bar`. `--indigo` moves into the theme blocks (light `#6F00FF`, dark `#7C1FFF`). `--cobalt` stays `#6F00FF` in both modes: it is the map's "yours" ink, not page accent. No `text-indigo`/`text-cobalt` exists, so the dark fill never sits as text. `PALETTE[t]` gains `hair`, `accent`, `bar`.

- [ ] **Step 1: Update tests.** In `palette.test.ts`: the canvas lock asserts `#FFFFFF`, `#F2F2F4`, `#121214`, `#1C1C1F`; add per theme: `contrast(p.bar, p.hair) >= 3`, `contrast('#FFFFFF', p.accent) >= 4.5`, `contrast(p.yoursText, mix(p.bg, p.accent, tint)) >= 4.5`; add `tokens.css` has no `html[data-tab=`; index.html test already checks the palette canvas.
- [ ] **Step 2: Run** `npx vitest run src/styles/palette.test.ts` in `apps/web`. Expected: FAIL on the canvas lock.
- [ ] **Step 3: Implement.** Theme blocks take the table values. Others, neutral: `--hair-strong` `#C9C7D0` / `#3A3A40`; `--grid` `rgb(22 20 28 / 0.06)` / `rgb(242 242 243 / 0.05)`; `--seam` `rgb(22 20 28 / 0.08)` / `rgb(242 242 243 / 0.07)`; `--screen-page` `rgb(22 20 28 / 0.08)` / `rgb(242 242 243 / 0.08)` (only `log/SendGauge.tsx` still reads it); `--ink-ink` = fg; `--gold-text` unchanged (6.51 / 8.71 on the new page); `--lip-opacity` and `--screen` unchanged (map art). `--vk-*`: the aubergine shadows (`#171326`, `#3E2878`) become `#16141C` / `#3A3A40`; dark `--vk-mid`/`--vk-send`/`--vk-bolt-mid` `#9D4DFF` stay. Delete the three `html[data-tab=…]` background blocks and their comment. `PALETTE.fgMuted` is the opaque muted hex. `index.html`: meta and script use `#FFFFFF` / `#121214`.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `style(tokens): Strava pass colour table, neutral page, no page patterns`.

### Task 2: Type weight cap and size scale

Size scale owned here: top-bar title 17 px / 600 (`Frame`), tab labels 11 px (`TabBar`, Task 4). Screen headings 22, stats 22, rows 15, meta 13 land with each screen's own step (Divisions, You, Crew, Map).

**Files:**
- Modify: `apps/web/src/styles/tokens.css` (`@theme`), `apps/web/index.html` (font URL), `design/Frame.tsx` (title `font-semibold`), SVG `fontWeight` 700/800 → 600 in `map/MapKey.tsx`, `map/IsoWall.tsx`, `map/AreaMarkers.tsx`, `map/ClimbsLeft.tsx`, `stack/Planes.tsx`, `stack/DivisionCard.tsx`, and the inline 700 in `screens/Stack.tsx`.
- Test: `apps/web/src/styles/palette.test.ts` (new `describe('type')`)

- [ ] **Step 1: Test:** tokens.css contains `--font-weight-bold: 600`, `--font-weight-extrabold: 600`, `--font-weight-black: 600`; no `font-weight: [7-9]00` anywhere in tokens.css; index.html Chivo URL is `wght@400;500;600`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** as listed. Tailwind v4 reads `--font-weight-*` from `@theme`, so `font-bold` in files we may not edit renders at 600.
- [ ] **Step 4: Run, expect PASS.** Also `grep -rnE "fontWeight=\{(7|8|9)00\}" apps/web/src` outside the owned files prints nothing.
- [ ] **Step 5: Commit** `style(type): cap Chivo at 600`.

### Task 3: Pill buttons

**Files:**
- Modify: `apps/web/src/styles/tokens.css` (`.vekt-cta`, `.vekt-key`, `.vekt-chip`, reduced-motion list)
- Test: `apps/web/src/design/design.test.tsx` or `palette.test.ts` (CSS text checks)

- [ ] **Step 1: Test:** `.vekt-key` sets `--cta-bg-press` (so a pressed map tool never turns indigo); the `.vekt-cta {` block has `border-radius: 999px`, `min-height: 44px`, `font-weight: 600`, no `clip-path`; tokens.css has `.vekt-cta:active:not(:disabled)` with `scale(0.97)`; `.vekt-cta:disabled` sets a non-indigo background; `.vekt-key` sets `background: var(--bg)`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Drive the pill through custom properties so variants win without specificity fights: `.vekt-cta` reads `--cta-bg` (default `var(--indigo)`), `--cta-bg-press` (default `color-mix(in oklch, var(--indigo) 82%, black)`), `--cta-fg` (default `#fff`); `.vekt-key` and `:disabled` only override those vars. `.vekt-cta`: `background: var(--cta-bg)`, white, 600, radius 999px, min-height 44px, padding 0 20px, transition `transform var(--spring-ms) var(--spring), background-color 120ms`. Active: `transform: scale(0.97)`, background `color-mix(in oklch, var(--indigo) 82%, black)`, `--press-ms` linear. Drop `::before/::after`, `--cut`, `--depth`. Disabled: background `var(--tile)`, colour `var(--fg-muted)`, inset 1px `var(--hair)`. `.vekt-key`: background `var(--bg)`, colour `var(--fg)`, `box-shadow: 0 0 0 1px var(--hair), 0 1px 3px rgb(0 0 0 / .12)`, padding 0; pressed background `var(--tile)`. `.vekt-chip` (secondary): hairline pill, radius 999px, transparent background, inset 1px `var(--hair-strong)`, 500 weight, no bottom lip; pressed/active state: `--yours-tint` background, `--ink-yours-text` colour, 600, inset 1px `var(--indigo)`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `style(buttons): round indigo pill CTA, round map tools, hairline chips`.

### Task 4: Remix Line icons and the five-tab bar

**Files:**
- Modify: `apps/web/src/design/remixIcons.tsx`, `apps/web/src/design/TabBar.tsx`, `apps/web/src/design/icons.tsx` (comment only), `apps/web/src/styles/tokens.css` (remove `.vekt-tab-notch` and `.vekt-tab-off .vk-svg`)
- Test: `apps/web/src/design/design.test.tsx`

**Interfaces:**
- Produces: `REMIX` (Line paths, same keys), `REMIX_FILL: Partial<Record<RemixName, string>>` for `map, divisions, crew, you, log`; `RemixIcon({ name, className, filled? })` drawing the fill path when `filled` and one exists.

Icon names (Remix 4.3.0): map `map-2`, divisions `trophy`, crew `team`, you `user-3`, log `add-circle`, close `close-large`, arrowLeft `arrow-left`, caretDown `arrow-down-s`, dotsThree `more`, bell `notification-3`, calendarPlus `calendar-event`, fit `fullscreen`, sections `stack`, key `information`. Paths come from the `remixicon@4.3.0` package's `icons/**/<name>-line.svg` / `-fill.svg`.

- [ ] **Step 1: Tests:** each `REMIX[name]` equals the Line path from the package (spot-check `log` starts `M11 11V7H13V11H17`); TabBar renders five `li`s in order Map, Divisions, Log, Crew, You; the active tab's svg path equals `REMIX_FILL[icon]`, inactive ones the Line path; the Log button has `data-log-anywhere`, no `vekt-cta` class, label "Log"; no `[data-tab-notch]`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** TabBar: five equal columns, each `flex h-14 flex-col items-center justify-center gap-0.5` icon (`size-6`) over an 11 px label; active `text-yours font-semibold` with the Fill icon, inactive `text-fg font-medium` Line; Log is a `button` styled like a tab with `add-circle` Line, `pressFeedback('commit')`, same `startLog`. `lg` rail keeps the same order. Remove the notch.
- [ ] **Step 4: Run** `npx vitest run src/design`, expect PASS.
- [ ] **Step 5: Commit** `feat(icons): Remix Line icons; tab bar with Log as a plain tab`.

### Task 5 (controller): verify, docs, PR

- [ ] `npm test` and the typecheck pass in `apps/web`; restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`.
- [ ] Crests on white, computed: every division's light-surface outline (`dark` tone) is 10–18.7:1 on `#FFFFFF` and `#F2F2F4`, so the silhouette reads; no change.
- [ ] Browser: `getComputedStyle` on a `font-bold` element inside the log sheet returns `600`.
- [ ] Browser pane at 390 px and desktop, light and dark: Map, Divisions, Log sheet, Crew, You, Settings, onboarding; console clean; crests read on white.
- [ ] Update `docs/STATUS.md` (DESIGN.md is being rewritten in PR #20, so leave it); push; open PR noting the `feed` branch's `TabBar.tsx` merge.
