# Territory read-through (2026-11-27)

This is a read-through of how territory works and looks today, on the live site and the `design-bones` trunk. It doesn't redesign anything. The redesign plan comes after you answer the questions at the end.

## The short version

Several rule sets are stacked on one map, each added by a different design or agent. The map draws all of them at once, with overlapping symbols, and no doc says which rules are current. The rules spec (`docs/superpowers/specs/2026-11-23-vekt-game-rules.md`) describes a crew game that was never built. What was built is a different game, and the map's symbols come from a third layer of decisions.

## 1. What the code actually does

**One map per tier.** Base, Core, Prime and Apex each have their own map. Your sends count only on your tier's map. Where a wall has nothing at your grade, its nearest climbs stand in as your grade.

**Walls.** You hold a wall on your tier's map by having the most points on it this calendar month.
- **Ties** stay with whoever got there first.
- **Fade:** a 96-hour shield after your last send there, then your standing loses 10% a day.
- **Fresh sets:** a fresh set doesn't count until it turns to turf.

**Thin walls pool.** A wall with fewer than 3 climbs at a tier doesn't have its own race. It joins its area's race instead, so one race decides every pooled wall in the area. Today at Silver Street (25 walls):

| Tier | Walls pooled into their area |
|---|---|
| Base | 10 |
| Core | 9 |
| Prime | 4 |
| Apex | 17 |

This is why the live wall sheet says "Zone 8 … Held as part of Zones 6–12. Smoke Log Tester holds it with 1 send. Zones 6–12: Smoke Log Tester holds 7 of 7 walls." One send took seven walls.

**Areas.** There are 6 areas at Silver Street. The side holding the most walls in an area holds the area. A side is your crew, or you alone if you have no crew. This is per tier.

**The gym.** The side holding the most walls on a tier's map holds the gym for that tier this month.

**Weekly extras, on top of the monthly race:**
- **Zone podiums:** 1st, 2nd and 3rd in each area each week earn 30, 20 and 10 XP into Divisions.
- **Bounties:** each week some walls are marked as targets per grade band, a few of them sealed.
- **The Divisions league:** your weekly XP decides which of the nine floors you climb or fall to.

## 2. Where the build drifted from the rules spec

| Rules spec (2026-11-23) | What was built |
|---|---|
| Areas are fought by crews **across all tiers**, one colour per area | Areas are per tier, four separate maps |
| Area score = the crew's summed standings, divided by an overextension factor (α = 1) | Area = most walls held. No overextension anywhere in the code |
| Gym title = a crew holding 4 of 6 areas at month end | Gym = most walls held on the tier |
| Crew bounty after two title months in a row; wall bounty after 30 days held | Weekly bounties on a few walls per grade band |
| Laps count 30% toward crew areas only | Not checked here |

Neither version is wrong on its face. The problem is that no doc says which one is the game, and the map was drawn against both.

## 3. Everything the map can show right now

| Signal | What it means | Came from | Drawn in |
|---|---|---|---|
| Indigo wall faces | You or your crew hold it | Task 11 (pilot) | `map/print.tsx` |
| Red wall faces | A rival holds it | Task 11 | `map/print.tsx` |
| How dense the dots are | How much of the wall the holder has (held %) | Task 11 | `map/print.tsx` |
| Both inks printed over each other | Contested | Task 11 | `map/print.tsx` |
| Diagonal hatching | Fading | Task 11 | `IsoWall.tsx` |
| Hatching that tightens in steps | A fresh set filling up | Sets work | `IsoWall.tsx` |
| Sparse hatching the other way, dashed edge | Set being stripped | Sets work | `IsoWall.tsx` |
| Grey dotted walls | Nobody holds it | Task 11 | `map/print.tsx` |
| Red or indigo tint on the floor | The area's holder | Area work | `FloorZones.tsx` |
| Round badge with initials, or a dashed empty circle | Area holder, or open | Area markers (11-25) | `AreaMarkers.tsx` |
| Sword or hourglass on the badge | Something in the area is contested or fading | Area markers | `AreaMarkers.tsx` |
| Grey "Open" or red "X holds" under the area name | Area holder in words | Area markers | `AreaMarkers.tsx` |
| Trophy or bolt badge | A bounty on that wall | Bounties (11-27) | `BountyMarkers.tsx` |
| Small squares beside wall tags | Held, contested or fading, readable without colour | Map flow | `StateGlyph.tsx` |
| Dashed indigo outline | The selected area | Map flow | `GymMap.tsx` |
| Yours vs Rivals bar in the wall sheet | Your side's points against everyone else's | Design pile | `WallSheet.tsx` |
| Hold-colour dots on the walls | Climbs, not territory | Map flow | `IsoWall.tsx` |

That's 17 signals. The Key explains 5 of them. Hatching alone means three different things.

## 4. "Zone" means four things

1. **A wall's name from Plastic.** "Zone 8" is one wall.
2. **An area.** "Zones 6–12" is seven walls.
3. **The "Zones" button**, which opens the list of areas.
4. **A "zone podium"**, the weekly 1st to 3rd in an area.

One live sheet uses two of these in a single sentence: "Zone 8 … Held as part of Zones 6–12."

## 5. Five clocks, none shown

1. **The wall race:** this calendar month.
2. **The gym:** this calendar month.
3. **Fade:** 96 hours, then 10% a day.
4. **Podiums, bounties and the league:** every week.
5. **Fresh sets:** on their own schedule.

A climber can't tell which clock any mark belongs to. The sheet says "Base, this month", but the badges and the hatching don't say anything.

## 6. What a climber sees (live site, 2026-11-27, signed out)

- **Everything is red or open.** Signed out, every holder is a rival. Signed in I could only check against mocked data. There, the sheet reads "Ana holds it with 5 sends. You have 3; three more takes it, since a tie stays with Ana."
- **The map is mostly dashed empty circles.** On Core every area is open, so it shows seven "Open" badges that look like empty slots.
- **Area badges sit far from their walls.**
  - The "Zones 6–12" badge sits on the end of the Zones 19–22 wall, not over its own seven walls.
  - The "Zones 13–18" badge floats above the floor plan.
  - The 6–12 walls are packed tight, so the label placer has no free spot near them and falls back to the first spot above. I haven't checked whether the label change I deployed tonight moved them.
- **The key's wording is overdramatic:** "Rivals are actively fighting to take it", "Hold strength is draining — open to attack".
- **A test account holds real territory.** "Smoke Log Tester" holds all of Zones 6–12 on Base in production. Removing it is a write to the live database, so it needs your yes.

Screenshots of this live are in `docs/screenshots/territory-readthrough/`:
- `live-base-390.png` and `live-core-390.png`: the map signed out.
- `live-wall-390.png`: the Zone 8 sheet.
- `mock-signed-in-390.png`: the mocked signed-in wall sheet.

**Not seen:** a real signed-in session, a contested wall, a crew holding an area, a bounty badge on live, and the TV.

## 7. Decisions only you can make

These are what the redesign hangs on:

1. **What is the prize: a wall, an area, or the gym?** Most games mark one main thing. Right now walls, areas and the gym all compete for attention.
2. **Who holds things on the map: you, your crew, or both?** Areas are per side today (crew, or you alone if you have no crew), and walls are per person.
3. **Should each tier have its own map, or should there be one map everyone fights over?** The rules spec chose one map for areas. The build chose four.
4. **Which clock should the map show: the month, or the week?** The other clocks would live in sheets and screens.
5. **What should the words be?** Plastic owns wall names like "Zone 8", so the area word and the podium word need new names.
