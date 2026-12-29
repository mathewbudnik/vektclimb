# DESIGN.md

How VEKT looks and feels. These are preferences, not laws. Each one carries the date it was set. When the owner changes their mind, rewrite the line and the date; don't pile new rules on top.

Last rewritten: 2026-12-22 (the one-look pass: Core look, Buttons and Motion brought in line with the code; audit decisions D16, D19, D29 to D32). Before that, 2026-12-14 (map-first climber app, below), and before that 2026-12-06 (the Strava pass: plain white or near-black pages, one rationed indigo accent, thin icons, medium type; spec `docs/superpowers/specs/2026-12-06-strava-pass-design.md`).

## 2026-12-14: map-first climber app (owner)

The climber app is the map. These calls replace the older lines marked "Superseded 2026-12-14" further down; those lines stay as history. Build order: `docs/plan/map-first-build-order.md`. Nothing here is live yet.

How the look was reached, as a working rule: start from references (Apple Maps, Strava) and real component code (free Aceternity UI components, copied and adapted), not from a written description. The references are in `docs/reference/taste/` on branch `claude/map-halftone-mockups`.

- **One map screen.** A few glass controls sit on it; everything else opens from the map as sheets and menus. Controls at rest: gym switcher, Map layers, You, and recentre only after the map has moved. Every control on screen has a purpose.
- **Dark mode only.** Light mode is scrapped. This replaces the System / Light / Dark section.
- **Liquid glass on the controls, middle strength:** a translucent light fill (white at about 0.13), backdrop saturate 240% and brightness 1.3, a bright top rim, a faint bottom rim and an inner shadow. No purple glow and no outline borders. *Superseded 2026-12-15:* clear glass with a specular rim, picked by the owner from a side-by-side: a faint white fill (0.07), blur 14 px, saturate 180%, brightness 1.1, a 1 px edge bright at the top left and bottom right, a light drop shadow; no grey gradient, no inner shadow, no refracting lens. *Later 2026-12-15:* the glass takes on the colour behind it, like Apple's (owner: a volume bubble over a red video goes red): on the map, white fill 0.03, blur 30 px, saturate 300%, brightness 0.94 (white words hold 4.5:1 over the heat layer), and a softer edge (0.42 at the top left). The colour is in the body, not the border: a coloured edge band read as a neon outline and was dropped. Glass in a sheet or menu, or flat on a setter page, keeps the 0.07 / 14 px recipe (nothing coloured behind it). Sheets are more see-through (0.66 fill, blur 40 px, saturate 220%). *Changed 2026-12-16:* sheet fill 0.9. Testers found map chips and wall labels showing through the climb and You sheets' text (where the blur is weak or not drawn, and behind glass buttons inside a sheet); the sheet now reads without relying on the blur, and the map behind is dimmed by the depth rule. Words on glass buttons are weight 500, one step under the page's 600; Bricolage stays everywhere (owner picked this over Hanken Grotesk on buttons).
- **Setter side, 2026-12-15 (owner: buttons "weird and shaded", "all the same size", no hierarchy; turquoise reads as one zone's colour).** Glass sitting in the page (chips, tabs, plain buttons) is a quiet tinted capsule with a hairline edge: no lift, no grey gradient, no inner shadow. The full glass stays on controls floating over the map. Sizes step down: the one main action is a filled 48 px capsule (16 px text), ordinary buttons 44 px, chips 40 px, a way to another list is words and a chevron. The main action and the setter accent are pink (electric indigo until 2026-12-17; see Core look), with the climber side's wall colour kept for ticks, stars and icons; no coloured glow. Which strength the floating glass should be is still open.
- **Every press is unmistakable.** The glass tips toward your finger (owner 2026-12-15: about 5° and 0.97, a light at the finger) and springs back past flat over 400 ms; glass buttons, pills, menu rows and the filled action alike (design/tilt.ts). Holding (350 ms) stands it up, grows it to 1.14 and opens its menu out of the control's own shape. A light haptic on press. With reduced motion, only the light and the brightening stay. A glass menu's picked tick and icon take the gym's wall colour (turquoise at Silver Street; the app accent where a gym has no colours); rims and textures never do.
- **Menus use one layout everywhere:** a checkmark on the left for the active item, the label, a quiet detail, the Remix icon at the end, and hairline separators.
- **The accent follows the wall you are on** (climber side). Turquoise on Comp, Geo and Arch; sky blue on Hummingbird and Wave; near-white on Pearl. At Katy the walls are maroon and the top-out is grey.
- **Map at gym zoom shows no individual climbs.** Each wall shows its zones as top-edge segments in the wall's colour. *Changed 2026-12-16 (owner read the bare counts as zone numbers):* the opening view shows the names and coloured tops only; from the first zoom in, each zone gets its count with its unit ("12 climbs"), and a zone's name close in reads "Comp Wall 13 · 8 climbs". Never a bare number by a wall. Zoomed to a wall or zone, the climbs sit on the wall face in one row, in wall order. Never staggered, never pushed off the wall.
- **Popularity layer:** an infrared halftone that radiates from under popular wall stretches onto the flat floor. It is a toggle, off by default, labelled "Popularity" with a group-of-people icon. It counts sends logged in VEKT over the last 7 days.
- **Sheets follow Apple Maps:** a grabber, a title with one quiet subtitle, one filled primary action, plain rows, three heights. No halftone band, no cards inside cards, no walls of pills.
- **You follows Strava's profile:** one row of three large numbers, a plain 8-week bar chart with one accent bar, the 3D helix, then plain rows. Large numerals are wanted on this screen.
- **Climb rating** is one filled star in the wall's colour, the number and a quiet count, for example "4.2 (18)". The average is visible before you have sent the climb.
- **The radial flick on hold stays the climber's quick log.**
- **Territory is a view you turn on (owner, 2026-12-19).** It sits in Map layers; off, the map is the gym's own. On, the whole top of a held wall takes the ink its holder picked; walls nobody holds, and walls just reset, keep the gym's colours. A thin bar under the gym name shows each climber's share of the gym: you and the top two by name for four seconds, then the bar alone; tap it for the names. No glow, no tinted faces, no floor tint, no initials, no "x more to take it". The eight inks are pink, red, orange, yellow, lime, green, blue and violet (`packages/shared/src/inks.ts`).
- **The territory game's map (owner, 2026-12-29; only in builds with `VITE_TERRITORY=1`).** Replaces the point above in those builds. The map, floor and walls stay the ones we have; a held wall is painted whole in its holder's ink, a wall nobody holds stays plain grey, and a grey slab stands wherever two zones meet. No line where a wall only bends (under 30 degrees). No bar of who holds what (the owner rejected it). The most points holds the whole wall, however many climb there; a second colour shows only while somebody within 100 points has climbed since the holder last did, and never a third. The score stands over the wall being looked at, and at the gym view over your own closest fight. On a quiet wall it is its holder against you, or whoever is closest behind; a tap on it opens everybody's points on that wall, and the button at the top then says only the wall and its climbs (owner, 2026-12-29). "Territory" in Map layers turns it off, back to grey walls with coloured tops.
- **Taking a wall is the reward (owner, 2026-12-29: "I want claiming a wall to feel extremely rewarding").** In those builds this overrides "short and physical" and "no confetti" in Game feel: the front drives in, holds for a beat, goes through, the last holder's colour breaks off the wall, a ring runs over the floor, the wall's name lands. Under 3 s, never blocks a tap, undone by Undo; with reduced motion nothing moves. A send is one marimba note; a wall taken is a whoosh, a low hit and a marimba chord on the frame the colour lands (owner, 2026-12-29; `design/sound.ts`). Real recordings only: synthesized ones and climbing noises were both turned down. Words set large are spaced by eye, not by rule: figures at their own width, a closer space before the number, one tone per line.
- **Close in, one wall speaks (owner, 2026-12-19).** The wall you look at is at full strength and the climbs on the others dim to 0.28. No names on the map close in: the button at the top says the wall and its climbs, with the score under it when Territory is on.
- **Katy (ropes)** gets the same map built the same way, with taller walls. If Silver Street is scaled for about 15 ft, the Katy monolith is about 50 to 55 ft and the exterior walls about 40 ft. Rope climbs are coloured lines on the wall with a small grade icon each, drawn as a gentle route-like squiggle, not straight verticals. This is a stand-in until real 3D renders exist.

## Core look (2026-12-15)

The one look every screen is built to, climber and setter, signed in and signed out. It is what the glass kit does in code today (`apps/web/src/design/`, `apps/web/src/styles/tokens.css`), written down so a screen is checked against it and not re-decided. Where an older section above says something different, this section wins. Plan: `docs/plan/core-plan.md` section 3.

**Dark only.** No light mode. `:root` sets `color-scheme: dark`.

**Colours**
- Page `--bg` `#121214`. Surface `--tile` `#1C1C1F` (sections, the 8 px band). Lines `--hair` `#2A2A2E`, `--hair-strong` `#3A3A40`.
- Text has two levels: `--fg` `#F2F2F3` and `--fg-muted` `#9A99A1`. No third grey.
- The one main action is a 48 px pink pill with 16 px words (pink since 2026-12-17; 48 px everywhere since 2026-12-22, D29). The token keeps its old name: `--indigo` `#FF4FA3`, with `--on-accent` aubergine `#1A0B3D` words. Every pink fill follows that one token, so none can drift from the main button: `--select` is `var(--indigo)`, `--on-select` is `var(--on-accent)`, and the kit's and the setter's fills press to `--select-press` (the pink with 12 % white). In code that is `.vekt-glass-fill` (`FillButton` in `settings/rows.tsx`; `GLASS_FILL_PILL` and `GLASS_FILL_TAP` on the spray screens) and, on the setter side, `.setter-fill` (`--setter-fill`). The older `.vekt-cta` is the same pink at a 44 px minimum, and presses to the same `--select-press`. One per screen. No glow; the setter's fill has a short dark shadow only. There is no accent colour choice in either Settings (the beta Momentum and Soft accents were removed 2026-12-22, and a choice a device saved before is cleared when the app loads), so the app is pink everywhere.
- The climb sheet's and a spray problem's **Log a send** is a 60 px tile in a row of two or three tiles, not the 48 px pill, but it is the sheet's main action and takes the same pink and ink (`.vekt-glass-fill`), logged or not (since 2026-12-22; it was the wall's colour before). The other tiles in the row are glass with wall-coloured icons.
- One written exception to the 48 px pink pill:
  - The **setting day board** (`setter/day`, approved on staging 2026-12-18; D19) keeps its own look. Its controls on the map are solid fills, not glass (the `[data-day-board] .vekt-glass` override in `setter/day/day.css`); only the bar at the foot is glass. Its main button is 50 px, pink with near-black words, or solid grey when it is not the step to take. Its colours are named tokens in `styles/tokens.css`: `--day-pink` `#FF4FA3` (fixed, so it stays pink whatever `--indigo` is), `--on-pink` `#121214` (words on the pink), `--day-solid` `#26262A` and `--day-solid-pressed` `#36363B` (the solid fill), `--day-ink` `#F2F2F3` (words on the solid), `--taken` `#FF5A4F` (a section someone else has) and `--day-halo` (the dark halo under words on the map). Whether 48 px and aubergine words apply here too is the owner's call.
- Wall colour (`--wall-accent-turquoise`, `-sky`, `-pearl`, via `design/wallAccent.ts`) goes on ticks, checkmarks, stars, the grabber and icons only. Never on a rim, a fill behind words, a heading or a chart.
- Hold colours show only on `GradeChip` (`design/sheetKit.tsx`), the climb marks on the map, and the dot of the quick log (`map/hold/LogDock.tsx`; owner, 2026-12-19).
- Red `--red` is for rivals and errors.

**Type**
- Family: Bricolage Grotesque, normal width, everywhere (`--font-sans`). Numbers are tabular. The website and the apps bundle the font (`@fontsource-variable/bricolage-grotesque`, imported in `native/fonts.ts`); nothing loads it from Google Fonts, so first paint never waits on another site.
- Scale: `.type-title` 22 / 800 (28 until 2026-12-20, so a title fits beside its buttons), `.type-number` 44 / 800 (big numbers on You), `.type-body` 16 / 400, `.type-label` 13 / 600, `.type-caption` 12 / 400. Row text is 15 and 17 for stat values.
- Titles and big numbers are 800. Everything else is 400 to 600.
- Words on buttons, tabs and selects are 500, set once in `glass.css`. A button that is a heading (`font-[800]`) keeps its weight.
- No uppercase eyebrows, no spaced mono labels.

**Glass**
- Glass is for controls: buttons, round icon buttons, chips, tabs, tiles (`GlassButton`, `Glass`, `GlassTile`, `SheetHeadButton`, `GlassMenu`). Not for page backgrounds and not for cards.
- Body is clear: `--gk-fill` white 0.03, `--gk-blur` blur 30 / saturate 300% / brightness 0.94 over the map, so it takes on the colour behind it. No grey gradient, no inner shadow, no coloured edge.
- The specular rim is a 1 px gradient ring (`--gk-edge`), bright at the top left and bottom right. A picked chip is plain white with no rim; on the setter side a picked chip or tab is pink (`--setter-accent`, owner 2026-12-16). A picked segment is pink `--select` with aubergine `--on-select` words, on both sides (setter since 2026-12-16; everywhere since 2026-12-22, D30).
- Press: the glass tips about 5 degrees toward the finger, scales to 0.97 and lights up under the finger (`design/tilt.ts`, `--gk-finger`). On release it springs back past flat (`--tilt-ease`, `--tilt-ms` 400 ms). Held 350 ms it stands up, grows to 1.14 and opens its menu. A light haptic goes with the press. Reduced motion: no lean or scale; the light stays.
- Flat glass (owner 2026-12-20: glass only where it is standard): the full glass above is only on the layer floating over the content (`data-glass-layer`: the map's buttons and dock, the setter's tab bar, the buttons over a wall). Anywhere else, inside a sheet or menu (`.vekt-glass-sheet`, `.vekt-glass-menu`) and on setter pages (`.setter-flat`), a glass control is a plain fill: white 0.1 (0.18 pressed), no blur, no rim, no lift shadow.
- Sheets (`GlassSheet`): fill `rgb(30 30 35 / 0.985)` (was 0.66 until 2026-12-16, then 0.9), blur 40, saturate 220%. Menus: `--gk-menu-*`.

**Buttons**
- Three steps: main action 48 px (16 px text), ordinary button 44 px, chip 40 px. A way to another list is words and a chevron, no capsule.
- The main action is the 48 px pink fill, as wide as its words unless the screen makes it full width. It never stacks above a second button: Save sits beside Cancel.
- Shapes: round (44 px, icon only) or pill (`rounded-full`, text). No other radius on a button. No cut corners.
- The filled action is `.vekt-glass-fill` / `.vekt-cta` shape. Everything else is glass. The exceptions are written under Colours.
- A screen that draws its own button is a bug. Use the kit.

**Sheets and rows**
- Sheets follow Apple Maps: grabber, title with one quiet subtitle, one filled action, plain rows, three heights (`small`, `half`, `full`).
- Content is `SheetRows` and `SheetRow` (50 px, 60 px with a second line): title, quiet value, chevron or check. A pick list is one row per choice, with `checked`.
- No walls of pills, no cards inside cards, no halftone band. Tags stay as chips, in a `ChipRow`, only when there are a handful.
- Menus: check on the left for the active item, label, quiet detail, Remix icon at the end, hairlines between rows.
- Rows with more than two lines keep their own layout but take the kit's paddings.

**One of each** (D30, 2026-12-22)
- One text field: `fieldInput` in `design/field.ts` (48 px, radius 14, white 0.07, 17 px words, a white ring on focus), with `fieldLabel` over it; a note box adds `h-auto`. Settings, the climb sheet, the spray sheets and the setter forms all use it.
- One segmented control: `design/Segmented.tsx`, a glass track of 44 px segments; the picked one is pink and the pink slides between segments on `HOUSE_CURVE`. The setter's form kit draws its version from the same pieces.
- One section head: 17 / 600 (`sectionTitle` in `setter/fields.tsx`; 20 / 800 until 2026-12-22).
- A page title sits at the left beside Back, in `.type-title`, once (the spray screens since 2026-12-22).
- One Try again: an ordinary 44 px glass pill as wide as its words, under the line that says what failed (`design/TryAgain.tsx`), on the map, the inbox, You and the feed.
- One confirm: `design/confirm.tsx` (D16). A question line over two 50 px glass tiles, Yes first. The answer that takes something away is red, `--ink-vermilion-text`, the same red as the climb sheet's delete; otherwise Yes is the pink fill; with one answer it is one wide tile. `ask()` answers with a promise and can be called from anywhere; the one `ConfirmHost`, drawn by the app shell for climber and setter alike, shows it over everything, and focus goes back to the control that asked when it closes. No browser confirm or alert boxes. The setting day board's own question bar stays as it is.

**Icons**
- Remix Line only (`design/remixIcons.tsx`, `RemixIcon`). Remix Fill only for the active tab. Game marks stay `VektGlyph`. No emoji, no other icon set, no hand-drawn SVG panels.

**Motion**
- Press: 60 ms in (`--press-ms`). Fades 200 ms (`--fade-ms`). Things that arrive 300 ms (`--move-ms`).
- Instant and smooth (owner 2026-12-19, on an iPhone: "I really want just like everything to feel like instant, really snappy, no like slow transitions at all… if it looks like there's like low frame rate or something, I don't like that. I want it to feel smooth."). This replaces "calm, not snappy" (2026-12-16). Nothing waits before it moves. The landing is soft: shown four speeds the same day, the owner picked Softer ("softest feels the most natural", "soft but smooth and responsive").
- Landing: the house spring, `--spring` (k 350, c 34, about 340 ms, no visible overshoot); in GSAP, `springEase` in `design/spring.ts`. It was k 200, c 26 (450 ms) from 2026-12-16 to 2026-12-19, and k 1000, c 42 (290 ms, 6% bounce) before that.
- Smooth means the page is not drawing it: sheets, menus, the zone card and the map behind them move by `transform` and `opacity` only, each handed to the browser as one animation (`usePaint`, `playFrames` in `design/interruptible.ts`), so a busy page can't make them skip. Never animate left, top, width or height on these, and never mount something heavy while a sheet slides (`useSheetLanded`). A motion element that moves on its own takes `HOUSE_CURVE` or `POP_CURVE` (`design/curves.ts`), not `type: 'spring'`: iPhones before iOS 27.3 play motion's springs on the page itself.
- Map camera (2026-12-16, owner: tapping "snap zooms out extremely far away… I can't read what's happening"): every move it makes for you (a wall, a zone, a name, recentre) glides eased in and out, no overshoot, 0.55 to 0.8 s by distance (`glideSeconds`, `GLIDE_EASE` in `map/camera.ts`). It never jumps, and it never zooms out past what you tapped. A change of the map's size keeps the view; only opening the map or another gym fits the whole floor. The one written exception to that 0.55 to 0.8 s glide is the swoop (owner, tuned 2026-12-20; D32): a move that also turns the map (turning to see a wall from the other side, and Home with a turn) takes 0.75 + 0.5 × turn/π s, so 0.75 s with no turn and 1.25 s for a half turn, on `sine.inOut` (`swoopTo` in `map/GymMap.tsx`).
- Never make the user wait (owner 2026-12-16: "If they close a menu while it's still opening, reverse the animation instantly from where it is. Don't finish opening before closing."). Every open, close, sheet height and expand can be sent somewhere else mid-flight and turns round from where it is, heading back at once (a finger's release keeps its speed): one spring each way, never an exit tween (`springTo`, `usePresenceSpring` in `design/interruptible.ts`). Something closing takes no taps or keys, so the next tap reaches what is under it. Plan: `docs/plan/apple-motion-rules.md`.
- Momentum (owner 2026-12-16: "A fast flick goes further than a slow drag. The release velocity counts, not just where the thumb lifted."). Drags measure the finger's speed as it lifts (its last 100 ms; none if it rested 40 ms), carry it into the spring, and pick the sheet height nearest to where that speed would glide (Apple's projection at iOS's scroll rate, 0.998 per ms). A pan let go while moving glides on from exactly the finger's speed and slows at 0.996 per ms (`design/release.ts`). A flick down past a sheet's smallest height closes it. The petal flick (2026-12-17): a quick flick that lifts before reaching a petal (inside the 40 px cancel ring, at least 0.8 px per ms, aimed within 25° of one) logs that petal; a finger on a petal keeps it, and a slow or stopped finger near the climb still cancels. The log (owner pick 2026-12-19: "B, the dock"): after a quick log the dock itself says it, Map layers stretching into "Sent V4" and You turning into Undo, and then turns back; a flick down puts it away and keeps the send.
- Depth (owner 2026-12-16: "Menus float above the content, not inside it. The bigger the surface, the deeper the shadow. Everything behind is dimmed and pushed back slightly."). Shadows by size: `--elev-1` controls, `--elev-2` menus and cards, `--elev-3` sheets. While a menu or card is up the map is scaled to 0.975 and dimmed 22%; a sheet does the same by its height, nothing at its smallest, 0.95 and 45% at full, and nothing beside a desktop side panel, so the map under a low sheet stays usable (`design/depth.ts`). Reduced motion keeps the dim and drops the scale. The petal menu floats over an open sheet and dims it, with no push-back (the grade core stays on the held chip) (2026-12-17).
- Glass release: `--tilt-ease`, 400 ms (700 ms until 2026-12-19). Filled action and chips: 0.97 scale on press.
- Framer (`motion`): a motion element that moves on its own takes one of two named curves in `design/curves.ts`: `HOUSE_CURVE` (the house spring as a 340 ms curve, no bounce) or `POP_CURVE` (300 ms, goes past its size and settles). No bounce outside what the owner picked (2026-12-22). `POP_CURVE` is used in two places only: the send gauge's level number and level-up tag (`log/SendGauge.tsx`), the one reward moment, and Welcome's button letting go (`screens/Welcome.tsx`, the look the owner picked). One other motion goes past its end on purpose: the glass release (`--tilt-ease`, under Press, owner-picked 2026-12-15/19) rocks past flat. The climb sheet's and a spray problem's Log tile word and the Take page's stars grow on `HOUSE_CURVE`, and the setting day's lens rises on the house spring (`setter/day/lens/LensRow.tsx`); all four used to overshoot (until 2026-12-22), and so did the old tab bar's icon (`vekt-tab-pop`, now a plain grow on `--spring`). Left as they are, since they are not a curve going past its end: the map chip's one pulse as it turns to sent (`vekt-chip-sent`, 1 to 1.14 and back) and the lens's sideways follow of the finger (1100 / 50, a few percent past where the finger stops). No `cubic-bezier` in the app's CSS goes past its end: since 2026-12-22 the map's focus mark (`vekt-focus-pop`, now a plain grow with no 1.12 step) and the game glyphs' hover moves (`.vp-*`) run on `--spring`; the glyph moves' own keyframes still swing a little either side, which is the move itself. The old bouncing press spring (520 / 17) and its partner went on 2026-12-22 (D31): the zone tabs, the setting day board and the feed's tuck line take `HOUSE_CURVE`, and the old setter map board's `vekt-pop` and `vekt-flip` run on `--spring`. The refusal shake (`vekt-shake`) is the one deliberate wobble. Pages pushed inside a sheet use `SHEET_PAGE_SPRING` (`HOUSE_CURVE`) and sheets move on the same numbers as the house spring (350 / 34, about 340 ms, no bounce; 200 / 26, about 450 ms, until 2026-12-19). Menus and the zone card: 525 / 42, grown from their control by scale. Fades out use `--ease-out`; sheets, glass menus and the zone card close on the same spring that opened them (2026-12-16).
- Reduced motion turns off lean, scale and slides.

**Charts**
- Still open. The setter charts (`SpreadChart`, `GymCurve`, `overview/StatsCharts`) and You's 8-week bars are drawn separately. The intended rule, from the core plan: one style, set and needed bars at the same spacing, labels in `--fg`, one accent bar at most, no wall colour. Check against it, but do not call a chart wrong until the style is fixed.

### Checklist

Answer yes or no for each screen, at 390 px wide. Any "no" is a bug to fix or a reason to change this section.

1. Is the page `--bg` and every surface `--tile`, with no other background colour?
2. Is all text `--fg` or `--fg-muted`, in Bricolage Grotesque?
3. Are only titles and big numbers at 800, and button words at 500?
4. Is there at most one pink main action (`--indigo` `#FF4FA3`, aubergine words, 48 px), with no glow? (Exception, under Colours: the setting day board. The climb sheet's Log a send tile is 60 px but the same pink.)
5. Does wall colour appear only on ticks, stars, checks, the grabber and icons?
6. Is every button, chip, tab and icon button from the kit (`GlassButton`, `GlassTile`, `.vekt-cta`, `SheetHeadButton`), not drawn on the screen?
7. Are button heights 48 (main), 44 (ordinary) or 40 (chip), and shapes round or pill only? (The setting day board's 50 px main button and the confirm's 50 px tiles are written exceptions.)
8. Does glass sit on controls only, and is it a plain fill (white 0.1, no blur, no rim, no lift) inside sheets, menus and setter pages?
9. Does each control tip toward the finger on press and spring back, and does reduced motion drop the lean?
10. Are lists `SheetRows`, with no wall of pills and no card inside a card?
11. Are all icons Remix Line, with Fill only on the active tab, and no emoji?
12. Do the animations use `--spring`, `--tilt-ease`, `HOUSE_CURVE` or `POP_CURVE`, the camera glide or swoop, or the release glide (`design/release.ts`), and no new curve?
13. Can every menu, card and sheet be closed while it opens and reopened while it closes, turning round where it is? Does a flick land further than a slow drag? Is the map dimmed and pushed back behind a menu or a high sheet?

## The formula

VEKT is a gamified social territory game for bouldering gyms. **Strava's structure and social proof, KAYA Climb's gym-speed logging and hold/grade clarity, Duolingo's leagues, quests, and celebrations — VEKT's game.** From Duolingo take the mechanics, not the presentation: see "Game feel" (2026-12-03).

For every screen:
1. Follow the proven anatomy from Strava, KAYA, or Duolingo rather than inventing generic card grids.
2. Keep each screen uncluttered with distinct functional structure (no identical bento boxes repeated across tabs).
3. *Superseded 2026-12-14 for the climber app: accent and light mode, see "2026-12-14: map-first climber app".* Look like Strava (owner, 2026-12-06): a plain white or near-black page, one indigo accent only on what's yours, active or selected, thin outline icons, semibold-at-most type, plain rows with hairlines. Spec: `docs/superpowers/specs/2026-12-06-strava-pass-design.md`. The climbing touch is real hold-colour dots and small division crests, nothing more.
4. Keep icons in one set: Remix **Line** for UI and tabs, the active tab's icon swapping to Remix Fill in the accent (owner, 2026-12-06). Game glyphs only where the game needs them. Zero system emojis.

| VEKT screen | Primary inspiration | Exact structural bones |
|---|---|---|
| Map (home) | **KAYA Gym Map** + **Strava Maps** | *Superseded 2026-12-14 for the climber app: the HUD rows, Key and Fit stack and the Crew / Individual switch give way to the glass controls and Map layers menu, see "2026-12-14: map-first climber app".* Full-bleed live isometric halftone gym map under the title bar. The HUD is two rows at most (~96 px): the Crew / Individual switch with a one-line 13 px muted status beside it, then the `TierSelector` pills (Individual) or the crew legend on one scrolling line (Crew). Key, Fit and Sections are a bottom-right stack of 44 px round icon buttons; the Key card opens to their left and holds the Individual climber list; Fit also turns the map back to its opening angle (no north arrow). On a phone the HUD steps aside while a wall or the sections sheet is open. Tapping a wall or zone highlights it and slides open the sheet without leaving the map. (owner, 2026-11-28, via the mobile UI plan) |
| Wall sheet & log | **KAYA Climb List** + **Strava Segment** + **Duolingo CTA** | *Superseded 2026-12-14 for the sheet's structure (grabber, title, one filled action, plain rows, three heights) and the indigo `.vekt-cta`; the climb rows stay.* Header (wall name, set date once) + territory race line + Strava Segment duel bar (`yours` vs `rivals`), followed by KAYA climb rows: the grade in a small squircle filled with the hold colour (black or white text, whichever reads), then the place on the wall ("Arch · 3rd from left"), › to the climb page, and fast **Log / Sent / Flash** chips; 48 px rows, a second line only for Project, tries, beta or Sent (owner, 2026-12-10). Tap-to-highlight stays. Footer primary `Log N` button is the indigo pill `.vekt-cta`. Optional details/FA naming appear *after* logging, never as a blocking form. |
| Tick moment | **Duolingo Lesson Complete** | Full-screen payoff that leads with what the send did to the wall, then XP, level and Divisions rank, stated as facts (owner, 2026-12-03; `docs/superpowers/specs/2026-12-03-log-and-payoff-design.md`). |
| Divisions | **Duolingo Leagues** + **Strava segment leaderboard** | Header: small crest, "Bronze League", gym and end day; label-over-number stats (rank, XP, days left); one goal line with a thin accent bar ("40 XP to Silver"); This week / Last week underline tabs; plain ranked rows with avatar, grade, XP; an accent "Top N move up" line and a red drop line; your row tinted and pinned. No floor-picker strip or material card (owner, 2026-12-06). Dropping the 3D stack on phones and the all-nine sheet are Claude's calls in the Strava pass spec. |
| Feed (replaces the Crew tab, owner 2026-12-04) | **Strava Home feed** + **Strava activity page** | Following / Crew / This gym underline tabs. One post per gym session: avatar, name, "Gym · time", a title ("Took A and B" or "Sunday session"), Sends / Hardest / Flashes label over number, the wall drawing in the climber's ink, hold-dot grades, then a social line and a Respect / Comment / Share row. Cards sit between 8 px bands, no boxes. Tapping a post opens the session page (`/session/$id`): stats incl. time at the gym, the climbs list, respect, comments with report and block, share. Crew roster, invite and Leave live in Settings. Spec `docs/superpowers/specs/2026-12-06-sessions-feed-design.md` (2026-12-06). |
| Profile (You) | **Strava You Tab** + **KAYA Logbook** + **VEKT Helix** | *Superseded 2026-12-14: three large numbers, an 8-week bar chart and the helix, then plain rows, see the map-first section.* Athlete summary + dark **Division Vault** (`DivisionIdentity`), centerpieces the 3D **Mastery Helix** (`Terrain / Holds / Movement` mix), followed by `FA names`, `Set banners`, and `History` rows. |
| Nav rail / dock | **Strava TabBar** + **KAYA gym tab** | *Superseded 2026-12-14 for the climber app: the tab bar is retired; You, Map layers and the gym switcher are glass controls on the map. The tab bar stays until build step 13 of `docs/plan/map-first-build-order.md`.* Icon over small label: `Map`, `Gym`, `Log`, `Feed`, `You` (owner, 2026-12-10: "connect all the pages"). Gym is the selected gym's page (spray walls, news, new climbs, classics). Divisions opens from You's division row on game-on gyms. You carries Sessions, Projects and Lists rows under the name and a Settings gear in its header. Bottom bar on phones, left rail from `lg`. |

If a proven pattern clashes with a rule below, the proven pattern wins and `DESIGN.md` gets updated.

## Tokens & Surfaces (2026-11-26)

- **Type (owner, 2026-12-13):** `Bricolage Grotesque` (tabular numerals on all scores, grades, and counts). It replaces Chivo, which the owner said "feels like an AI standard font"; picked from sixteen mocked on real screens (`docs/prototypes/setter-glass/` on `claude/glass-baseline-setter`).
- **Type weights (owner, 2026-12-14):** titles and big numbers are weight 800 (a climb sheet's title, the large numbers on You); wall names, counts, labels, rows and body stay as they were, normal width, no condensed cut. Picked from a three-way sample (`docs/prototypes/map-port-2026-12-14/type-three-ways.jpg`, version B).
- **Type (2026-12-06):** *Superseded 2026-12-14 for titles and big numbers, see the line above.* 400, 500 and 600 only (200 for the VEKT word on the welcome poster, which has a 14 px 3D side fading from pink `#E0559F` to plum `#5A0F44`, picked by the owner 2026-12-18); no black weights. Title 17, heading 22, body 15, meta 13.
- **Primary Palette (2026-12-06):** *Superseded 2026-12-14 for the climber app: dark only, and the accent follows the wall, see "2026-12-14: map-first climber app". The setter side kept indigo until 2026-12-17, when the main action and the setter accent turned pink; see Core look.* The page is white `#FFFFFF` in Light and near-black `#121214` in Dark (see "Light and dark modes" below). Yours `#6F00FF` (`--indigo` / `--cobalt` aliases) is the one accent, Rivals `#F15060` (`--red` / `--vermilion`) stays for rivals. Paper `#F4F3EE` is only an art colour and the hold-pin ring.
- **Controls (2026-12-06):** *Superseded 2026-12-14 for the climber app: liquid glass controls and the press behaviour in the map-first section. The primary button is pink and 48 px since; see Core look.* The tab bar's Log is a plain outline icon, like Strava's Record (owner). The primary button is an indigo pill, 44–48 px, that scales to 0.97 on press and springs back (owner, 2026-12-06: "Round pill"); secondary is a hairline pill or accent text. Cut-corner shapes are retired.
- **Map Texture:** The isometric gym map (`IsoWall` / `Dither`) is the signature printed-halftone surface (`rgba` ink dot stipples over indigo/red wall faces).
- **Plain walls (owner, 2026-12-11; coloured 2026-12-12):** With the game off, the map has no halftone, floor dots, grid, floor lines, dashed outlines or paper grain ("look AI-generated and boring"). Walls are painted like the real ones, in colours picked pixel by pixel from the owner's photos (`docs/reference/sst-wall-colours`, values in `apps/web/src/map/wallColours.ts`): each wall in its own colour as the main one, with white and grey as secondaries ("White and gray are secondaries"): triangles and slanted panels set on thirds, about a third of each face. Silver Street: Hummingbird and Wave Wall blue; Comp Wall, Geo and Arch green; Pearl all white, no shapes. A gym with no colourway is white and grey. The fallback the owner named, if the shapes stop reading well, is one whole colour per wall. He calls this outline map a placeholder for real 3D renders of each gym. Each zone sits on a flat light pad with its name. The setter gym map paints its walls the same way (owner, 2026-12-12); a picked wall there stays indigo. The halftone above is for game-on gyms only. *Superseded 2026-12-14: the infrared halftone is the Popularity layer, a toggle that is off by default; see the map-first section.*
- **Climbs on the map (owner, 2026-11-28):** Walls carry no climb marks by default: no dots, chips, edge lines or coloured tops. Tapping a wall lifts it (its shadow drops, its top stays its own colour: no yellow cap) and pops a tile above it, built like the `IndividualKey` card (paper, hairline, `rounded-xl`, small shadow, 12.5px rows), with the wall name, the climb count, and its climbs grouped by hold colour ("● Purple 5"). The tile flips below the wall when there's no room above. On a phone the map's controls (view switch, status line, key) step aside while a wall is open, so the strip above the sheet holds the lifted wall and its tile; an SE-size phone has too little strip and keeps the sheet's list only. Mock: `art/spikes/climb-markers.html`. Tried and dropped: per-climb dots, tape on the face, colour on the top lip or base, little hold shapes, and per-wall chips at rest.
- **Map taps, zones and focus (owner, 2026-12-11):** *Superseded 2026-12-14 for dashed zone outlines and for climbs at gym zoom: zone edges in wall colours with counts, and one row of climbs when zoomed in; see the map-first section. Tap and Back behaviour stays.* Superseding the "no climb marks" note above for close-in zoom: each grade chip sits on its wall's face, spaced evenly in Plastic's left-to-right order, and is tappable (it opens the wall with that climb picked). The tapped climb grows and the rest of the map fades back; tapping off, Back or Escape lets go. Zones have dashed outlines on the floor and a name pill when zoomed out; tapping the name zooms to the zone. The tab bar's Log opens its own list (zone chips, then walls with their grades), not the map. The owner's bar: tapping and navigating should feel natural, so the moves people make without thinking (Back, Escape, tap off, tap a name) all work.

## Light and dark modes (owner, 2026-11-29; colours rewritten 2026-12-06)

*Superseded 2026-12-14: dark mode only, light mode is scrapped; see "2026-12-14: map-first climber app". Done: build step 12 removed light mode from the code on 2026-12-14 (`html` keeps a fixed `data-theme="dark"` that nothing reads, and an old saved `vekt.theme` is ignored). Kept below as history.*

Two modes: Light (white) and Dark (neutral near-black). The periwinkle and aubergine canvases were retired in the Strava pass on 2026-12-06. Mode mechanics: `docs/superpowers/specs/2026-11-29-light-dark-modes-design.md`. Colours: `docs/superpowers/specs/2026-12-06-strava-pass-design.md`.

- **System is the default.** You → Settings has a System / Light / Dark choice, saved on this device only. It is applied before first paint, so there's no white flash.
- **Paper `#F4F3EE` stays only as an art colour and the hold-pin ring.**
- **The TV is always dark.**
- **The indigo button stays indigo with white text in both modes.** Red and the eight inks don't change with the mode; indigo is a touch lighter in dark (`#7C1FFF`) so it reads on near-black, and the dark progress bar uses `#B38BFF` to pass 3:1 on its track.
- **The accent is rationed:** active tab, selected state, your own row and numbers, progress, the primary button. Never headings, borders or decoration.

| Token | Light | Dark |
|---|---|---|
| `--bg` (page) | `#FFFFFF` | `#121214` |
| `--tile` (sections, sheets, the 8 px band) | `#F2F2F4` | `#1C1C1F` |
| `--fg` | `#16141C` | `#F2F2F3` |
| `--fg-muted` | `#6B6875` | `#9A99A1` |
| `--hair` | `#E4E3E8` | `#2A2A2E` |
| Indigo fill | `#6F00FF` | `#7C1FFF` |
| Yours as text | `#5A00D1` | `#B38BFF` |
| Rivals as text | `#B0182E` | `#FF6B7B` |

Every text and icon pair passes 4.5:1, and every non-text mark passes 3:1, in both modes.

## Game feel (owner, 2026-12-03)

The owner wants a game with a clean look: "I don't want it to feel super arcadey", not "too playful" or "cheesy", and without a "childish Duolingo feel". Claude proposed these seven points and the owner agreed to them.

- **Numbers and names are the hero, not illustrations.** "You took Arch 2 from Lena" in strong type does more than a cartoon trophy.
- **Copy states facts.** No "Amazing!" or "You're on fire!". The fact is the reward.
- **Motion is short and physical.** One quick, crisp move when a piece changes ink. No bounce, wobble or confetti.
- **Few celebrations.** Only three things get a full-screen moment: a new grade, taking a whole wall, and promotion. Everything else is one line on the after-logging screen.
- **Colour is rationed.** The inks appear on the map and on what a climber holds. The rest of the app stays quiet.
- **Unlocks feel like gear, not stickers.** Finishes and materials, in the spirit of the crest-cut division card, not badges with faces.
- **No mascot.** Sound only on a send and a capture, in the builds with the Territory game (above); nowhere else.

## How surfaces and effects get built (owner, 2026-12-13)

The owner's rule, in their words: "Do not draw UI panels, lighting effects, or complex textures as raw inline SVGs. Use HTML/CSS multi-layered surfaces, CSS backdrop-filter, WebGL/Canvas shaders, or Framer Motion spring primitives." Hand-generated SVG panels kept coming out as "very clearly kind of like basic templates".

- **Start from a reference, not a blank file.** Before building a panel, menu, glow, glass or texture, find a working example (a shipped app, a component library, a shader) and name it in the PR. If nothing fits, say so and ask; don't hand-draw a stand-in.
- **Panels and menus** are HTML and CSS: layered surfaces, `backdrop-filter`, shadows, borders.
- **Motion** uses the `motion` package's springs (already in `apps/web`), or `gsap` for timelines.
- **Lighting, refraction and textures** are shaders through `three` / `@react-three/fiber` (already in `apps/web`), or real image files.
- **Still SVG (Claude's reading, the owner can veto):** icons from the Remix set, and the map's walls and climb dots, which are drawn from gym data.

## Keep out

- Identical repetitive SaaS bento card stacks (`rounded-3xl` boxes repeated across every section).
- System emojis anywhere in UI chrome (`👊`, `⚡`, `🔥`, `⚠`).
- `//` separators and spaced uppercase monospace section headers (`01 // ...`).
- Blocking modal forms before logging a climb.
- Multiple mismatched icon libraries (Remix Line everywhere, Fill only on the active tab; 2026-12-06).
- Tinted page colours, page patterns, cut-corner shapes, material cards as page chrome (the wood league card), black-weight type, uppercase eyebrows and giant headline numbers (2026-12-06; *superseded 2026-12-14 for You, which wants large numerals*). Whether unlock moments keep a finish is still open.

## Agent Coordination

- A concurrent Claude agent may be actively modifying `Profile.tsx`, `MasteryProto.tsx`, `profile/helix/*`, `Stack.tsx`, `Board.tsx`, `Planes.tsx`, `WeekResult.tsx`, and `DivisionCrest.tsx`.
- See `docs/DESIGN_HANDOFF.md` for what structural bones are already wired in `apps/web/src/` and the `data-*` / accessibility contracts to preserve.
