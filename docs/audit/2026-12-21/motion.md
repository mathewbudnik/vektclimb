# Motion audit, 2026-12-21

Read-only pass over `apps/web/src` (not `lab/`), main at `9833906f`. Nothing was run: no dev server, no tests, no
browser. Every finding below is from reading the code, so each one says what to check on a phone.

Ground truth used: `docs/plan/apple-motion-rules.md`, `DESIGN.md` lines 74 to 85 (Motion) and 17 / 55 (press),
`docs/motion-audit-2026-12-12.md` (headings only).

## What I read

Read in full: `design/interruptible.ts`, `curves.ts`, `spring.ts`, `press.ts`, `tilt.ts`, `release.ts`, `depth.ts`,
`sheetKit.tsx` (GlassSheet), `sheetGestures.ts`, `sheetDetents.ts`, `foot.tsx`, `GlassMenu.tsx`,
`climbsheet/ZoneCard.tsx`, `mapfirst/SheetHost.tsx`, `map/MapFirstHud.tsx`, `map/hold/LogDock.tsx`,
`map/hold/PetalMenu.tsx`, `map/loadIn.ts`, `setter/Sheet.tsx`, `setter/day/Belt.tsx`, the motion parts of
`styles/tokens.css`, `design/glass.css`, `map/hold/petal.css`, `setter/setter.css`, `setter/day/day.css`.

Read in part (the animation code and what is round it): `map/useCamera.ts` (tween, fling, release, wheel, cleanup),
`map/GymMap.tsx` (glide, swoop, wall lift, flood), `map/camera.ts`, `screens/Map.tsx` (calm timers, log layer),
`setter/day/DayBoard.tsx` (lifted tag, status line, bars), `setter/day/lens/LensRow.tsx`, `setter/board/MapBoard.tsx`
(shake, pop, flip), `setter/SetterShell.tsx` (tab pill), `setter/zone/WallSwipe.tsx`, `feed/glass/parts.tsx`,
`settings/sheetStack.tsx`, `you/SheetPages.tsx`, `spray/SpraySheet.tsx`, `spray/SprayWallScreen.tsx`,
`spray/ProblemView.tsx`, `log/SendGauge.tsx`, `router.tsx`.

Only grepped for the hunt patterns: `map/logReaction.ts`, `log/Payoff.tsx`, `log/TickMoment.tsx`,
`log/CaptureMoment.tsx`, `stack/*`, `climbsheet/pages.tsx`, `climbsheet/SendLine.tsx`, `gym/GymPicker.tsx`,
`safety/PersonMenu.tsx`, `setter/GymFloorMap.tsx`, `setter/WallView3D.tsx`, `setter/fields.tsx`, `profile/helix/*`,
`profile/dna/*`, `helix/*`, `spray/PhotoViewer.tsx`, `screens/Onboarding.tsx`, `screens/Welcome.tsx`.

Not read: `map/MapFirstLayer.tsx`, `map/HeatCanvas.tsx`, `map/IsoWall.tsx`, `map/ClimbRows.tsx` (map drawing),
the helix and DNA canvases' own loops, `tv/`, the Capacitor shells.

## Reachability

- The live build runs the map-first shell. `map/mapFirst.ts:8-25` still honors `?mapfirst=0` in any build and stores
  it, so the old shell (tab bar, `map/WallSheet`, `map/GymSheet`, `LogBar`, wall lift, `FocusChip`,
  `climb/ClimbScreen`, the `vekt-*` log keyframes) is reachable but is not what a climber gets. I did not spend
  findings on it.
- Not shipped but reachable in production: `/lab/world` and `/lab/halftone-map` (`router.tsx:351-352`) have no DEV
  gate. They are lazy chunks, so they do not add to the first load, and no shipped file imports from `lab/`. The
  `/mastery-proto` and `/dna-spike` routes are DEV-only (`router.tsx:349-350`), but their `lazy(() => import(...))`
  calls (`router.tsx:68`, `:94`) sit outside the DEV check, so their chunks are likely still built and never loaded.
- Feed, divisions and crews are paused unless `?extras=1`; findings that only touch them say so.

## Inventory

| Element | Library | Duration | Easing / spring | Reduced motion |
| --- | --- | --- | --- | --- |
| Glass sheet open, close, height (`design/sheetKit.tsx`) | own `springTo` + WAAPI (`usePaint`) | about 340 ms | house spring 350 / 34, interruptible, release speed carried | jumps |
| Sheet content drag, coast (`design/sheetGestures.ts`) | touch listeners, rAF for the coast | finger, then spring | projection at 0.998 per ms | spring jumps; coast still runs |
| Glass menu, zone card (`GlassMenu.tsx`, `ZoneCard.tsx`) | `usePresenceSpring` + WAAPI | about 250 ms | 525 / 42, scale from the control + fade | jumps |
| Map push-back and dim (`design/depth.ts`) | WAAPI, in step with the surface | the surface's | the surface's | dim stays, no scale |
| Glass press tilt (`design/tilt.ts`, `glass.css:131-174`) | CSS transition | 110 ms in, 400 ms out | `cubic-bezier(.2,.8,.2,1)` in, `--tilt-ease` out (rocks about 20% past flat, owner's pick) | no lean or scale, light stays |
| Glass fill and light (`glass.css:33,82,93,306,312`) | CSS transition | 160, 220, 60, 200, 50 ms | default `ease` | still runs (colour only) |
| `.vekt-press`, `.vekt-cta`, `.vekt-chip`, tab icon (`tokens.css:445-599`) | CSS transition | 60 ms in, 340 ms out | `linear` in, `--spring` out | off (`tokens.css:828-841`) |
| `.vekt-dim` | CSS transition | 60 / 200 ms | `--ease-out` | 120 ms |
| HUD: gym pill, dock, queue pill, home button (`map/MapFirstHud.tsx:80-156`) | motion tween | 150 ms in, 100 ms out | motion default ease | 0 |
| Log dock (`map/hold/LogDock.tsx`) | `springTo` + `usePaintAll`; height by motion style | about 340 ms | house spring; flick down glides at 0.99 | jumps |
| Log dock words (`petal.css:30-40`) | CSS keyframes | 280 ms | `--ease-out` | none |
| Petal menu (`map/hold/PetalMenu.tsx`) | motion tween | 340 ms in (30 ms stagger), 120 ms out, veil 200 / 120 ms | `HOUSE_CURVE` | fade only |
| Map camera glide (`map/GymMap.tsx:812`, `camera.ts:153`) | GSAP | 0.55 to 0.8 s by distance | `power2.inOut` | 150 ms cross-fade, or instant |
| Map camera swoop, turn to see (`GymMap.tsx:862`) | GSAP | 0.75 to 1.25 s | `sine.inOut` | instant |
| Map fling (`useCamera.ts:278`) | GSAP | from the speed | decay at 0.996 per ms | no fling |
| Map 45 degree snap, turn step (`useCamera.ts:269,472`) | GSAP | `SNAP_MS` | `power2.inOut` | cross-fade |
| Double-tap zoom (`useCamera.ts:445`) | GSAP | 220 ms | `power2.out` | cross-fade |
| Map load-in (`map/loadIn.ts`) | GSAP | 300 ms rise + 250 ms ink (quick) | `power3.out`, `power1.out` | shown at once |
| Log reaction on the map (`map/logReaction.ts`) | GSAP timeline | 90 to 500 ms steps | `power2/3` | one fade |
| Wall lift (`GymMap.tsx:905`, old shell) | GSAP | 340 ms up, 160 ms down | `springEase`, `power2.in` | 150 ms fade |
| Pages inside a sheet (`sheetStack.tsx`, `you/SheetPages.tsx`, `parts.tsx` PushIn, `setter/SettingsFrame.tsx`) | motion tween | 340 ms | `HOUSE_CURVE`, 28 px slide + fade | 120 ms fade |
| Tucking header line (`feed/glass/parts.tsx:272`) | motion spring on height | about 250 ms | 420 / 38 | 0 |
| Ticks and stars that land (`ClimbSheet:456`, `TakePage:154`, `ProblemSheet:336`, `SendGauge:190`) | motion tween | 300 ms | `POP_CURVE` (overshoots) | none |
| Level number pop (`log/SendGauge.tsx:126`) | motion spring | about 600 ms | 380 / 16 (about 24% overshoot) + text-shadow | scale off, glow stays |
| Tick moment, capture moment (`log/TickMoment.tsx`, `CaptureMoment.tsx`) | motion tween | 220 ms slide, 200 / 150 ms fades | `easeOut` | 120 ms fade |
| Setter sheet scrim (`setter/Sheet.tsx:131-142`) | motion tween | default in, 200 ms out | motion default | still fades |
| Setter tab pill (`SetterShell.tsx:88,115`) | motion layout spring | about 200 ms | 700 / 53, no overshoot (owner 2026-12-15) | 0 |
| Setter zone tab pill (`setter/zone/ZoneTabs.tsx:37`) | motion layout spring | about 450 ms | `SPRING_BACK` 520 / 17 / 0.8 (about 24% overshoot) | 0 |
| Setter segmented pill (`setter/fields.tsx:115,146`) | motion layout spring | about 340 ms | 350 / 34 | 0 |
| Card belt (`setter/day/Belt.tsx`) | own rAF spring, styles written each frame | until settled | own (w 11), throw run-on | snaps to the card; drag still follows |
| Grade lens (`setter/day/lens/LensRow.tsx`) | own rAF spring + canvas | until settled | own | snaps |
| Day board bars (`DayBoard.tsx:1163`) | motion spring, `popLayout` | about 300 ms in, 100 ms out | 380 / 30 | fade only |
| Day board status line (`DayBoard.tsx:1146`) | motion tween on `top` | 250 ms | motion default | 0 |
| Day board lifted tag (`DayBoard.tsx:1119`) | motion spring | about 350 ms | 500 / 26 (about 10% overshoot) | none |
| Map board shake, pop, flip, breathe (`setter/setter.css:61-100`) | CSS keyframes | 400, 500, 500 ms, 2.2 s loop | `ease-in-out`, `cubic-bezier(.3,1.9,.45,1)`, `cubic-bezier(.3,1.25,.45,1)` | none |
| Map board spot select (`MapBoard.tsx:939`) | CSS transition | 300 ms | default | still runs |
| Spray photo backdrop (`SprayWallScreen.tsx:175`, `ProblemView.tsx:445`) | CSS transition on height | 300 ms | default `ease` | none (`motion-safe`) |
| Progress bars (`WallSheet`, `Onboarding:159`, `AddBetaSheet:190`, `ZoneParts:231`, `SendGauge:54`) | CSS transition on width / height | 75 to 300 ms | default | still runs |
| Icon choreography `k-*` (`tokens.css:758-821`) | CSS keyframes on hover / `.vk-play` / `.vk-loop` | 340 to 560 ms, loops 1.5 to 2.2 s | overshooting beziers | off |
| Division crest loops, ribbon (`tokens.css:646-740`) | CSS keyframes | 2.2 to 7 s loops | `ease-in-out` | not defined |
| Map chips in, focus pop (`tokens.css:324-354`) | CSS keyframes | 240, 320 ms | `ease-out`, overshooting bezier | off |

`will-change` left on for good: `.vekt-glass-sheet` (`glass.css:321`), `[data-live-at]` and
`[data-live-prop='translate']` (`tokens.css:329-334`, measured and justified in its comment), the map region
(`screens/Map.tsx:723`), the map stages (`GymMap.tsx:1389,1425,1442`), `.belt-card` (`day.css:60`). The menu, zone
card and dock pills carry it only while they are mounted.

## What is in good shape

- The three rules are really implemented in one place each. Sheets, glass menus and the zone card turn round
  mid-flight, carry release speed, and move by transform and opacity as one compositor animation.
- Reduced motion is handled in every primitive (`springTo`'s `reduced`, `MotionConfig reducedMotion="user"` at the
  root, GSAP's cross-fade in `useCamera`, the tilt's media query).
- Every GSAP tween I read is killed on unmount; `useCamera` clears its three timers; the belt and lens cancel their
  frames. The map's calm timer is cleared on each report.
- No confetti anywhere. The overshoots that exist are listed in the table.

## Findings

### motion-1 (medium, defect): a sheet told to close while a finger still holds it stays on screen, dead
`design/sheetKit.tsx:180-193` with `:163-168` and `:224-231`; the content drag reaches the same code through
`design/sheetGestures.ts:113`.

The exit is `springTo(y, full, { onDone: safeToRemove })` in the effect at `:167`. A drag's release always calls
`settle()`, which calls `springTo(y, detentOffset(to), { onDone: close ? back : land })`. That retargets the running
spring and replaces its `onDone`, so `safeToRemove` is never called. The effect only runs again if the height
changed, and `back` does nothing when the sheet is no longer present.

Scenario: a climber holds the grabber (or is dragging the list) and the sheet is closed from somewhere else before
they let go: Android's back gesture with the other hand, Escape on a laptop mid-drag, a second finger on Close, or a
route replace from a notification. On release at the same height it had, the sheet springs back to that height and
stays: `pointer-events: none`, `data-closing`, never removed. The next sheet opens on top of it.

Fix: in `settle`, when `live.current.present` is false, spring to `full` with `onDone: removed.current`; and drop
`start.current` when `present` turns false. Add a `sheetKit.test.tsx` case. Not reproduced in a browser.

### motion-2 (medium, defect): closing a setter sheet eats the next tap for about a third of a second
`setter/Sheet.tsx:129-142`.

The scrim is a `motion.button` with `pointer-events-auto` and a 200 ms exit. `AnimatePresence` keeps every leaving
child until all of them have finished (checked in the installed `framer-motion` `AnimatePresence/index.mjs:180-185`),
so the invisible scrim stays over the whole page until the sheet's own spring ends, about 340 ms. A setter who taps
Close and at once taps the next boulder or tab hits the scrim; its `onClick` is `shut`, which does nothing. This is
the bug `GlassMenu` already fixed for the climber side (rule 1: "Something closing takes no taps").

Also here: the scrim fades in on motion's default transition and out on a 200 ms tween, while the sheet under it
moves on the house spring, so the two do not move together (the map-first dim rides the sheet's own spring).

Fix: make the scrim take no pointer events while it leaves (a small child using `useIsPresent`, or
`exit={{ opacity: 0, pointerEvents: 'none' }}` set at the start of the exit).

### motion-3 (medium, defect): every spray pop-up sheet vanishes with no close animation
`spray/SpraySheet.tsx:63-70`.

`GlassModal` renders `GlassSheet` and a `bg-black/35` scrim with no `AnimatePresence` round them, and its callers
mount it with `{asking && <SpraySheet …>}` (`SprayLogPanel.tsx:338,343`, `YourLogs.tsx:194`, `SprayComments.tsx:261,278`,
`ProblemListActions.tsx:145`, `BrowseFilterSheet.tsx:94-115`, `AddSprayWallSheet.tsx:140`, `ProblemMenu.tsx:65,70`,
`gympage/GymPage.tsx:118`). Outside `AnimatePresence` the sheet springs up, but on close React removes it in the same
frame, and the scrim pops on and off with no fade. Dragging it down to the small height calls `onClose` mid-spring, so
it disappears part way down. Every other sheet in the app slides away on the spring that opened it (DESIGN.md:84).

Fix: wrap the modal in `AnimatePresence` inside `SpraySheet` (keep the component mounted and pass an `open` flag, or
lift the presence to a small wrapper), and fade the scrim with the sheet's progress.

### motion-4 (medium, defect): the main button at a sheet's foot jumps when the sheet changes height
`design/sheetKit.tsx:256` (`style={{ marginBottom: target }}`).

Below full height the foot is lifted by a margin equal to the sheet's offset. That margin is a layout value that
changes in one frame when `detent` changes, while the sheet itself takes 340 ms to get there, and it does not follow
a drag at all. Reachable where a `BottomAction` sits in the kit's own foot: Settings, Name and Body size
(`settings/AccountPages.tsx:71,143`, sheet opened at full in `mapfirst/sheets/SettingsSheet.tsx:74`) and the spray
"Add a spray wall" sheet.

Scenario 1 (drag): open Settings, Name, and drag the sheet down from full. While the finger moves, Save rides down
with the sheet and goes under the screen's edge; it only pops back to the foot on release, when the height changes.
Dragging up from half, Save lifts off the foot and floats up the sheet until release.
Scenario 2 (no finger): at half height, scroll the trackpad or tab to a field below the edge, so the sheet steps to
full (`sheetGestures.ts` `step`). The margin goes to 0 at once, so Save drops 41% of the screen out of sight and
rises back with the sheet over 340 ms.

Fix: keep the margin for layout at rest, and draw the foot from `y` with `usePaint`
(`translateY(target - y)`), so it stays at the screen's foot through drags and springs.

### motion-5 (medium, defect): three glass menus close with no animation and the map's dim snaps off
`feed/glass/parts.tsx:250-252` (`HeadMore`: the list view's and the session view's More), `feed/glass/SessionView.tsx:319-321`
and `:496-498`.

These render `{menu && <GlassMenu …>}` with no `AnimatePresence`. `usePresenceSpring` then only opens: on close the
menu is removed at once, and `useDepthLayer`'s cleanup drops the backdrop from 0.975 scale and 22% dim to nothing in
one frame. The same menu at every other call site (all wrapped) shrinks back into its button.

Fix: wrap each in `<AnimatePresence>` with a `key`, as `climbsheet/ClimbSheet.tsx:533-536` does.

### motion-6 (medium, design-choice): the spray wall photo resizes by animating its height
`spray/SprayWallScreen.tsx:175`, `spray/ProblemView.tsx:445` (`motion-safe:transition-[height] motion-safe:duration-300`).

The photo viewer's box is `height: vh * (1 - detent fraction)` with a 300 ms CSS transition. Height is a layout
property (DESIGN.md:78 "Never animate left, top, width or height"), the viewer re-fits the photo and its hold marks
on every frame of it, it runs on the browser's default `ease` for 300 ms while the sheet beside it runs the 340 ms
house spring, and it only starts on release, not with the finger. Dragging the problems sheet from half to small
shows the photo growing on a different curve from the sheet edge it is meant to sit on.

Options: resize once at the end of the sheet's spring (no animation); or keep the photo's box at its largest and
move a clip with the sheet's `y` (`usePaint`). Either changes what the climber sees during the drag.

### motion-7 (medium, defect): the setter day board's status line animates `top`
`setter/day/DayBoard.tsx:1146` (`animate={{ top }}`, 250 ms).

`top` is laid out by the page each frame, on the screen that also carries the map and the belt. Use `y` (a
transform) from a fixed `top`; the look is the same.

### motion-8 (medium, design-choice): the card belt repaints every card on every frame
`setter/day/Belt.tsx:48-58`, `setter/day/day.css:55-61`.

Each frame the belt writes, for up to 9 cards on a phone (13 wide): a 3D transform, opacity, z-index, `--near`
(which feeds the card's `box-shadow` through `calc`, so every card repaints), and at speed a five-layer `text-shadow`
on the grade. Each card also has `backdrop-filter: blur(9px) saturate(190%) brightness(1.25)` over a live map. All of
it runs on the page's own thread, which DESIGN.md:76-78 says an iPhone holds to 60 a second and stalls when React is
busy. Not measured: this needs a frame trace on a real phone while throwing the belt.

Options: take `--near` out of the shadow (set it once when the belt settles); replace the text-shadow smear with a
pre-blurred copy moved by transform; or accept it as the owner's 2026-12-20 look.

### motion-9 (medium, design-choice): the setter zone tabs' pill bounces, the look the owner called "cheesy" on the tab bar
`setter/zone/ZoneTabs.tsx:37` uses `SPRING_BACK` (520 / 17, mass 0.8: about 24% past the tab before settling).

`setter/SetterShell.tsx:84-88` records the owner's call for the same kind of element: the pill's sway "feels kind of
cheesy", so the tab bar's pill was made critically damped. The segmented control's pill (`setter/fields.tsx:115`) uses
the house spring. Three sliding pills, three feels. Suggested: `TAB_SLIDE` or the house spring for all three.

### motion-10 (low, design-choice): springs outside the named set, on elements that move by themselves
DESIGN.md:78 says such elements take `HOUSE_CURVE` or `POP_CURVE`, not `type: 'spring'`, because older iPhones play
motion's springs on the page thread. Still `type: 'spring'`:
- `log/SendGauge.tsx:126`: 380 / 16, about 24% overshoot, and it animates `textShadow` (a repaint each frame).
- `setter/day/DayBoard.tsx:1119`: 500 / 26, about 10% overshoot. `:1163`: 380 / 30.
- `feed/glass/parts.tsx:279`: 420 / 38 (see motion-11).
- `setter/fields.tsx:115`, `setter/SetterShell.tsx:88`, `setter/zone/ZoneTabs.tsx:37`: layout animations, which need a
  spring object; these three are fine by the letter, see motion-9 for the feel.
The first two groups are a swap to `POP_CURVE` / `HOUSE_CURVE` if the owner wants one feel; the overshoot would
become `POP_CURVE`'s.

### motion-11 (low, defect): the Projects and Feed sheets' header line folds by animating height
`feed/glass/parts.tsx:272-284` (`TuckLine`), used at `mapfirst/sheets/ProjectsSheet.tsx:75` and `FeedSheet.tsx:68`
(the feed is paused).

`height: 'auto' → 0` and `marginTop` on a spring, inside a sheet header, re-laying out the header and the list under
it on each frame while the list is being scrolled. DESIGN.md:78 rules out height on sheets. Fix: change the layout in
one step and fade the line (opacity) over it, or collapse with `grid-template-rows` once, no spring.

### motion-12 (low, defect): reduced motion does not stop CSS transitions that move things
`styles/tokens.css:824-848` zeroes `animation-duration` for everything, but not `transition-duration`. Transforms
and sizes driven by a transition still animate with reduced motion on: the map board's boulder growing on select
(`setter/board/MapBoard.tsx:939`, 300 ms scale to 1.22), the lens item (`setter/day/lens/LensRow.tsx:379`, 200 ms
scale), `[data-map-tools]` (`tokens.css:892`), and the width / height bars (`map/WallSheet.tsx:155-188`,
`screens/Onboarding.tsx:159`, `beta/AddBetaSheet.tsx:190`, `setter/zone/ZoneParts.tsx:231`, `log/SendGauge.tsx:54`).
Only 16 places use `motion-safe:` / `motion-reduce:`. Fix: add `transition-duration: 0.01ms !important` for
`transform`-carrying transitions in that block, or name these in it; colour fades can stay.

### motion-13 (low, design-choice): two camera moves are outside the documented 0.55 to 0.8 s glide
DESIGN.md:79 says every move the camera makes for you uses `glideSeconds` and `GLIDE_EASE`. `map/GymMap.tsx:862-865`
(`swoopTo`, used by turn-to-see and Home with a swoop) runs 0.75 to 1.25 s on `sine.inOut`. `GymMap.tsx:1019` (focus on
a picked climb, old shell) runs a fixed 0.45 s. The swoop was tuned with the owner on 2026-12-20, so the likely fix
is one line in DESIGN.md naming it; say if 1.25 s for a half turn is too long.

### motion-14 (low, defect): durations and curves outside the token set
`tokens.css:25-32` says three durations and two curves app-wide (60 / 200 / 300 ms, `--spring`, `--ease-out`).
Off it, none of them owner-dated: `glass.css:33,82,93,134-172,306,312` (160, 220, 110, 200, 50 ms, an unnamed
`cubic-bezier(.2,.8,.2,1)`), `.vekt-cta` 120 ms `ease` (`tokens.css:500`), `vekt-tag-in` 240 ms `ease-out` (`:337`),
`vekt-tab-pop` 420 ms (`:534`), `[data-map-tools]` 0.2 s `ease` (`:892`), `petal.css:32` 280 ms, `day.css:37` 160 ms,
`GymMap.tsx:333,1396` 150 ms inline, `MapFirstHud.tsx:80,118` 150 / 100 ms, `setter.css:66,86,92` (400 / 500 ms with
two ad-hoc beziers). Each is small; together they are why the same kind of fade is 150, 160, 200 or 220 ms depending
on the file. A pass that maps them to `--press-ms`, `--fade-ms`, `--move-ms` changes nothing a person would name.

### motion-15 (low, defect): shake and pop classes are taken off by bare timers
`setter/board/GradePanel.tsx:140-141`, `setter/board/StartDay.tsx:107-108`, `setter/board/MapBoard.tsx:529,739,771,1026`.

`setShake(true); setTimeout(() => setShake(false), 400)` with no handle. A second wrong tap inside 400 ms sets a
state that is already true, so the shake does not replay, and the first timer then cuts the second one short; the
timers also fire after the panel has closed. Fix: restart with a counter as the element's `key` (or
`onAnimationEnd` to clear), and clear the timer on unmount.

### motion-16 (low, defect): `will-change` left on surfaces that are usually still
`design/glass.css:321` (every open sheet, all the time it is open) and `screens/Map.tsx:723` (the whole map region,
for good). Both only move during a spring or a drag; a permanent hint keeps a full-screen layer alive on a phone that
is already carrying the map stages, the HUD glass and the sheet's backdrop blur. The WAAPI animation that moves them
promotes the layer by itself while it plays. Suggest removing both and checking a frame trace; `[data-live-at]` should
stay (measured, per its comment).

### motion-17 (low, defect): prototypes reachable in production
`router.tsx:351-352`: `/lab/world` and `/lab/halftone-map` are routed in every build. Lazy, so no cost to the first
load, but anyone with the address gets a prototype. Gate both with `import.meta.env.DEV` like the three routes round
them, and move the `lazy(() => import('./screens/MasteryProto'))` / `DnaSpike` calls (`:68`, `:94`) inside the same
check so their chunks are not built.

## Smaller things (not findings)

- DESIGN.md:84 names `SPRING_IN` (700 / 30) in `design/press.ts`; it is not there any more.
- `design/sheetDetents.ts:72`: `WHEEL_SETTLE_MS` is 300 "the sheet's spring", which is now 340 ms. Harmless: a second
  step retargets the spring.
- `screens/Map.tsx:463-466`: the HUD backstop's comment still says a fling glides 0.55 s; flings now last as long as
  their speed says.
- `map/hold/LogDock.tsx:71`: the left pill's height is written by motion each frame (a layout property). The plan
  records this as known ("Only a change of height … is the page's").
- `design/sheetKit.tsx:150`: the sheet reads `window.innerHeight` when it renders and has no resize listener, so a
  rotation with a sheet open keeps the old height until something re-renders it. Not a motion issue; passing it on.
- The petal menu's exits are plain 120 ms fades, which the plan accepts (a new hold takes 220 ms).
- `map/logReaction.ts:221-223, 273-275`: the wall's squash and stretch on a log is a small bounce (DESIGN.md:173 says
  no bounce or wobble, an older section). I did not check whether the map-first log path still plays it.

## Not verified

Nothing here was run. motion-1 to motion-5 are read from the code paths and should each be reproduced once in the
browser pane at 390 px before fixing; motion-8 and motion-16 need a frame trace on a real iPhone.
