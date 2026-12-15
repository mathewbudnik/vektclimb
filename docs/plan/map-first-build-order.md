# Map-first climber app: build order

Started 2026-12-14. Design calls are in `DESIGN.md`, section "2026-12-14: map-first climber app". Nothing here is built or live. Each step is its own small branch and pull request. The new look stays behind a switch until step 13.

Each step says what the owner sees when it lands.

1. **Docs (this change).** `DESIGN.md`, this plan and `docs/STATUS.md`. The owner sees the written decisions; the app does not change.
2. **One shared table for wall structure and colour.** Wall names, zones, order and colours move into one table that the map, the accent and the zone edges all read. The owner sees no change.
3. **The live map exposes its camera zoom and an overlay slot.** Later layers can read the zoom and draw on top of the map. The owner sees no change.
4. **Zone edges in wall colours, no climbs at gym zoom, counts, behind a switch.** With the switch on, each wall shows its zones as top-edge segments in the wall's colour with a climb count, and no individual climbs at gym zoom. With it off, the map looks as it does today.
5. **Climbs in one row in wall order when zoomed, radial hold still working, behind the switch.** Zoom to a wall or zone and the climbs sit on the wall face in one row, in wall order. Holding a climb still opens the radial flick.
6. **Popularity endpoint and the infrared layer toggle.** The worker counts sends logged in VEKT over 7 days per wall stretch. A "Popularity" toggle, off by default, shows the infrared halftone on the floor under busy stretches.
7. **Map layers menu on real data: Mine, Projects, Crew tonight, Territory.** One glass control opens the menu, in the standard menu layout. Each layer keeps today's look, now chosen from the menu.
8. **Zone card on hold.** Holding a zone opens a card with the climb count, grade range, set date and a "Show its climbs" action.
9. **Climb sheet replacing the wall sheet.** Tapping a climb opens a sheet in the Apple Maps structure, with the rating shown as "4.2 (18)" before you have sent it.
10. **You sheet.** You opens as a sheet over the map. It has a "Progress" row for the goal ring, streak, grade path and sessions. Feed and Divisions are rows. Setter tools moves into Settings.
11. **Gym menu.** The gym switcher opens a menu with the switcher, "About this gym" and spray walls.
12. **Remove light mode and update its tests.** *Done 2026-12-14 (brought forward, branch `claude/dark-only`).* The theme choice leaves Settings and the light colours leave the code. The theme tests change to match.
13. **Make map-first the default, retire the tab bar.** The switch goes away. Old routes open the map with the matching sheet. The end-to-end tests are updated to the new screens.

## Decided

- Popularity counts sends logged in VEKT only, and it is built now.
- The average rating is visible before you send the climb.
- "Walls climbed" counts the named walls.
- Katy stays in the gym switcher. It gets a ropes map (taller maroon walls, rope lines) as its own task after step 5.

## Must keep working

- QR tags link to `/?gym=<slug>&wall=<id>`.
- Spray walls keep an entry point (step 11 puts it in the gym menu).
- The territory game stays reachable at Silver Street (step 7 puts it in Map layers).

## Open

- Memorial's wall colours and structure names are not known yet. Step 2's table needs them before the new map can cover Memorial.

## Where the work lives

- The glass kit is on branch `claude/glass-kit`.
- The mock-up and the reference pictures (`docs/reference/taste/`) are on branch `claude/map-halftone-mockups`.
