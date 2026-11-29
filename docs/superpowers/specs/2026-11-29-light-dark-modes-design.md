# Light and dark modes

**Status:** draft for owner review, 2026-11-29.
**Owner's words (2026-11-29):** "It should just be a light mode, dark mode. And icons and buttons should be able to translate." The owner liked Gemini's v2 renders (`docs/screenshots/v2-mockups/`) for their colours.
**Sources this builds on:**
- `docs/CLAW_HANDOFF.md` §2.1: the Aubergine Matte surface system.
- `docs/DESIGN_AUDIT_SPEC.md` §7: the `--vk-*` icon tokens per surface.
- `docs/ART_ASSET_MANIFEST.md`: the `.dark` asset variants.

## What changes for a climber

- **Two modes, Light and Dark.** Light is a periwinkle wash (`#DDD4FF`, owner's pick 2026-11-29, Gemini's ice-lavender). It replaces today's paper. Dark is Gemini's Aubergine Matte.
- **The mode follows the phone by default.**
  - In You → Settings there's a three-way choice: **System**, **Light** or **Dark**.
  - The choice is saved on this device.
  - It's applied before the first paint, so the screen never flashes white.
- **Every screen switches together:** map, sheets, Crew, Divisions, You, the send moment, sign-in and legal pages.
- **The TV stays dark** in both modes. It's a wall display.
- **Icons and buttons translate with the mode.**
  - Gemini's faceted icons already read the `--vk-*` tokens. Dark mode uses the Aubergine row of the §7 table, so their facets keep their depth.
  - The indigo primary button stays indigo in both modes.
  - Secondary buttons, chips, pills and the tab bar take their fill, edge and text from the theme tokens.
  - Raster art with a `.dark` variant in the manifest uses it in dark mode.

## Tokens

There's one dark palette. Obsidian (`#121214`) is retired, and the TV moves to aubergine.

| Token | Light (Periwinkle wash) | Dark (Aubergine Matte) |
|---|---|---|
| `--bg` (canvas) | `#DDD4FF` | `#171326` |
| `--tile` (cards, sheets) | `#EFEAFF` | `#211B38` |
| `--fg` | `#171326` (aubergine; 12.9:1 on canvas) | `#F4F3EE` |
| `--fg-muted` | aubergine 68% (≥5:1 on canvas) | paper 68% |
| `--hair` / `--hair-strong` | indigo `#6F00FF` 18% / 34% | `#C3A8FF` 16% / 34% |
| `--grid` | indigo 8% | paper 6% |
| "Yours" as text | `#5A00D1` (6.3:1) | `#C3A8FF` |
| Rivals as text | `#B0182E` (4.95:1; today's `#C9283D` fails at 3.88:1 on periwinkle) | `#FF6B7B` |
| `--vk-*` icon tokens | Paper row | Aubergine row |

- Fills stay the same in both modes: indigo `#6F00FF`, red `#F15060`, citron and the eight personal and crew inks.
- **The rule:** every text and icon pair passes 4.5:1, and every non-text mark passes 3:1, against the surface it sits on in both modes. A unit test checks the table.

## The map in dark

- **Floor and grid:** the floor is the canvas, and the grid uses `--grid`.
- **Walls:**
  - Wall edges and the dotted overhang lip are drawn in `--fg` instead of hard-coded `#141414` (lip opacity 0.52 on dark, 0.42 on light, as CLAW_HANDOFF says).
  - Unheld walls are tile-faced (`--tile`) in both modes: `#EFEAFF` with aubergine edges in light, `#211B38` with paper edges in dark.
  - Held walls keep their ink and halftone in both modes.
- **Ink text:** `readableInk` lightens a crew's or climber's ink until it reaches 4.5:1 against the current canvas, instead of against paper only.
- **Hold pins** keep their paper ring in both modes (owner ruling). On a dark floor the ring is what separates the pin from the ground.

## The send moment in dark

It uses the same tokens. The v2 render (`send-solo-helix-triad.png`) is the reference for how the poster reads on aubergine. Adding the Helix level-up block is separate work. This spec only makes sure whatever is on the poster reads in both modes.

## Out of scope

- New art or new icons.
- Layout changes.
- The Helix level-up content.
- Section pads (map-gaps owns those).
- Syncing the mode across devices.

## How it's checked

- **Unit:** the contrast test over the token table, and `readableInk` against both canvases.
- **e2e:**
  - every main screen (Map Crew and Individual, a section sheet, a wall sheet, Crew, Divisions, You, the send moment, sign-in) is screenshotted in both modes at 390 px and desktop;
  - System follows `prefers-color-scheme`, and the Settings choice overrides it and survives a reload;
  - no white flash on load in dark mode.
- **Owner check:** a click-through in the browser, with screenshots of both modes.

## Ordering

- This touches every screen.
- It lands after the sessions now editing screens merge: map-gaps, layout-pass, helix-phone, divisions-stack and nav-speed.
- It's cut fresh from `main` at that point, so it doesn't fight their diffs. Writing this spec now doesn't conflict with any of them.

## Claude's calls (owner can veto)

| Call | Reason | Cost if wrong |
|---|---|---|
| One dark palette: aubergine everywhere, obsidian retired | Gemini's write-up and the renders the owner liked use aubergine; two near-black darks would read as a mistake | One token swap for the TV |
| The mode is saved per device, with no server sync | Smallest thing that works | Add a `players.theme` column later |
| Unheld walls are tile-faced in both modes | Paper-faced walls glare on aubergine and look grey on periwinkle | One colour in `IsoWall` |
| Body text is aubergine `#171326`, not ink `#141414`, in light | It belongs to the purple family and still reads 12.9:1 | One token |
| Paper `#F4F3EE` stays only as an art colour and the hold-pin ring | Periwinkle replaces it as the light canvas | None |
