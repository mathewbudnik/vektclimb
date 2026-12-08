# Setter round 4, track S: sections (task plan and what was built)

2026-12-07. Branch `claude/setter-r4-sections-686d61`, cut from `claude/setter-r4-seams` (3e6f5683). Scope, owned files and done criteria are the "Track S" section of `docs/superpowers/plans/2026-12-07-setter-round4.md`. No migration.

## What was built

1. **Geometry** (`packages/shared/src/setterSections.ts`): `sectionsOf(line, stretches)` cuts a wall's line into equal stretches; `placeInSections(line, stretches, stretchSize, stretch, pos)` gives a climb the middle of its place; `isSectionSpot(...)` says whether a pin is one of those worked-out spots; `sectionPlace(stretch, stretches)` names a piece ("left", "2nd from left", "middle", "right", "whole wall").
   - A closed outline uses the first half of the loop, the same face publishing's `spread` uses.
   - On a closed outline the spot is stepped 5 units out in front of the face, because the wall drawing hides a chip that sits exactly on the outline. On an open line the spot stays on the line and equals `spread`.
2. **Worker** (`apps/worker/src/setter/claims.ts`): `placeHeld(db, setId, wallId)` gives every held climb on a pending boulder set its section spot. It runs after a stretch claim, a stretch release, a take and a move. A spot the setter tapped by hand is kept; a climb released to the pool loses a worked-out spot. Rope walls are left alone.
   - No new column. "Worked out or tapped" is decided by `isSectionSpot`: the pin equals the place's spot under some stretch count.
   - The stretch count mirrors the day: `max(ceil(slots / stretchSize), highest held stretch + 1)`.
   - A re-placed spot does not bump the climb's version (no 409 for someone editing it) but does bump `updated_at`, so the day and wall revs move and polling screens pick it up.
3. **Strip** (`apps/web/src/setter/sections/SectionStrip.tsx`): one piece per stretch along a straightened wall line, a dot per place in the hold colour, initials on a taken piece, yours outlined, an open piece is a button that claims it. Shown only on a pending set.
4. **Entry sheet** (`EntrySheet.tsx`, `entry.ts`): no tap needed. The sheet shows the worked-out dot and Done sends it unchanged (`spotOf`). "Move the spot" under More turns tapping on. The heading reads 5.x on a rope wall.

## Where it differs from the round plan

- The round plan says the day's walls carry `polyline`. They don't, so the strip is a straightened line built from `wall.stretches`, not the wall's plan shape.
- One assertion in `apps/worker/test/setter-claim-guards.test.ts` ("goes in wall order") changed: held climbs now sit at section spots while never-taken climbs still get publishing's whole-line spread.

## Browser check (local stack, Geo 20 and Geo 21 at SST, 2026-12-07)

Screenshots in `docs/screenshots/setter-r4/sections/`.

- 390 px light: strip all open; claimed a stretch from the strip; a second setter's claim and climbs showed up on the first setter's strip after the poll; took two climbs; Move left / Move right moved the dot; the sheet showed the dots with no tap; "Move the spot", tapped the wall, Done: the climb went complete and kept the tapped spot.
- 390 px dark: board strip and entry sheet.
- Desktop light: claimed Geo 21 left from the strip, took a climb, opened its sheet. Desktop dark: board strip.
- Console: no errors from these page loads.

Not verified:

- The second setter was driven with curl against the worker, not a second browser context.
- The 5.x heading on a rope wall was not opened in a browser.
- Desktop dark entry sheet was not opened.
- Dividing the wall: not confirmed that the day's plan was saved through Plan a day in the browser during this check.
- A stretch-size change (a wall or gym setting) has no test. `isSectionSpot` uses the current size, so spots worked out under the old size may read as hand-tapped and stay put.
