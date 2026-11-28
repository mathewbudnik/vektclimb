# Slop marks and the Gemini icon brief (2026-11-27)

This doc has two parts:
- **Part 1** marks the spots in the merged trunk (`design-bones`) that read as AI slop: stock metaphors, sheen and glow, leftover chrome, and dead art.
- **Part 2** is a paste-ready Gemini / Nano Banana brief for the first replacement batch.

The full art plan, including the style anchor, inventory, pipeline and the owner's open questions, is in `docs/superpowers/specs/2026-11-27-vekt-art-generation-plan-design.md` (the "art spec"). This doc builds on that plan and doesn't replace it.

Columns in Part 1:
- **Fix** says who fixes it: *code* (Claude, no art needed), *art* (Nano Banana concept, then a traced SVG), or *both*.
- **Art ID** points into the art spec's inventory.

## Part 1: slop marks

| # | What | Where | Why it reads as slop | Fix | Art ID |
|---|---|---|---|---|---|
| S1 | Crew reactions use stock metaphors: a paper plane for **Send**, a sword for **Burl**, a checkmark for **Clean**, a thumbs-up for **Respect** | `screens/Crew.tsx:218` (`KIND_GLYPH`), paths in `design/icons.tsx` | A paper plane means email, not topping out. These are the first icons a picker would reach for, and nothing about them says climbing. | art | UI (reactions) |
| S2 | **Contested** and **Burl** draw the same sword | `design/icons.tsx` `UI_PATH_MAP` (`attack` and `contested` both map to `sword`) | One glyph carries two meanings. Contested is a map state (two inks overprinting), not a fight. | art | MK (status markers) |
| S3 | **Fading** is an hourglass | `UI_PATH_MAP.fading` | A stock "time" icon. On the map, fading is a dither that thins out, so the icon should look like that. | art | MK (status markers) |
| S4 | The **Divisions** tab is Phosphor's "ranking" bars | `UI_PATH_MAP.divisions` | A generic leaderboard icon. VEKT's divisions are a ladder of nine floors. | art | UI (tab bar) |
| S5 | **PlayerCard** banner: a gradient fade plus a white sheen that sweeps across | `design/PlayerCard.tsx:175`, `:180` (`div-sheen`), `:283` | The classic "premium shine" AI card. The art spec's anti-goals ban gradients and glow. | code: a flat banner with a hard faceted edge and no sheen | — |
| S6 | Division crests and ladder: a prismatic gradient on Alphane, "rising particle & energy vector" animations on Spectre and above, and an unused `glow` value on every floor palette | `stack/DivisionCrest.tsx:8–19`, `:189`; `stack/Planes.tsx:236`, `:357` | Particles plus prismatic is the most AI-looking surface in the app. `glow` is dead data; nothing reads it. | both: crests via Nano Banana, drop the particles, keep the `hi/mid/sh/dark` ramps | DV-01 |
| S7 | First Gemini batch still ships: 288 files, 6.1 MB | `apps/web/public/assets/sprites/` | Swiss-poster navy and orange with labels baked into the pixels, off palette. Only `vekt_marks/ticks_offset_twin.svg` is used (`log/TickMoment.tsx:240`), but every deploy uploads all of it. | code: move the one file, delete the rest (in git, recoverable). **Needs the owner's yes.** | §6.11 Retire |
| S8 | Crew empty state: six empty hairline rows under "No climbers yet" | `screens/Crew.tsx` (`Empty` / `RosterSheet`) | A fake skeleton table that looks like a broken list. | both: one spot illustration plus one invite action | ES (empty states) |
| S9 | Tier pills have a soft `shadow-sm` | `map/TierSelector.tsx:51` | Anti-goal: no soft shadows. The rest of the chrome uses hairlines. | code | — |
| S10 | Map corners: a bare thin arrow (the compass) with no N, and a floating text "Fit" | `map/Compass.tsx:24`, `map/GymMap.tsx:966` | Unlabelled chrome that looks left over. A first-time climber can't tell the arrow is a north arrow you can tap. | both: a small faceted N marker, and Fit in a chip with an icon | UI (map controls) |
| S11 | Profile: "New" in an outlined box where the steady grade goes | `screens/Profile.tsx:185` | A generic badge that says nothing. | code: use the level badge, or plain grey text | GL-07 |
| S12 | Inbox bell is the stock Phosphor bell | `inbox/InboxBell.tsx` | Generic. Low priority. | art | UI (header) |

**Not slop, keep:**
- The isometric walls and halftone screens (`map/print.tsx`).
- The helix.
- The hold-colour dots.
- The flat duotone tab glyphs, until their art lands. Phosphor stays as the placeholder (art spec §3).

**Code fixes S5, S9, S10 and S11** can ship without any art. Claude can do them in one pass once you say go. **S7** is a delete, so it waits for your yes.

## Part 2: Gemini / Nano Banana brief, batch 1 (slop replacements)

**What this batch makes:** concept drawings for S1–S4, S10 and S12, plus the crest family (S6) and one empty-state spot (S8).

Everything shown at 48 px or smaller gets traced to SVG afterwards (art spec §8.3). These images are drawings to trace, not final files.

### How to run it

1. **Before anything else, make the master sheet** (art spec §5.4) if it doesn't exist yet. Attach it as reference #1 on every prompt below.
   - Reference #2 is `docs/screenshots/indigo-audit/indigo-palette.png`.
   - Reference #3 is `indigo-motion.png`. Antigravity only takes 3 references.
2. **Build each prompt** from four blocks: the **anchor**, then the **sheet line**, then the **subject**, then the **negative**.
3. **Settings:** 2K, 1:1. Generate 2 and keep 1. Log the kept prompt in `art/prompts.md`.
4. **Output:** drop the files in `art/raw/batch-1/` named by sheet (`b1-reactions.png` and so on). Claude cuts them out, traces them and wires them in.

### Anchor (paste first, unchanged)

> VEKT style. Flat vector illustration built from sharp faceted polygons, like folded paper or cut polymer. Every form has exactly three tonal planes lit from the top left at 135°: a light top plane, a mid front plane, a dark side plane. Strict palette, no other colours: electric indigo #6F00FF, periwinkle #C3A8FF, citron #E5D849, vermilion #F15060, aubergine #171326, paper #F4F3EE, white #FFFFFF. Solid fills only, crisp hard edges, no outlines, no gradients, no glow, no soft shadows, no texture except where asked. Bold, simple silhouettes readable at small size. Off-centre, confident composition with generous empty space. Energy of a climbing gym: athletic, cheeky, a bit rebellious, adult. No text, no letters, no numbers, no logos, no watermark.

### Sheet line (for icon sheets)

> A 3×3 grid of nine separate icons on a solid pure green #00FF00 background, each icon centred in its own cell with wide even gaps, all drawn by the same hand at the same scale, each a single bold faceted silhouette that still reads at 24 pixels.

### Negative (paste last, unchanged)

> Avoid: gradients, purple-to-blue blends, glow, bloom, lens flare, drop shadows, 3D render, clay, plastic shine, photorealism, outlines or strokes, hatching, noise, paper texture, text, letters, labels, frames, borders, UI mockup, emoji style, cute kawaii faces, extra colours outside the palette.

### Sheet B1-A: reactions and map states (S1, S2, S3)

Subject (cells left to right, top to bottom):

> 1. **Send:** an open hand slapping flat on a big rounded top hold, a small citron spark where palm meets hold.
> 2. **Burl:** a clenched forearm with fingers locked in a crimp on a thin edge, tendons as hard facets.
> 3. **Clean:** a single smooth arc rising from a small hold to a higher one, one unbroken indigo ribbon, no breaks.
> 4. **Respect:** two fists bumping, one indigo, one periwinkle, a tiny chalk puff in white facets between them.
> 5. **Contested:** two wedge shapes overlapping, an indigo wedge and a vermilion wedge, where they cross the overlap is aubergine.
> 6. **Fading:** an isometric cube wall face whose right half breaks into stepped square pixels that thin out and drop away, indigo going to periwinkle to paper.
> 7. **Flash:** a lightning bolt as a faceted citron prism with an indigo dark side.
> 8. **Lead:** a small pennant planted on the top of a faceted boulder, the pennant citron.
> 9. **Bounty:** a faceted target ring on a hold, citron centre, vermilion outer ring.

### Sheet B1-B: chrome (S4, S10, S12, tab bar)

> 1. **Map:** an isometric gym floor plan tile with three small wall blocks on it, seen from above at an angle.
> 2. **Divisions:** a stack of three isometric floor slabs, the top slab citron, the lower slabs indigo and aubergine, like a ladder of levels.
> 3. **Crew:** three climber heads in a tight cluster, plain faceted shapes, no facial features, one wearing a small crown.
> 4. **You:** one climber head-and-shoulders bust, faceted, no facial features, indigo.
> 5. **North marker:** an isometric arrowhead wedge pointing up, the top plane citron and the side plane indigo, with a small notch on its base.
> 6. **Fit:** four sharp corner brackets framing a tiny isometric floor tile.
> 7. **Inbox:** a faceted chalk bag with its drawstring open, a small citron notification spark above it.
> 8. **Log:** a hold with a bold tick mark cut into its face.
> 9. **Gym picker:** a faceted map pin whose head is a climbing hold.

### Sheet B1-C: division crests (S6, art spec DV-01)

Use the art spec's crest template (§7.2), one image per floor, on #00FF00. Add that floor's four inks from `stack/DivisionCrest.tsx` to the subject line, for example Terranova `#FFC778 #FF4E2A #871022 #2B040D`. Alphane is cyan / magenta / gold as three flat facet planes, **not** a gradient.

> A heraldic crest for a climbing league floor: a faceted shield with a wing on each side, the floor's emblem in the centre, built from that floor's four inks only.

No particles and no glow. Motion comes later from separate parts (art spec §8.4).

### Sheet B1-D: crew empty spot (S8)

Settings: 1:1, on paper #F4F3EE.

> A lone climber sitting on a crash pad at the foot of an empty isometric wall, looking up, chalk bag beside them, plenty of empty wall above — inviting, a little cheeky, waiting for friends to show up.

### Where each one lands (for Claude)

| Sheet / cell | Replaces | Plug-in point |
|---|---|---|
| A1–A4 | Send, Burl, Clean, Respect | `screens/Crew.tsx` `KIND_GLYPH` → new `VektGlyphName`s in `design/icons.tsx` |
| A5, A6 | contested, fading | `UI_PATH_MAP` in `design/icons.tsx`; map status markers in `map/AreaMarkers.tsx` |
| A7, A8 | flash, lead | `UI_PATH_MAP` |
| A9 | bounty badge | `map/BountyMarkers.tsx` |
| B1–B4 | tab bar | `UI_PATH_MAP` map / divisions / crew / you |
| B5, B6 | compass, Fit | `map/Compass.tsx`, `map/GymMap.tsx:966` |
| B7 | inbox bell | `inbox/InboxBell.tsx` |
| B8 | log button | `design/LogButton.tsx` |
| B9 | gym picker | `gym/GymPicker.tsx` |
| C | division crests | `stack/DivisionCrest.tsx` (art replaces the drawn crest; ramps stay) |
| D | crew empty | `screens/Crew.tsx` `Empty` |

The traced SVGs use `--vk-*` tokens, not hex, so light and dark both work. Reduced motion and the 18–24 px read test follow the art spec (§8.3 and §8.5).
