# Accent colour: keep electric indigo (2026-12-06)

**Decision (owner, 2026-12-06):** keep the current accent, `#6F00FF`. That hex is the colour named "electric indigo". The owner turned down all three alternatives:

- Send green: "The green is what Kaya uses."
- Grape: "I don't like grape."
- No accent: "No accent is boring."

They said "I like violet, electric indigo more."

No colour swap is planned. This record keeps what the exploration found, so the question doesn't have to be re-run. It also covers the one change it still recommends, renaming the tokens, and maps where the colour lives in case it ever changes.

Boards (390 px phones, white and black; Divisions, You, signed-out pill, live map wall sheet): `accent/board-{violet,grape,green,mono}.png`. The source is `accent/board.html?c=…`.

## What the exploration found

**The hue is boxed in by the game, not by taste.**
- Map inks: teal, pink, sunflower, green, orange, aqua, burgundy, medium blue.
- Momentum hold colours: yellow, blue, purple, black, green, magenta, orange, red.
- Rival red `#F15060`.

Between them they cover most of the wheel. A full OKLCH sweep checked white text on the fill (4.5:1), the fill showing on `#121214` (3:1) and staying at least 14 (ΔE OK × 100) from every ink and hold. Only two hue ranges pass in both modes:

1. Violet to purple. Today's colour sits here.
2. Green, between the yellow and green holds.

**References sampled:**
- Momentum's site is orange `#F7941D` with navy `#112337`. Orange is out, and a usable navy lands on the Medium Blue ink.
- Plastick/KAYA's banner uses lime `#A8F000`.
- KAYA's site is black, white and grey.
- Duolingo uses a green.

**The candidates and why they lost:**

| | Light fill / text | Dark fill / text | Closest ink or hold | Verdict |
|---|---|---|---|---|
| Electric indigo (kept) | `#6F00FF` / `#5A00D1` | `#7C1FFF` / `#B38BFF` | blue hold, 14 | Kept |
| Grape | `#9E0EFB` / `#8311D1` | `#9E0EFB` / `#BE84FF` | blue hold, 18 | Rejected: owner doesn't like it, and it's still purple |
| Send green | `#0C7202` / `#0C7202` | `#0C7202` / `#66E04A` | green hold, 14 | Rejected: it is KAYA's colour, and VEKT means to replace KAYA |
| No accent | `#16141C` | `#F2F2F3` (dark text) | black hold, 20 | Rejected: boring. "Yours" reads as unclaimed on the map, and the dark-mode button breaks the white-text rule |

**Contrast of the kept colours** (unchanged from the Strava pass spec, rechecked):

| | Light | Dark | Needs |
|---|---|---|---|
| Text on page | 8.9 | 7.2 | 4.5 |
| Text on grey tile | 8.0 | 6.5 | 4.5 |
| Text on your row's tint | 7.8 | 6.5 | 4.5 |
| White on fill | 6.7 | 6.0 | 4.5 |
| Bar on its track | 5.3 | 5.5 | 3 |
| Fill against page | 6.7 | 3.1 | 3 |

**The worry was that it looks like the AI default.** The colour stays, so the answer is how the colour is used, and the Strava pass already does that:

- The accent is rationed (active tab, selected, yours, progress, primary button).
- There are no gradients and no violet-to-blue blends.
- Pages are plain white or near-black.

A generated "AI app" look is lavender tints everywhere plus gradients, not a single saturated colour used sparingly. One place still breaks the ration: the Direction-A icon tokens (`--vk-*`) add lilac `#C3A8FF` and `#9D4DFF` facets, so some screens show three violets. That block is under "Recommended follow-up" below.

## Recommended: rename the tokens to the job, not the hue

Yes, rename them. Today the accent is spread across three names (`--indigo`, `--cobalt`, `--ink-yours-text`) plus the Tailwind colours `indigo`, `cobalt`, `yours` and `bar`. Two of those names describe a hue, which is why `--cobalt` holds a violet. Proposed:

| Now | Becomes | Role |
|---|---|---|
| `--indigo` (`bg-indigo`, `border-indigo`…) | `--accent` (`bg-accent`…) | Fill: button, active tab, selected, avatar |
| `--ink-yours-text` (`text-yours`) | `--accent-text` (`text-accent-text`) | Accent as text, both modes |
| `--yours-tint` | `--accent-tint` | Your row |
| `--bar` | `--accent-bar` | Progress fill (lighter in dark) |
| `--cobalt` / `--ink-cobalt` | `--ink-yours` | The map's "you" ink. Keep it separate from `--accent` on purpose, so the map ink and the page accent can split later without a hunt |

Keep the old names as aliases for one release (`--indigo: var(--accent)`) so open branches still build, then delete them. It's mechanical: one small PR, no visual change, checked by screenshot diff.

Note: Tailwind already ships an `accent-*` utility (`accent-color`); `accent-indigo` is used once. Name the colour `--color-accent` and check that `accent-accent` reads acceptably, or keep that one use as `accent-[var(--accent)]`.

## Where the colour lives (impact map)

Counts are from `claude/eloquent-pare-2cbf20` at `0640d02`.

**Tokens, `apps/web/src/styles/tokens.css`** (16 hex hits):
- `--cobalt` (root), then `--indigo`, `--bar` and `--ink-yours-text` in both theme blocks.
- `--yours-tint` (a `color-mix` of `--indigo`).
- `--screen`: the halftone. The light value is literally `rgb(111 0 255 / .2)` and the dark one is `rgb(195 168 255 / .2)`, so both are raw literals.
- The whole Direction-A `--vk-*` block: `--vk-lit` `#C3A8FF`, `--vk-mid` `#6F00FF` / `#9D4DFF`, `--vk-send`, `--vk-bolt-mid`, the `[data-surface="indigo"]` / `.vekt-cta` override with its lilac `#C3A8FF`, and `[data-surface="coral"]` lilacs.
- `@theme inline` maps `indigo`, `cobalt`, `yours`, `yours-tint` and `bar`.

**Class and `var()` uses in `apps/web/src`** (28 files):
- `text-yours` 34, `bg-indigo` 8 (+4 `/10`, +1 `/[0.045]`), `border-indigo` 7 (+`/60`, `/45`), `bg-bar` 3, `bg-yours` 2, `border-yours`, `ring-indigo`, `ring-indigo/50`, `outline-indigo`, `accent-indigo`.
- `var(--indigo)` 13, `var(--ink-cobalt)` 8, `var(--ink-yours-text)` 5, `var(--yours-tint)` 4, `var(--cobalt)` 4, `var(--bar)` 3.

**Raw hex in code** (these do not follow the tokens):
- `packages/shared/src/inks.ts` `INDIGO`, used in 28 places, including `map/print.tsx`, where "yours" on the printed map comes from the constant, not the CSS. `inks.test.ts` asserts no ink equals `#6F00FF`.
- `design/icons.tsx` (54), `design/identityCatalog.ts` (6), `design/PlayerCard.tsx` (3), `styles/palette.ts` (+ test).
- `profile/helix/{model.ts,HelixCanvas.tsx}`, `profile/dna/model.ts`, `profile/progress/progress.css`.
- Tests: `map/print.test.ts`, `crewMapView.test.ts`, `GymSheet.test.tsx`, `territoryCopy.test.ts`, `shared/divisions.test.ts`.

**Copy:** `profile/InkPicker.tsx`, "You always see yourself in indigo." A rename doesn't touch it. If the colour ever changes, this line has to change too.

**Art and assets:**
- 60 `public/assets/sprites/vekt_marks/*.svg` files (division marks, crew emblems, reactions, empty states, `app_icon_*`).
- `public/locate.html`.
- The approved Blender cable helix renders (violet, baked into images).
- The app icon set (`public/icon-*.png`, `icons/vekt-icon-*.svg`, `favicon.svg`) and the iOS `ios/App/App/Assets.xcassets/AppIcon.appiconset` + `Splash.imageset`. These are raster images, so a colour change means re-exporting them, not editing a token.

**Docs:**
- `DESIGN.md` (primary palette, light/dark table, "the indigo button stays indigo").
- `docs/superpowers/specs/2026-12-06-strava-pass-design.md` (accent table and contrast list).
- `docs/STATUS.md`.
- The mocks `strava-pass/{divisions,divisions-signed-out,you}.html` (`--acc*`). `you.html` also hard-codes an old ink row (`#7B3FE4`…).

## Recommended follow-up

1. **Token rename** (above): one mechanical PR. It touches `tokens.css`, the 28 class-use files and `@theme`. Run it when no other session is editing those files; `goal-streak` and `beta-video` are the ones to check.
2. **Ration the lilacs:** in the `--vk-*` icon tokens, replace `#C3A8FF` / `#9D4DFF` facets with white, fg or the one accent. That gets the app down to a single violet. This is a craft call to make with a phone screenshot, not a rule.
3. Move the remaining raw `#6F00FF` hex in `design/`, `helix/`, `dna/` and `progress.css` onto the tokens where they render in the DOM. Canvas and Three.js code can read `getComputedStyle` once.
