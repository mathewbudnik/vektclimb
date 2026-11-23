# Gemini asset audit (2026-11-23, overnight run)

I checked `~/Downloads`, `~/Desktop` and `~/Pictures` for new Gemini files. Nothing newer than the print lab (2026-11-22 13:29) had been saved yet, so the Bauhaus / Swiss icon set (send, log and so on) isn't audited here. I'll re-check during the run and add a section when it lands.

The rule applied: an asset stays only if it adds something the game needs and fits the VEKT identity, which is paper, ink, cobalt and vermilion in print style, with colour living in the solids. Anything that brings back a named design tell (crosshairs, corner crop marks, boxed chips, `//`, mono labels) is out, however nice it looks.

| Asset | Verdict | Where it goes |
|---|---|---|
| `paper-grain.png` | **Keep, already in use** | Multiply overlay on MAP (`public/print/`). |
| `ribbon-ink.png` | **Keep, already in use** | PROFILE style ribbon. |
| `riso-overprint.png` (cobalt over vermilion dots) | **Keep, as reference only** | It shows how contested walls should read. The map draws this procedurally in SVG, so the bitmap stays a reference. It could also be the background texture for a shared recap card, where raster is fine. |
| `riso-cobalt.png`, `riso-vermilion.png`, `riso-fading.png` | **Reference only** | The map's SVG halftone already matches them. Not shipped, because a bitmap screen would fight the counter-scaled SVG screens. |
| `grade-plates-sprite.png` (12 plates: paper dot to vermilion to obsidian or cobalt, chamfered) | **Keep the idea, redraw it as SVG** | This is the strongest find. It reads as a rarity ladder, so it becomes the frame for the **climb collection cards** in the progression design. The rungs map to: paper plate = common, vermilion screen = witnessed (shiny), obsidian or cobalt chamfered plate = retired (rare). The middle row's corner crop marks are a tell and are dropped. The plates are redrawn as SVG so they stay crisp and can be filled with live data. |
| `stamp-sprite.png` (crop corners, crosshair, halftone burst, stamped squares) | **Drop** | It's almost all crosshairs and crop marks, both named tells. The one useful frame is the halftone burst, a log stamp feel, and the GSAP log reaction already covers that moment with the hold-colour band and wave. |
| `src/obsidian-slab-wash.jpeg` | **Hold** | It belongs to the dark STACK. Revisit in the STACK colour pass. |

## What the audit says about the next icons

When the Bauhaus / Swiss set arrives, each icon has to pass these tests:

1. **Built from the map's own forms.** That means iso slabs, straight-slab ribs and plates. VEKT's identity is the printed architectural solid, so a log button should feel like a small printed block, not a pictogram.
2. **Two inks at most, plus paper.** Colour comes from cobalt or vermilion halftone in the solid, with crisp 1px ink edges.
3. **No frames, crosshairs, crop marks or circles-in-boxes.** That rules out the stamp sprite's whole vocabulary.
4. **It must work at 24px as a flat silhouette.** The halftone is a detail at large sizes only.

Icons that pass get converted to SVG components, not shipped as raster sprites. That keeps them crisp, themeable (paper and obsidian) and tiny.
