# Checkpoint 08: Calm wall labels

Only the labels changed. Wall colour and dither are as before.

Screenshots (mocked live data: held, contested, fading and pooled layers): `shots/08-labels-map-390x844.png`, `shots/08-labels-map-1920x1080.png`, `shots/08-labels-tv-1920x1080.png`, `shots/08-labels-selected-1920x1080.png`. Regenerate with `SHOTS=1 npx playwright test label-shots`.

## Before

- Every wall carried a long callout, `ZONE 12 // BASE 100% HELD // POOLED`.
- A pooled region repeated the same long string on each member wall.
- Labels and leader lines crossed each other and the walls; Portside/Zone 1-3/Starboard/Arch and Zones 6-12 were unreadable (see `shots/05-live-*`, `06-tv-*`, `07-sets-*`).

## After

- **Short tags everywhere.** Each wall shows a mono tag: the zone number (`21`) or two letters for named walls (`PO`, `ST`, `AR`), from `wallKey(name)`. Same on phone, desktop and TV (TV text is 16 px, the map is 12 px).
- **One label per pooled region.** A region standing in for several walls is tagged once, on its largest member, with the member range (`06-12`) or codes (`PO+ST`).
- **State marker, readable without colour.** Filled square: held. Square cut by a diagonal in two inks: contested. Hatched square: fading. No marker: neutral, fresh or stripped (the wall itself already shows those).
- **Full readout only with focus.** `NAME // TIER NN% HELD` (plus CONTESTED, FADING, POOLED) shows for the selected wall, on hover for mouse pointers, and in the wall sheet. If there is no room it falls back to the tag.
- **TV.** The map has tags only. The right column gets a `WALLS // TIER` list (marker, tag, name, state), contested first, then fading, then held, seven rows and a `+N MORE` line.
- **Collision-free layout** (`map/labels.ts`, `map/tags.ts`). Greedy, busiest wall first: try the anchor, then rings around it. Reject overlaps with other tags, the wall sheet, the selected wall's box, and (first pass) other walls' faces. A short leader appears only when a tag moved. The selected wall is never covered.
- **Accessibility.** Walls keep `role="button"` and now announce their state: `Arch, 12 BASE climbs, 90% held`, and `pooled with its region` where it applies.

## Tests

- `map/labels.test.ts`: real SST geometry at 390x844, 1920x1080 and the TV map column; no overlaps, every tag placed, selected wall uncovered, pooled region gives one label, focus label only for the selected wall.
- e2e `live.spec.ts`, `tv.spec.ts` now assert tags, glyphs, the single focus label and the TV list, instead of the old long strings.

## Known gaps

- No on-map legend for the three markers; the TV list and the sheet carry the words.
- At phone zoom the map still opens partly off screen, so a few tags sit at the edge (inherited).
