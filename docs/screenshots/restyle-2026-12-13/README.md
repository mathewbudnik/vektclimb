# Halftone and glass restyle, 2026-12-13

Branch `claude/restyle-finish`. Each sheet shows Indigo then Momentum orange across, light on top and dark below.
`-390` is a phone (390 x 844), `-1280` is desktop (1280 x 800). Taken in headless Chromium against the local dev servers at commit `846501bb` (retaken after the rank change), console clean. Soft was last loaded at `93f36902`, also clean.
Poster text contrast, measured from the rendered pixels at both widths in all three accents, light and dark: 5.08:1 or better.

| Sheet | What it shows |
|---|---|
| `welcome` | The poster a new signed-out visitor meets at the front door (empty browser storage, opened at `/`) |
| `onboarding` | The step "Get started" opens |
| `map` | The map signed in, with the local worker's own data (game on) |
| `map-plain`, `petal`, `bar` | A mocked game-off gym with two sends today, set up the way `e2e/petal-log.spec.ts` does: map at rest, hold menu open on Send, the bar after the send |
| `climb` | A climb's page |
| `gym`, `you`, `settings` | Those tabs with content |
| `feed` | The Feed tab as the local test climber sees it. That climber follows nobody, so this is the empty state too; Feed with session cards is not in the set |
| `feed-empty` | Feed before you follow anyone (the feed answer is emptied in the browser; the people are real rows from the local data) |

## Calls made (each can be vetoed)

1. **The poster shows once per device**, only at `/` with no query, signed out, with no gym remembered. Links to a climb, gym, session, TV or setter page are left alone.
2. **"Look at the map first"** is a third, quiet link on the poster. The mock-up drew two buttons; without the link a signed-out visitor could no longer reach the map without starting sign-up.
3. **The gym question waits for the poster.** A new visitor sees the poster, then the "Which gym do you climb at?" question on the map or as onboarding's first step, never both at once.
4. **Photos by screen**, from the photo README: `hand-crimp` on the poster, `hand-edge` on the Feed empty state, `gym-reach` on You, `hand-sloper` on the Gym page. The three spares are unused. No text sits on a header photo.
5. **Header photos are shorter than drawn** (180 to 220 px, not 300 to 440), because these pages have content under them. The page's title bar stays above the photo.
6. **In the two Momentum accents the photos are amber or orange, not indigo.** The same picture is greyed and multiplied onto a wash of the accent in CSS; no new images were made. Indigo is untouched.
7. **Poster button text is charcoal** on the white button in every accent (it was dark indigo).
8. **The map's bar keeps its 56 px** and loses its hairline; the gym name is a glass capsule on the left. The map still starts below the bar, so nothing passes under the capsules.
9. **The check-in line stays inside the gym capsule**, under the name, when the game is on.
10. **"Today · 2 sends"** counts sends from the weeks data the You tab already uses. It has no tries (that data has no per-day tries), shows only after the first send of the day, and opens today's session. Under 350 px wide it is hidden.
11. **The inbox bell is a round glass button** beside the capsule on the map; on other tabs it is unchanged.
12. **Capsules are phone-only.** Desktop keeps the centred title bar, with the Today line as plain text beside the bell.
13. **The round map buttons slide up 72 px** while the after-send bar shows (phones only); the bar itself is where the petal menu work put it.
14. **The climb page is unchanged.** The mock-up drew climb details as a glass sheet over the map, which is a different screen structure. Nothing on today's page floats over content, so there is no glass to add.
15. **Gym and Feed with content are unchanged** apart from the Gym photo; both are plain pages with no floating controls.
16. **Settings is unchanged** by this pass.
17. **The Log tab stays**, so the tab bar has five tabs, not the drawn four.

## Division ranks without colour (owner, 2026-12-13, later the same day)

"I think I want to remove the colors for the division ranks they don't fit the professional nature of the app".
Before and after: `ranks-you-390`, `ranks-sheet-390`, `ranks-board-390` (light and dark), `ranks-stack-1280` (the desktop Divisions page, where the stack of floors shows), and `ranks-crests-closeup` (the sheet's crests at twice size, after).

Calls made:

18. **Every rank's crest is drawn in the same four neutral tones,** dark on a light surface and light on a dark one, with the same shapes. No hue, and Alphane's prism gradient is gone. The outline is the page's ink (15:1 or more against the page).
19. **The desktop stack is neutral too:** every floor is the same grey slab, labels and leaders are in the page ink, and the per-rank sparkles and traces on the picked floor (Spectre, Jade, Terranova, Alphane) are removed.
20. **The rank colours stay as data** in `packages/shared/src/divisions.ts` and in `RANK_PALETTE`; nothing draws them now. Removing them would ripple into shared tests.
21. **The tones are fixed greys from the app's ink (#121214) towards white,** not CSS variables, because the slab maths mixes hex values and a plate with its own colour needs a fixed answer.

What to look at: at 28 px the four top crests (Spectre, Jade, Terranova, Alphane) are all winged shapes with a centre gem and are hard to tell apart by shape alone; see `ranks-crests-closeup`. Everywhere they are shown they sit beside the rank's name. No new mark was invented.

## Momentum mark (owner, 2026-12-13, later)

"trace the logo don't use the background it should just be the outline, make sure to cut out the triangles in the middle of the 'm'".
The amber JPEG is gone. `apps/web/public/brand/momentum-mark.svg` is the traced outline, drawn as a mask in the text colour: white on the poster, the page's ink on onboarding and Settings. The `welcome`, `onboarding` and `settings` sheets were retaken at the commit that made this change; the rest of the set is from `846501bb`.
On the poster the mark measures 5.5:1 or better against the lightest pixel behind it (both Momentum accents, light and dark, 390 px and desktop).

## Crest shading options (mock-ups only, nothing built)

Owner, 2026-12-13, after seeing the colourless crests: removing the colour was right, but the detail and shading now need work, "whether we make them halftone and apply some sort of unique gradient".
`crest-options-1-ABC.png` and `crest-options-2-DEF.png` show six treatments of the same nine shapes, at list size (28 px) and with the four top ranks larger, light and dark. They come from a throwaway page; `DivisionCrest.tsx` is unchanged.

## Not done

- The map does not run under the tab bar or the capsules. That needs the camera's free-area maths in `map/GymMap.tsx`.
- The send moment (`log/TickMoment.tsx`) has no photo. The mock-up drew one; it is a sheet of its own and was not in this pass.
- You has no glass settings button over the photo; the gear stays in the title bar.
- The comment box on a session page sticks to the bottom over content and is still a plain bar.

## Tests at that commit

- Typecheck clean; 3,282 unit tests pass.
- Full e2e, phone and desktop projects: 1,044 passed, 45 failed, 191 skipped. 41 of the 45 are on the 2026-12-12 list of tests that already failed on `main`. The other 4 were caused by this branch (check-in "the top bar keeps its height", onboarding "the gym step has a Close that goes to the map", each at both widths); both were fixed and those specs rerun green. The full suite was not rerun after that two-line fix.
