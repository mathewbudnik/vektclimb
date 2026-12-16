# Core look consistency pass, 2026-12-16

Each main screen at 390 px against the 12-item checklist in `DESIGN.md` ("Core look (2026-12-15)"). Mocked APIs, one look per screen, screenshots in the session scratchpad (`shots/cp/` before, `shots/after/` after). Checked by eye plus a code grep for hard-coded greys, uppercase labels, emoji and other icon sets.

Items: 1 page/surface colours, 2 text two levels + Bricolage, 3 weights, 4 one indigo action, 5 wall colour only on ticks/stars/checks/grabber/icons, 6 kit buttons, 7 heights and shapes, 8 glass on controls only, 9 press lean, 10 SheetRows lists, 11 Remix Line icons, 12 named motion curves. Table format: each row lists only the checklist items that failed, and every item not listed is a pass (1 to 8, 10, 11). Items 9 and 12 (press lean, motion curves) cannot be judged from a still and were NOT checked on any screen.

| Screen | Misses |
|---|---|
| Map, gym view | 5 ✗ zone count numbers are wall-coloured text (zone labels: owner call). Rest ✓ |
| Map, zoomed | 5 ✗ same. Grade pills carry hold colour on the map marks (allowed on marks). Rest ✓ |
| Climb sheet | 4/5 ✗ "Log a send" is a wall-colour (sky) fill behind words: the `.vekt-glass-fill` question below. 5 ✗ same. Rest ✓ |
| You sheet | 5 ✗ level bar and the current-week bar are turquoise (chart rule is open). 2 ✓. Large numerals as designed. |
| Settings | ✓ (section heads are sentence case, quiet) |
| Inbox | ✓ |
| Sessions | ✓ |
| Gym sheet | ✓ (mock returned an error state, rows and numerals look right) |
| Spray wall | ✓ but only the empty frame (no photo in the mock). Not a full judgement. |
| Onboarding poster | 4 ✗ two filled-looking buttons side by side ("I have an account" tinted indigo glass, "Get started" white). Title screen is an owner call. |
| Log bar after a flick | Skipped, see below |
| Setter Board (Gym page) | 4 ✓ "Plan a day" is the only filled action. The map did not load in the mock (404), so only the frame was judged. |
| Setter wall page | 4 ✓ one indigo ("Publish all"). 1 ✓. Stray greys before the fix (see fix 1). |
| Setter climb entry sheet | ✓ one indigo ("Done"). Stray greys before the fix. |
| Setter tab bar | ✓ |

## Clear-cut misses fixed

1. Stray greys as hard-coded text colours (`#6F6E76`, `#9A99A2`, `#A9A8B0`, `#B9B8C0`; about 160 uses in 60 files outside `lab/`, mostly setter, spray, feed, settings, climb sheet) became `text-fg-muted`. This is the "no third grey" rule. The four values were all near `--fg-muted` (#9A99A1) or darker/lighter by a step; they now match. Visible effect: chevrons and placeholders that were darker grey are now the one muted grey.
The sweep covered `text-[#...]` utilities only; `bg-`, `border-`, `fill` and `placeholder:` greys, and the `lab/` previews, are untouched. Before/after shots: `/private/tmp/claude-501/s/093841890009/scratchpad/shots/cp/` and `.../shots/after/` (settings 05, setter wall 12, setter entry 13, climb sheet 03).
2. Hard-coded `#F2F2F3` (the value of `--fg`) in `text-`, `bg-` and `ring-` classes became `text-fg`, `bg-fg`, `ring-fg`. No visual change; the tokens now drive it.
3. Not verified by screenshot (screens not captured: the legacy climb page and the send gauge): uppercase eyebrow labels removed: `LogSendSheet` field labels, the `ClimbScreen` crumb, and the "XP this send" / "Level" labels in `SendGauge`.

## Left for the owner

- Main action colour: the climber's `.vekt-glass-fill` ("Log a send") is turquoise or wall colour; the Core look says indigo.
- Onboarding poster: two competing filled buttons; title screen is an owner call.
- You sheet: the level bar and the 8-week chart use turquoise; chart style is still open.
- Map zone-count labels in wall colour: held with #139.
- `ClimbScreen` h2 climb name is uppercase (a title, not an eyebrow), and the "Level up" burst in `SendGauge` has cut corners and `uppercase`; both are celebration or heading styling that needs a call.
- Printed tag `cards.css` uses uppercase: it is print output, not screen UI, left alone.
- `#121214` is hard-coded as a background or text colour in about 30 places (`bg-[#121214]`, `text-[#121214]`); each needs a check that it means `--bg` and not an on-light-fill colour, so it was not swept.
- Setter fields draw their own chips and segmented control in `setter/fields.tsx` instead of the kit (checklist item 6); this is a rebuild, not a one-line fix.
- Items 9 and 12 (press lean, motion curves) were not tested here.

## Skipped screens

- Log bar after a flick: needs a pointer-drag on a hold mark with the radial flick; not reachable cheaply in a mocked page.
- Gym sheet and spray wall: reached, but the mock was thin (error state, empty photo), so judged only for frame and rows.
- Setter Board map and climb entry with real data: the mock covers one wall and two climbs.
