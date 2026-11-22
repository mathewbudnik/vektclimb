# Checkpoint 01: Design system and 4-tab shell

URL: https://vektclimb.dailylab.workers.dev (deployed with `npm run deploy`; this account has no preview URLs)

## What shipped

- **Tokens** (`apps/web/src/styles/tokens.css`): the five locked colors as OKLCH, semantic surface tokens (`--bg`, `--fg`, `--fg-muted`, `--hair`, `--hair-strong`) that switch on `html[data-theme="paper" | "obsidian"]`, mapped to Tailwind v4 `@theme`. Hairlines are alpha ink. 4 px spacing scale. A spring easing sampled into CSS `linear()` (~290 ms, ~6 % overshoot).
- **Type**: Archivo variable with the width axis (display titles at `font-stretch: 72%`) and IBM Plex Mono for telemetry, both self-hosted via @fontsource. No Inter anywhere (checked in e2e).
- **Dither** (`design/patterns.ts`, `design/Dither.tsx`): Bayer 4×4 and 8×8 at 9 levels (0 empty to 8 solid, each level a superset of the last). `<DitherDefs/>` mounts 27 SVG `<pattern>` tiles once (vermilion, cobalt, and `ink`, which follows the surface). `ditherFill(ink, density)` returns the `url(#…)`.
- **Components**: `Frame` (hairline sheet, crosshair registration marks on all four corners, condensed title, `VEKT // SST` slug), `TabBar` (exactly MAP, STACK, CREW, PROFILE; bottom bar on phones, left rail from 1024 px; the active block springs between tabs), `Chip` (idle outline → sent inverted → flash inverted with an inset double rule → idle; hold-color swatch), `LogButton` (`LOG` plus a two-digit count, ink on vermilion for AA, disabled at 0), `haptics.ts` (`haptic('tick'|'commit'|'flip')` with 8 / 20 / [10,40,10] patterns, optional Web Audio click off by default, `setClickEnabled()` persisted in localStorage).
- **Press compression**: `.vekt-press` scales to 0.96 in 60 ms and springs back on release. Haptic and click fire on pointer-down.
- **Routes**: `/` MAP (paper), `/stack` STACK (obsidian), `/crew` CREW (paper), `/profile` PROFILE (paper), plus a not-found frame. Each placeholder is a composed empty state with no data calls: an iso floor plate with a leader label (MAP), the four tier planes as an exploded stack with BASE marked provisional and a 0% CONTROL numeral (STACK), an unfilled ruled roster (CREW), the style lanes with the ribbon's path sketched but unfilled (PROFILE).
- **Reduced motion**: press compression and loops off, theme cross-fade drops to 120 ms, motion's layout spring honours the OS setting.
- **Tests**: `patterns.test.ts` (6 unit tests), `e2e/shell.spec.ts` (4 tests × 2 viewports: exact tab labels, navigation + per-route theme + `aria-current`, deep links, no Inter and both fonts loaded). Playwright now runs specs from `apps/web/e2e` against `vite preview` on port 4173.

## Known gaps

- Chip and LogButton are built but not placed on any screen yet; the wall sheet (later task) is their first consumer. They were checked visually on both surfaces in a throwaway harness.
- The click-sound toggle UI on PROFILE comes later; only `setClickEnabled()` / `isClickEnabled()` exist.
- `gsap` is installed but unused until the payoff and STACK fan animations.
- Desktop (1920×1080) is a widened phone layout with a left rail; the TV view is its own route later.
- SVG labels scale with their drawing, so on very wide screens leader labels grow (capped by each figure's max width).
- JS bundle is 470 kB (152 kB gzip), mostly router + motion; no code splitting yet.

## Screenshots

`docs/checkpoints/shots/` (regenerate with `SHOTS=1 npx playwright test shots`):

- 01-shell-map-390x844.png, 01-shell-map-1920x1080.png
- 01-shell-stack-390x844.png, 01-shell-stack-1920x1080.png
- 01-shell-crew-390x844.png, 01-shell-crew-1920x1080.png
- 01-shell-profile-390x844.png, 01-shell-profile-1920x1080.png
