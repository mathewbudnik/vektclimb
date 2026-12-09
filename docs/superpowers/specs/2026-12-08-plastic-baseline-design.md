# Setter tool: Plastic baseline (design, 2026-12-08)

Status: approved by the owner 2026-12-08 with the answers below (Owner's answers).

## Why

Owner, 2026-12-08: setters already know Plastic. If tapping a zone, adding boulders and moving around the map
don't work the way they do in Plastic, people will push back against switching. So the first step is a baseline
that looks and works like Plastic: the same buttons, the same layout, the same map. After that we change things
one at a time, with the setters.

How this was built: on 2026-12-08 I went through set.plastick.rocks (owner's login, read only, nothing saved) at
desktop width and at 500 px, and compared it screen by screen with our setter app on the phone tunnel. The
pictures are in `docs/screenshots/setter-r4/reference/` (`plastic-*` and `vekt-setter-*-today`).

## Plastic does / we do / verdict

| Area | Plastic does | We do | Verdict |
|---|---|---|---|
| Sidebar | Gym, Map, Setters, Assignment, Profile, then the wall list (Arch, Portside, Starboard, Zone 1–22) | Map, Assignment, Calendar, Reports, Settings, then the wall list | Use Plastic's labels and order. Calendar and Reports go under Gym. |
| Wall names | Zone 11, Arch, Portside, Starboard | Hummingbird 8, Comp Wall 17, Geo 19 (VEKT floor names) | **Keep VEKT names** (owner): Zone 11 is Hummingbird 11. The numbers already match Plastic's, so setters can still find a zone by its number. |
| Gym map look | Flat top-down plan, light grey wall shapes. Each zone is labelled with its name, last set date and age ("9+ weeks old" in red, "6+" in amber) | Dark tilted 3D walls with no dates | **Keep our 3D map** (owner). Add Plastic's label to each wall: name, last set date, age. An age is a plain fact, so it fits our no-"due" rule. |
| Map orientation | Zones 4–5 on the right, 19–22 top left | About a half turn from Plastic | Open turned the way Plastic shows it (our map can turn), so a setter finds Hummingbird 11 where Zone 11 was. |
| Climbs on the gym map | No dots until you tap a zone | Small grade chips on every wall at once, overlapping | **These chips are "the dots"** (owner). Show none on the gym map until a wall is picked. Then show that wall's grades **above the wall** (owner), never on or over it. |
| Tapping a zone | Highlights the zone, shows its dots, and filters the climb cards under the map. You stay on the map. | Jumps straight to the wall page | Tapping selects the zone and shows its dots and cards. A second tap, or the zone name in the sidebar, opens the zone page. |
| Map on a phone | The whole gym squeezed into a strip about 250 px tall, with labels overlapping and no zoom | Full screen, pinch, pan, +/- | Keep our VEKT map handling (`map/camera.ts`: pinch, pan, clamped edges). Plastic is worse here. |
| Zone page header | Set date above the zone name, then four icons: select, +, refresh, ⋮ (Print climb cards / Strip by colours / Strip by tags) | About 7 pill buttons (Edit, Add one climb, Reset, Fill-in, Select, Strip…) | Use Plastic's icons and menu. Reset and Fill-in go in the ⋮ menu. |
| Zone page body | Tabs MAP · WALL · GYM · SETTERS · TAGS · PHOTO, then the zone plan with grade dots, Notes, a bar (Filter, Sort + Asc, Hide Completed, N Climbs), then cards | 3D wall with Turn left/right, sort chips, then list rows | Same order as Plastic. Start with MAP only; the other tabs come later (not seen yet, see below). |
| Dots | Round circles in the climb's colour with the grade inside, placed along the wall line where the climb is. Readable at phone size | Small rectangles that overlap in clusters | Round Plastic-style dots floating above the wall top, in left-to-right order, spaced so none covers another. My call: if they don't fit in one row, use a second row above, not overlapping. |
| Climb card | Colour bar on the left, date set, grade, zone, tag/photo/pin icons, setter avatar, status button ("Checked Off"), ⋮ | Row: colour, grade, colour name, status text | Same card. One column on a phone, as Plastic does. |
| Select mode | The list icon adds a checkbox to each card plus "N selected · Select All · Deselect · ×" | A Select pill | Plastic's way. |
| Adding a climb (+) | One dialog: a row of colour circles, a row of grades (v?, vIntro, vB, v0–v13), then OK | "Add one climb" leads to our entry sheet | Same dialog: + always means "add a new climb" (owner). My call for after OK: the new climb's dot appears bright above the wall and the setter taps the spot along the wall to place it (or skips, and places it later from Location). |
| Climb dialog | Pop-up: Date set + status button + ⋮ + ×, then one row each for colour/grade, Setter, Notes, Location, Media, Tags, Points, Benchmark ☐, Gem ☐, Name, Comments & ratings | A separate climb page plus a "Finish climb" sheet with sliders | Same rows in the same order, in one sheet. Our extra fields (Risk, Intensity, Complexity) go at the bottom. |
| Placing the dot | The Location row opens the zone plan inside the dialog: this climb's dot in full colour, the others faded | Pin placed on the 3D wall | Same as Plastic, on our 3D wall: this dot bright and the rest faded, all above the wall. |
| Assignment | "Today ▾" date list of past set days, then one tab per zone (Zone 15, 16, 17, 18). Each tab is that zone's page | Plan-a-day board | Add Plastic's date list and zone tabs as the main Assignment view. Keep our planning board behind it. |
| Setters | One card per setter: total climbs, most-set grade and colour, a grade chart by colour | Reports | Later. Not part of the baseline. |
| Gym overview | Stats (grade chart, colour counts), KAYA banner, wall cards (name, count, rating, date, outline, age) | None | Later. |

## Not seen (read only, or skipped)

- What happens after OK on + (it needs a save to see). Decided above instead.
- The WALL, GYM, SETTERS, TAGS and PHOTO tabs on the zone page; the climb card ⋮ menu; the Filter panel.
- Plastic's own phone app, if setters use one. I only saw the website at 500 px.

## Owner's answers (2026-12-08)

1. Names: keep VEKT names. Zone 11 is Hummingbird 11.
2. Map: keep 3D. Grades go above the walls.
3. "The dots" are the grade chips all over our map and walls.
4. + adds a new climb.

## How the work splits

All of this sits on `claude/setter-plastic-shell`, whose current edits aren't committed. The new sessions can only
start from it once it's committed (the dev sign-in as its own commit). Order:

1. **Dots above the wall and the card** (first, since everything else uses them): round grade dots above the 3D wall
   with the bright/faded state, the Plastic `ClimbCard`, and the gym map showing no dots until a wall is picked, each wall
   labelled with name, set date and age, opening at Plastic's orientation.
   Files: `setter/GymFloorMap.tsx`, `setter/WallView3D.tsx`, new `setter/GradeDots.tsx` and `setter/ClimbCard.tsx`.
2. Then three sessions at once, each in its own files:
   - **Map page**: tap to select, cards under the map, sidebar labels. `GymScreen.tsx`, `SetterShell.tsx`.
   - **Zone page**: header icons and ⋮ menu, Notes, filter bar, cards, select mode. `WallScreen.tsx`, `admin/WallHeaderActions.tsx`.
   - **Climb dialog + add**: the colour/grade dialog and the row-list climb sheet with Location. `EntrySheet.tsx`, `ClimbScreen.tsx`, a new `AddClimbDialog.tsx`.
3. **Assignment** as date list + zone tabs: `AssignmentScreen.tsx`, `PlanScreen.tsx`. After step 2, since it reuses the zone page.

Each session runs its own ports. Sign-in only works on the address set as the worker's `AUTH_URL`.
