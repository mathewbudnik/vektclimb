# MAP flow: print style, territory, states — design

Status: draft for owner review, 2026-11-22. Builder check done; the owner settled ties and turning. Each part below was sketched and approved by the owner piece by piece in the brainstorm companion. The approved sketches are saved next to this doc in `map-flow/` (self-contained HTML; open in a browser, GSAP loads from cdnjs).

| Sketch | What it shows |
|---|---|
| `map-flow/1-wall-tapped.html` | Wall tapped: printed walls, quiet sheet, the race in one sentence (left phone, "A"). The grade-icon gallery on that page is on hold, ignore it. |
| `map-flow/2-log-send.html` | Logging a send and the map's reaction, on a scrubbable timeline |
| `map-flow/3-areas-gym.html` | Who holds each area and the gym; tap an area to glide in |
| `map-flow/4-states.html` | Loading, first day of the month, no connection |

This doc builds on `2026-11-22-map-floor-plan-design.md` (floor zones, hover) and the main spec `2026-11-22-vekt-design.md`. Where they disagree on MAP visuals, this doc wins (see "Supersedes").

## Intent

MAP is where territory lives: which walls you and your crew hold, what you can take next, and how a send changes the gym. The owner wants it to feel like VEKT's own art, from their poster references ("Swiss architectural + risograph kinetic wave applied to building DNA", the "Module" screen), not a generic app map. Colour lives in the solid walls as cobalt and vermilion halftone with crisp black edges. The motion after a log should feel fluid and finished. The whole thing feeds the later progression system (XP, levels, banners, rarity), so MAP actions must be the kind of events that system can count.

## Goals

1. **Printed walls.** Every wall is a solid extruded block whose faces print as halftone in its holder's ink, with black edges and a lighter tint of the same ink on its top.
2. **A real floor plan.** Plastic's pad outlines and building edges plus the light floor zones, in quiet grey.
3. **A map you can move.** Pan, zoom and turn to look at the gym from any side (east, west, south, and so on). The Arch and every other wall read correctly from every side.
4. **Wall tapped.** The camera eases to the wall; a quiet sheet says who holds it and what it takes to win it, in one sentence, and lists your tier's climbs.
5. **Logging a send.** One fluid, interruptible reaction on the map: the wall springs, your ink floods in, the climb's own hold colour prints a band on the wall, and a wave rolls out across the gym.
6. **Areas and the gym.** Show who holds each area and the gym this month, without putting colour on the floor.
7. **States.** Loading, first day of the month (nothing held) and no connection each have a designed state.

## Non-goals

- Per-gym 3D modelling (leans, glass, bowls). The Arch is the one hand-placed shape (see "The Arch"), and it is data, not code.
- The climb marker redesign and grade icons. Both stay placeholders: plain grade text (e.g. "V4") and the existing climb tick. The owner put both on hold.
- Player- or crew-chosen colours. This is an open idea (see Open items). This doc uses cobalt and vermilion.
- STACK, CREW, PROFILE and TV. A STACK colour pass is wanted later; it is not part of this doc.
- Crew replay (`apps/web/src/replay/`): in flight in another session. Don't change it.

## Anti-goals

- Anything that reads as generic AI UI. The owner named these tells: chips, boxed buttons and tabs, Archivo display type, `//` separators, monospace labels, crosshair registration marks, leader-line labels, pulse rings, progress bars, coloured status dots. Also generic sketch-page layouts.
- Ownership colour on the floor. The owner rejected floor overlays twice (blue and vermilion fills, then a dashed area outline). The floor stays grey.
- Colour that runs across walls. A wall's top must never show a different holder than its faces (the owner rejected tops coloured by area holder).
- Motion that drifts off the geometry or doesn't return to rest. Every layer of a wall moves as one, and every animation ends in the exact resting state.

## Supersedes (main spec §8)

- §8.2 type: **Hanken Grotesk** for display and body, no Archivo, no IBM Plex Mono labels. Grades are plain text in the body face.
- §8.3 step 4: no leader-line labels, crosshairs or coordinate readout. Wall and area names are plain sentence-case text.
- §8.1 "state by dither density" still holds, carried out as halftone screens in the walls, not as bars.
- The current `Status` panels in `Map.tsx` (mono codes "PLOTTING SST // ISO 30°", "SIGNAL LOST // RETRY", boxed RETRY button) are replaced by the states below.

## Approaches considered

**Visual direction**
1. *Print style, pushed (chosen).* Walls print in riso inks with halftone gradients and black edges; the sheet stays quiet so the map carries the colour.
2. *Guidebook topo:* wall unrolled flat with numbered lines. Rejected by the owner ("looks pretty bad").
3. *Tape and chalk.* Rejected as too generic.

**Showing who holds an area**
1. *Floor outline or fill per area.* Rejected: no colour on the floor.
2. *Wall tops in the area holder's ink.* Built, then rejected: colour bled across walls held by someone else.
3. *Area name in the holder's ink, plus the sheet (chosen).* Wall tops show the wall's own holder in a lighter tint.

**The Arch**
1. *Plastic's outline as-is.* Wrong: Plastic only draws one side, as a zero-width line.
2. *One solid strip or a deck.* Rejected: read as a stray wall.
3. *Two separate ribs, like an arch bridge with the road removed (chosen),* placed to the owner's sketch.

## Design

### Look

- **Surfaces.** Paper `#F4F3EE`, ink `#141414`, cobalt `#2B59C3`, vermilion `#E84A27`. A paper-grain texture (`docs/brand/print-lab/paper-grain.png`) lies over the screen in multiply at about 40%.
- **Halftone screens.** SVG `<pattern>` circles, one screen angle per ink: cobalt 15°, vermilion 75°, ink 45°. No runtime filters.
- **A printed wall face** is up to four layers, all clipped to the face:
  1. a thin, even halftone of the holder's ink;
  2. a dense halftone of the same ink, faded by a gradient mask (bottom-up on right-facing faces, left-to-right on left-facing ones), so each face shades from dense to light;
  3. only when the wall is contested, the other ink's dense layer in multiply, masked the opposite way, so the inks overprint;
  4. a 1 px black edge (non-scaling stroke).
- **Holder ink.** You or your crew: cobalt. Someone else: vermilion. Contested: both, overprinting. Open (nobody holds it in your tier): plain ink halftone, lighter (dense dot radius 0.85 instead of 1.25).
- **Wall tops.** A lighter halftone (dot radius 0.6) of the wall's own holder ink. Contested tops split both inks; open walls keep plain paper tops.
- **Floor.** Plastic's pad outlines and building edges as 0.6 px ink lines at 28% opacity, plus the light floor zones from the floor-plan doc, plus a very faint grid. No ownership colour.
- **Type.** Hanken Grotesk, sentence case, tabular numbers wherever counts change. Holder names and counts in the sheet are coloured in their ink; nothing else is coloured.

### Moving around the map

- **Pan** (one-finger drag, mouse drag), **zoom** (pinch, wheel, double-tap) and **turn** (two-finger twist; on desktop, a drag with a modifier key or on-screen turn controls).
- Turning changes the view angle. Walls, the Arch ribs, tops and floor lines are all re-projected and re-sorted for the new angle, so the gym reads correctly from any side. The existing iso engine already works this way: face visibility and draw order come from the projected geometry, not fixed per wall.
- [Decided by owner 2026-11-22] Turning is free while your fingers are down, re-projecting every frame (this is a requirement, not a later upgrade). On release it eases (≤300 ms, ease-in-out) to the nearest 45°. A compass mark on the map turns it back to the default view in one tap.
- Zoom is clamped between "whole gym fits" and roughly one wall filling the screen. Pan is clamped so the gym never leaves the screen.
- Reduced motion: no easing on release; the view snaps.

### The Arch

Plastic draws the Arch as a zero-width line on its south side only. VEKT draws it as two ribs between the Zone 1 hook and the shell, like an arch bridge with the road removed:

- **Placement.** Both ribs are traced from the owner's sketch, in plan coordinates (the 1000×600 snapshot frame):
  - south rib `[[780.5,112.5],[783.5,116.5],[823,111],[852,112],[900.5,122.5],[905,125]]`
  - north rib `[[776,96.5],[780,95.5],[808,98],[850,88.6],[896,85.8],[899.5,81.8]]`
  - The hook is `[[770,93],[778,101],[779,112],[783,115],[783,98],[772,89]]`. The shell is Plastic's shell outline minus its zero-width spur (start it at `[910,131]`).
- **Shape.** Each rib is a thin wall 4.8 units thick, built from straight slabs about 22 units long, so it matches the other walls. From the side it is a trapezoid: straight legs rise for the first and last 28% of its run, with a flat roof between. The underside rises from the floor to the wall height plus 2; the top rises from the wall height to the wall height plus 16.
- **Joins.** The first and last short piece of each rib sits inside the hook or the shell and is drawn before them, so the walls cover the seam. Rib ends meet the walls at full wall height, so the tops line up.
- **Data, not code.** Store the Arch as wall geometry in a per-gym override in config (hook, shell and the two rib lines), not as special-case code. The renderer only knows "block" and "rib" parts.
- **Climbs on the Arch** (for whenever climbs are drawn on the map): each Arch climb snaps to the nearest Arch part from its Plastic pin. Plastic shows a north row and a south row, so north-row climbs land on the north rib and south-row ones on the south rib, on the face toward the pin, half-way up. The sketch engine has this as `archPinAt(pin)`. Don't show these markers until the climb marker is designed.

### Floor outlines

- Plastic's grey outlines aren't vector data. They're baked into the gym's floor image (`assets.plastick.rocks/prod/gym_map/<id>.jpg`, 2000×1200), which maps exactly onto the 1000×600 snapshot frame at 2×.
- **Capture** (read-only, once per gym, at onboarding, like the zones):
  1. save the image;
  2. threshold the line pixels (luminance < 246);
  3. thin them to one pixel;
  4. walk each connected run into a chain;
  5. simplify (Ramer–Douglas–Peucker, ε 1.8 image px);
  6. halve the coordinates.
  SST gives 62 lines and 282 points.
- **Storage.** A per-gym `floor_lines_json` (array of polylines in frame coordinates), served in the gym payload as `gym.floorLines: Pt[][]`, empty when not captured.
- **Drawing.** These lines are drawn in the base layer before the zones and walls, and re-projected when the view turns.

### 1. Wall tapped

- The camera eases to the wall (ease-in-out, ≤500 ms). Other walls drop back in opacity; the tapped wall lifts slightly.
- The sheet (bottom sheet on phones, side panel on wide screens) shows:
  - the **wall name** large, with "Tier 2, this month" small on the right;
  - **one sentence on the race**, with holder names and counts in their inks. Example: "Ana holds it with 5 sends. You have 3; three more takes it, since a tie stays with Ana." The count comes from the tie rule (see Territory rules).
  - **one line on the area**, e.g. "Middle island: your crew holds 2 of 5 walls. This one would make 3."
  - **your tier's climbs**: grade as plain text plus the colour name ("V4 Red"), set date, and "Sent" or a "Log" action. Other tiers collapse to "8 more in other tiers".
- Tapping a climb lights its spot on the wall. The marker is a placeholder.
- No bars, discs, rings or dots in the sheet. The race shows on the wall itself: a contested wall prints in both inks.

### 2. Logging a send

- One GSAP timeline per log, built when the send is accepted. It can be interrupted: a new log jumps the running one to its end (`progress(1)`) before starting. Every wall layer (faces, tops, edges, band) sits inside the wall's lift group, so nothing drifts off the block.
- **Beats** (seconds from the press):

| Time | Beat |
|---|---|
| 0 | Press |
| 0.09 | The wall springs: squash (scaleX 1.04 / scaleY 0.86), stretch (0.97 / 1.12, up 12), then settle (origin at the wall's base). The camera pushes in ×1.14 over 0.2 s (power3.out), then eases back (power2.inOut). |
| 0.10 | **Climb band:** the climb's hold colour prints as a halftone band on the nearest visible face, rising up the face from 8% to 92% of its height. Band half-width is 7 units, or 10 if this send claimed the wall. |
| 0.18 | **Flood:** your ink's share on the wall rises (the dense layer's opacity goes to 0.35 + share × 0.65), and a flood screen sweeps up the faces. On a flip it stays; otherwise it ebbs back. |
| 0.26 | **Wave:** a ring rolls out across the floor from the wall: radius 330, or 760 on a flip, fading with distance. Other walls bob as the wave reaches them. The wave trails the climb's hold colour. |

- Cobalt and vermilion still mean ownership; the hold colour only marks which climb did it. The band stays on the wall after the reaction.
- Easing follows the audit-suite rules: ease-out for responses, ease-in-out for things already on screen moving. Animate only transform and opacity, plus SVG points for the band. Reduced motion: no spring, wave or camera push; the end state appears with a 150 ms cross-fade.
- The timeline must end in the exact resting render. Test this by jumping it to `progress(1)` and comparing against a fresh render.

### 3. Areas and the gym

- **Ladder.** Wall → area → gym season (monthly), per tier.
- **Areas** are the regions from main spec §5.4: clusters of adjacent walls by outline distance, with optional names and grouping set in config.
- **Labels.** Area names print on the map as plain text above each cluster, in the area holder's ink (cobalt, vermilion, or ink when open). The labels scale with zoom so they stay the same size on screen.
- **The gym sheet** (map with nothing selected):
  - the gym name, with "Tier 2, November" small on the right;
  - one sentence on the gym holder, e.g. "Ana's crew holds the gym with 11 walls to your crew's 8. Four more walls takes it. 8 days left.";
  - one row per area, giving the holder ("Your crew", "Ana's crew" or "Open") and the counts ("3 yours, 2 theirs, 2 open"). A tied area's row adds "Tied, so it stays with the crew that held it first".
- **Tapping an area row** (or an area label on the map):
  - the camera eases to fit the area (ease-in-out, 600 ms);
  - walls outside the area fade to 32%;
  - the sheet swaps: the old content leaves quickly (120 ms, 4 px up), and the new content enters with a stagger (rows 30 ms apart).
  - The area sheet shows "All areas" (back), the area name, one sentence ("Your crew holds it with 3 of 7 walls. Ana's crew has 2, and two are open."), then each wall with its holder in their ink, or "Open". A contested wall row adds its race, e.g. "Contested: Ana 5, you 3".

### 4. States

- **Loading.** The floor plan (outlines and zones) is static per gym, so it is cached and shows at once. Then:
  - walls rise onto the floor back to front (y −10 → 0, opacity 0 → 1, 420 ms, power3.out, 35 ms stagger);
  - their halftone ink fades in (300 ms, spread over 350 ms);
  - the sheet text follows (250 ms, 60 ms stagger).
  - No spinner, no placeholder bars. After 2 s, one line under the gym name: "Still loading the map".
- **First day of the month.** Every wall in your tier is open (plain ink). The sheet says: "December starts today, so every wall in Tier 2 is open. Send any V3 or V4 to take its wall." Below that, the walls with the most new climbs ("Zone 10, 4 new this week").
- **No connection.**
  - The last loaded map stays, with its walls at 45% opacity. The sheet says: "Can't reach VEKT. This is the map from 8:14 pm, so walls may have changed hands since." Below it, a plain underlined "Try again" (no box).
  - On success, the walls return to full strength and the sheet updates in place.
  - With no saved map at all, the floor plan shows on its own with the same line and the same Try again.
- **Gym with no walls synced yet.** Keep today's meaning, restyled to match: the floor plan if there is one, and "Walls appear here after the next sync from the gym's set data."

### Territory rules this doc relies on

- **Wall holder:** per main spec §5.3 (live score per player, per tier layer).
- [Call, owner-chosen 2026-11-22] **Area holder** and **gym holder** = the side holding the most walls (area: walls in that area; gym: walls in your tier this month). Counted by **crew**: a wall held by a member counts for their crew. A player without a crew counts as a crew of one.
- [Decided by owner 2026-11-22] **Ties stay with the holder** (whoever held it first) at all three levels: wall, area and gym. Taking anything needs one more than the holder. This **replaces** main spec §5.3's "Ties → most recent activity wins". The worker's scoring and its tests change in the first slice that touches scoring. A layer with no holder yet goes to whoever reached the top score first.
- **Gym season** is the calendar month in the gym's time zone. On the first day every wall is open.

### Data and scope calls (from the builder check)

- [Call] **Where the numbers come from.** The race sentence, area and gym counts, "N more takes it" and days left are computed by the worker and added to the gym/live payload, not guessed on the client. This needs per-player live scores on a wall layer (top two at least), per-crew wall counts per tier, the month end, and a `held_since` timestamp per holder (for hold-on-tie). So this is a web + worker + shared-schema change. Until the crew work lands, area and gym counts use crews of one (each player is their own side); the copy then says names, not "Ana's crew".
- [Call] **Areas are fixed per gym and tier-independent.** They are the geometry clusters from main spec §5.4 (outline distance threshold, optional config override), so every wall is in exactly one area in every tier. Thin-tier pooling is a separate scoring concern that happens to use the same clusters.
- [Call] **Pooled walls.** When a tier pools a wall into its region (§5.4), every wall in that region prints in the region holder's ink, and each counts as held by that holder for area and gym counts. The wall sheet says "Held as part of Middle island" and gives the region's race.
- [Call] **When the log reaction fires.** On local accept (optimistic, works offline per §7.2), using the client's current snapshot to predict share, claim and flip. When the server diff arrives and disagrees, the walls cross-fade (150 ms) to the true state; the reaction is not replayed. The hold colour comes from the climb record already on the client.
- [Call] **Ship order**, each step shippable on its own:
  1. print style and floor lines;
  2. camera (pan, zoom, turn);
  3. the Arch as config data;
  4. the wall-tapped sheet;
  5. the log reaction;
  6. areas and the gym;
  7. states.
- [Call] **SST floor lines are already captured** at `data/snapshots/sst-2026-11-22.floor.json` (62 lines), using the procedure above. The builder loads it; there's no need to fetch from Plastic again.
- [Call] **Turn controls.** On desktop: drag with Shift, or the arrow keys when the map has focus. The compass is a small plain north arrow in the map's top corner, with no box or chip; tapping it resets the view. Mask gradients are per-face bounding boxes, so they recompute with each re-projection and stay correct when the view turns.
- [Call] **Assets.** Self-host Hanken Grotesk (400, 500, 600) and copy `docs/brand/print-lab/paper-grain.png` into `apps/web/public/print/` (not `public/tex/`, which belongs to the other session's uncommitted work).

## Constraints

- Plastic is read-only. Never call Plastic's GraphQL. The floor image and zones are captured from the public map page and its image asset, once per gym.
- Don't call Kaya endpoints without the owner's go-ahead. Never bypass Kaya cert pinning.
- Commit only when the owner asks. Don't touch the other session's uncommitted crew and replay work (`apps/web/src/crew/`, `apps/web/src/replay/`, `0007_crew_replay.sql` and related files).
- Performance: 60 fps on a mid-range phone (main spec §8.4). Halftone is pattern fills, not filters. If turning or zooming drops frames, cache the floor layer (outlines, zones, grid) as one image per view angle band and keep walls as SVG.
- Accessibility: reduced motion as stated in each part; touch targets ≥ 44 px; the sheet's text carries every fact the colours carry.

## Open items

- **Player and crew colours** (owner idea, not decided): let players and crews pick an ink from a short curated riso list (e.g. mint, fluoro pink, teal, sunflower, violet), distinct from the climb hold colours. Suggested rules: one ink per crew within a tier; your own walls print with a denser screen so they still stand out at a glance; cobalt and vermilion stay the defaults. Decide this with the crew and progression work. The map design stays the same; only the ink assignment changes.
- **Climb marker** and **grade icons:** on hold. The ribbon family was strongest.
- **STACK colour pass:** more cobalt and vermilion through the planes; keep its animation.
- **Floor capture for other gyms**, and gyms with no Plastic map or outdoor crags: pinned.

## Left to the builder

- How the sketch engine (`iso`, `block`, `bridge`, `printWalls`) maps onto `apps/web/src/map/` (`GymMap.tsx`, `IsoWall.tsx`, `geometry.ts`): what to reuse, port or replace.
- Whether the log timeline uses GSAP or the existing `motion/react`, as long as the beats, interruptibility and exact end state hold. The sketches use GSAP 3.12.5.
- How the per-gym Arch override and floor lines are stored (config JSON or columns), as long as no code is SST-specific.
- Area auto-naming when config gives no names.
