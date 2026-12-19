# Three Apple-style motion rules

Owner, 2026-12-16. The climber app should feel like a polished Apple app. Three rules, in the owner's words:

1. **Never make the user wait.** If they close a menu while it's still opening, reverse the animation instantly from
   where it is. Every open, close, sheet, menu and expand can be interrupted and sent somewhere else mid-flight.
2. **Momentum.** A fast flick goes further than a slow drag. The speed at release counts, not just where the thumb
   lifted. Sheet drags, map pans and the climber's flick carry that speed into a spring or a glide, and the snap point
   is picked from where that speed would carry them.
3. **Depth.** Menus float above the content, not inside it. The bigger the surface, the deeper its shadow. While a
   menu or sheet is up, what is behind is dimmed and pushed back a little.

Branch `claude/apple-motion-rules`. Map-first screens first. Map drawing is out of bounds (another session is on
`MapFirstLayer.tsx`, `HeatCanvas.tsx`, `wallHeat.ts`, `countPlacement.ts`, `IsoWall.tsx`).

## Audit (main at `ab068d02`)

Measured headless at 390 x 844 and 1280 x 800 before any change.

| Where | Library | Rule 1 | Rule 2 | Rule 3 |
| --- | --- | --- | --- | --- |
| `design/GlassMenu.tsx` (Map layers, gym picker, every glass menu) | motion, AnimatePresence `exit` | Reverses, but its clear full-screen scrim stays up through the 180 ms exit and eats the next tap: closing and tapping the pill again opened nothing | n/a | Shadow `--gk-menu-lift` is the deepest in the app; nothing behind is dimmed |
| `design/sheetKit.tsx` `GlassSheet` (every map-first sheet, setter sheets) | motion `animate(y)`, exit a 0.22 s tween | Opening reverses, but the exit drops the sheet's speed, and a sheet that comes back mid-exit has nothing driving it back up | Grabber uses the drag's average speed (`dy / whole time`), so a flick after a pause counts as slow: a 60 px flick stayed at half | `--gk-sheet-lift` is shallower than the menu's; the map is untouched |
| `mapfirst/SheetHost.tsx` grabber close | pointer listeners | n/a | Same average speed | n/a |
| `design/sheetGestures.ts` (content drags) | motion | Stops the spring on touch: good | Real release speed (last 100 ms): good; projection a fixed 180 ms | n/a |
| `map/useCamera.ts` fling | GSAP | A new touch kills the tween: good | `expo.out` over 0.55 s across speed x 220 px: it leaves the finger at about 2.8x its speed, then stops short; below 0.25 px/ms no glide at all | n/a |
| `climbsheet/ZoneCard.tsx` | motion, `exit` | Same scrim as the menu | n/a | Menu shadow; nothing dimmed |
| `map/hold/` petal flick | own pointer code | n/a | Picks the petal under the finger at release, speed ignored | n/a |
| `map/MapFirstHud.tsx` dock, gym pill, home button | motion `animate` | Interruptible already (motion retargets) | n/a | `--gk-lift` |

## One shared piece per rule

1. **Interruptible spring, `design/interruptible.ts`.** `SpringTrack`: the house spring (k 350, c 34 since 2026-12-19; it was k 200, c 26) solved exactly,
   so a new target starts from where it is; nothing jumps and nothing finishes first. A target behind it (a close
   while it opens) drops its speed so it heads back at once; a finger's release gives its own speed.
   `springTo(value, to, { velocity, clamp })` drives a motion value with it (a second call retargets the running one;
   `stopSpring` hands it to a finger). `usePresenceSpring()` is the open/close progress for anything inside
   `AnimatePresence`: it springs 1 on open, 0 on close, turns round if the item comes back mid-exit, and only then lets
   it go. Reduced motion: values jump.
2. **Release, `design/release.ts`.** `releaseVelocity(samples, now)` (the last 100 ms; 0 if the finger had stopped for
   40 ms), `project(v, rate)` (Apple's projection: where a glide at deceleration `rate` per ms would end, `v * rate /
   (1 - rate)`), `pickSnap(points, at, v)` (the point nearest the projected end), and `glide(v, rate)` (a decay that
   starts at the finger's speed: its distance, duration and GSAP ease). Rates: `SCROLL` 0.998 (iOS normal, sheets),
   `MAP` 0.996 (map pans: a little shorter than a scroll).
3. **Depth, `design/depth.ts` and tokens.** Shadows by surface size: `--elev-1` controls, `--elev-2` menus and cards,
   `--elev-3` sheets (deepest). `--gk-lift`, `--gk-menu-lift` and `--gk-sheet-lift` are rebuilt on them, so nothing
   else changes name. A small store: each open menu or sheet reports how deep it is (0 to 1); the map-first screen
   applies the deepest one to the map behind (`useBackdropDepth`): scale down to 0.95 and dim to 45% black at 1.
   Menus and the zone card count 0.5. A sheet counts by its height: 0 at its smallest height, 1 at full, so the map
   under a small or half sheet stays nearly as it is and can still be used; on a wide screen the sheet is a side panel
   beside the map and counts 0. This narrows "everything behind is dimmed while a sheet is up": a call the owner can
   overrule.

## Order

1. Primitives with tests (this doc, then the three files).
2. Momentum: grabber, host close and content drags on `releaseVelocity` + `pickSnap`; one settle spring with the
   release speed, clamped at full so a fling up never lifts the sheet off the screen's foot. Map fling on `glide`.
3. Interruptible: `GlassSheet` and `GlassMenu` on `usePresenceSpring` / `springTo`; scrims let taps through while closing.
   Zone card the same.
4. Depth: tokens, store, map-first screen backdrop, menus and sheets report.
5. DESIGN.md: the three rules, dated 2026-12-16, and the glide added to the Motion list.
6. Petal flick last, if it can keep the 40 px cancel ring safe; otherwise listed as not converted.

## Petal flick (2026-12-17)

- Rule 2: a finger on a petal at the lift keeps that petal (the lit "Release to log" one), and letting go far past the
  petals still logs nothing. The speed adds one case only: a quick flick that lifts inside the 40 px cancel ring before
  reaching a petal (`flickPetal` in `map/hold/holdGesture.ts`). It must be at least 0.8 px per ms, already 12 px out,
  heading away from the climb, and aimed (Apple's projection) within 25° of a petal's middle. A disabled Flash picks
  nothing, not its neighbour. A stopped finger (40 ms) behaves as before. Sends still wait 6 s with Undo.
- Rule 1: nothing to change. A new hold takes 220 ms and the menu's exit is 120 ms, so it can never reopen mid-close.
- Rule 3: the petal menu now floats over an open sheet (z 45, above sheets' 40, under glass menus' 50) and its veil
  dims and blurs the sheet with the map, like an iOS context menu. No push-back while it is open: the grade core sits on
  the held chip, and scaling the map would slide the chip out from under it.
- Not done: the thresholds need a real thumb on a phone.

## The log bar (2026-12-19)

The owner picked "the dock" from four clickable options (today, a flickable bar, the dock, from the climb). On the
map-first map there is no separate bar any more: Map layers stretches into "Sent V4" and You turns into Undo, then both
turn back (`map/hold/LogDock.tsx`; the dock's faces are shared in `map/dockFaces.tsx`).

- Rule 1: widths, height and the cross-fade are springs, so a log made while it turns back turns it round from there.
  The compositor plays them (`usePaintAll`): each pill is laid out at the width it is heading for and scaled back to the
  one it has, its words scaled the other way. Only a change of height, when new words need another line, is the page's.
- Rule 2: a flick or a 50 px drag down puts it away. That keeps the send and gives up Undo. A nudge springs back.
- With a sheet open or the map moving there is no dock to grow from, so it rises from the foot of the screen.
  Over an open sheet it sits in that same place, above the sheet (z 42, under the petal menu's 45), so Undo can be
  reached. Owner's pick, 2026-12-19, over the sheet's top edge and the top of the screen. It covers whatever is
  at the sheet's foot while it shows (about 10 s): the climb sheet's Comments row at half height, the lower edge of Log a
  send and Project at its smallest. A flick down clears it.
- The dot is the climb's own colour, as its mark is on the map (`map/holdLook.ts`; owner, 2026-12-19). A failed send's is red.
- The old design keeps its bar (`map/hold/LogBar.tsx`). Not tried with a real thumb on a phone.

## Check

Headless Chromium at 390 x 844 and 1280 x 800: close the layers menu 90 ms after opening, close and re-tap, slow drag
vs flick on a sheet, close a sheet mid-open, a climb tap on the pushed-back map, the console. Frame-by-frame rects
before and after.
