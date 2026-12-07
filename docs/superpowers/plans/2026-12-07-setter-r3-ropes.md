# Setter round 3, track R: ropes (task plan)

2026-12-07. Built on the owner's account of a Katy setting day (round 3 plan, Track R item 4). Branch `claude/setter-r3-ropes-ed1e1a` (the app's name for the plan's `claude/setter-r3-ropes`), cut from `claude/setter-r2-done` at a7485cb.

## What the code showed before building

- **The Plastic sync writes nothing for ropes.** `toSnapshot` skips every wall whose `climb_type_id` isn't bouldering, `parseGrade` reads only V grades, `walls.kind` only allows `boulder`, and Katy is `playable: false`. The plan asks the setter side to match "what the sync writes for a Katy route". The sync writes no such route, so item 8 is the plan's "stop and report" case. A rope set's publish writes `climbs` rows with the 5.x label and `grade_numeric` NULL. That way the V-grade readers skip them: grade ladders, tiers, placement, characters and the gym room all filter `grade_numeric IS NOT NULL`. Nothing outside `setter/` changes.
- **Route grades** use the ordinal the multi-gym spec already gives ropes (`2026-11-27-multi-gym-design.md`: 5.Intro = 0, 5.4 = 1 … 5.9 = 6, 5.10a = 7 …). The setter schema caps grades at 17 (`MAX_GRADE`, the `Grade` schema and the distribution keys, all in `setter.ts`, which this track may only touch for `gradeLabelOf`), so routes stop at 5.12c. The question went to the parent session.
- **No local Katy.** The seeded local D1 has Silver Street only. The browser check uses a stand-in Katy rope wall seeded by a local-only script, not walls read from Plastic.
- **Shared schemas are fixed.** `SetterDay`, `SetterWall`, `SetterClimb` and the warning kinds live in `setter.ts`. So rope facts travel on this track's own read (`GET /gyms/:slug/ropes`: each wall's kind, anchors and places, the blend groups, each rope climb's anchor and lead flag), and rope warnings reuse the existing kinds with rope wording.

## Data (migration 0044)

- `setter_walls.kind` (null = the game wall's kind), `anchor_start`, `anchor_end`, `anchor_places_json` (1 or 2 per anchor; null = 1, 2, 1, 2 from the first anchor). Making a wall a rope wall sets its stretch size to 2.
- `setter_climbs.anchor` and `lead_only`. A placed route's anchor comes from its place (stretch × size + pos) and the wall's layout. A stored anchor (set in the climb editor or written at publish) wins.
- `setter_gyms.stale_weeks_rope`: the rotation a rope wall without its own uses (null = the gym's boulder rotation).
- `setter_color_groups` (gym, name, colour): the blend group, seeded per gym with the colours named red, pink and orange.

## Claims

No change to `claims.ts`. Places are numbered left to right across the wall, two to a stretch. With 1, 2, 1, 2 anchors, pairs fall on anchors 1–2, 2–3, 4, 5–6, 6–7, 8, so some pairs sit on one anchor and some straddle two. Round 2's one-holder guarantees carry over as they are.

## Checks (`setterChecks.ts`; boulder behaviour and tests unchanged)

`CheckInput` gains optional `kinds`, `layouts` and `blends`. On a rope wall with anchors:
- **One anchor, firm, listed first:** same colour, a hard-to-tell-apart pair, two of the blend group ("will blend together"), both warm or both cool. Black and other neutrals are exempt.
- **Neighbouring anchors:** same colour, a clash pair and the blend group warn. Same family is a mild note.
- **A pair (hand):** same grade, same colour. `hand-bunched` and `bad-remainder` are off for ropes (with two routes in a pair, any two neighbouring grades would trip them).
- **Duplicate:** same colour and grade on the same wall.
- Every text labels grades by the wall's kind.

## Screens

- `ropes/WallRopeControls` (wall screen, admin): kind, anchor range, places per anchor, the gym's rope rotation, strip by anchor.
- `ropes/RouteFields` (entry sheet, climb editor): anchor and lead only, on rope walls.
- `ropes/AnchorBoard`: the board draws a rope wall as anchors left to right, each with its places; a claimed pair is outlined across its anchors.
- Plan grid, spread chart, targets and wall list label by kind. The wall list gets an anchor column and a lead / top-rope filter.

## Done means

Worker tests for the rope day: two setters, a pair on one anchor and a pair across two, neither can take the other's place; the blend, warm-warm, red–green-across-anchors and black cases; strip anchors 4 to 6; publish writes 5.x labels and NULL numerics. Silver Street screens are compared before and after at 390 px. Screenshots go in `docs/screenshots/setter-r3/ropes/`.

## Browser check (2026-12-07, local stack)

Checked at 390 px and 1280 px, dark and light, signed in as a head setter, on a local stand-in for Katy (three rope walls and a boulder wall seeded by hand, not read from Plastic). Screenshots are in `docs/screenshots/setter-r3/ropes/`.

- **Anchors:** "Anchors…" on The Bow set anchors 1 to 8 in the 1, 2, 1, 2 pattern (`katy-anchors-sheet-390`).
- **Plan a day:** the 5.x chart and a grid that scrolls sideways inside each colour row; the page itself doesn't scroll sideways (`katy-plan-*`).
- **Board:**
  - Eight anchors. Pair 3 is on anchor 4 (one anchor) and pair 1 spans anchors 1 and 2 (two anchors, assigned to Jo).
  - In the UI: the head setter claimed pair 3, placed a red 5.10a and an orange 5.9 on it, and assigned pair 1 to Jo.
  - Seeded in the local database, not clicked: the other four pairs' claims and the other 10 routes' places, so the board was full for the warnings and the publish.
  - Only the worker test covers "neither setter can take the other's route or place".
  - The pool's what-if shows the blend, warm-warm and clash lines.
  - Once every route was placed, the board warned about:
    - blend on one anchor
    - cool-cool on one anchor across two setters
    - same colour on neighbouring anchors
    - cool-cool and warm-warm on neighbouring anchors
    - red next to green
    - orange next to red ("blend together on a rope")

  Black raised nothing (`katy-board-*`, `katy-pool-*`).
- **Climb editor:** the anchor select and Lead only save at once (`katy-climb-editor-route-fields-390`).
- **Wall screen:**
  - Routes by anchor, with the All / Lead only / Top rope filter.
  - Publish wrote 5.x labels with a null numeric grade, and each route's anchor.
  - Strip by anchor 4 to 6 took 5 routes off after the in-page confirm (`katy-wall-*`, `katy-strip-*`).
- **Pins after publish:** the seven routes still up sit along The Bow's line (`katy-wall-pins-after-publish-390`). The drawing labels them in V grades; see below.
- **Targets:**
  - A rope wall's own spread runs 5.Intro to 5.12c.
  - Its stretch size reads "2, on one anchor or two" and can't be edited there (`katy-targets-rope-wall-390`).
  - The gym spread stays V grades, because it only drives boulder days.
- **Silver Street:** What's due, the plan chart, the plan grid and the board match their before shots (`before-sst-*`, `after-sst-*`). The only difference is the "Planned 8 Dec" chip on Geo 20, which is the local plan made for the shots.
- **Console:** clean apart from one 401 and one 403, both from the local sign-in being lost (below).

Fixed during the check:
- A wall that was already a rope wall before its anchors were set kept a hand of 4; saving its anchors now always makes it 2 (worker test added).
- The board's grade chart and Hands showed V grades for rope routes. A rope-only day now charts 5.x and Hands reads "11a·9". A mixed day keeps the chart to boulders, as Plan a day does.
- The anchor headers read "Anchor 4" instead of "4 anchor".

- Targets labelled a rope wall's spread in V grades and offered a stretch size other than 2.

Plan items not met:
- **Route fields in the entry sheet.** The entry sheet has no slot for them, and `EntrySheet.tsx` is off limits to this track. Only the climb editor mounts `RouteFields`.
- **Item 8, matching what the sync writes for a Katy route.** Blocked: the sync skips rope walls and only reads V grades.
- **Reports by kind.** Not done. `reports.ts` sums every wall's grades into one gym spread, and `ReportsScreen.tsx` (the data track's file) labels them V. Katy's reports mix V and 5.x ordinals. The fix splits the gym spread by kind in `reports.ts` and passes `kind` to `SpreadChart` and `gradeLabel` in `ReportsScreen.tsx`. It needs the data track's agreement.

Shown in V grades on a rope wall, in screens this track may not touch:
- `ClimbScreen.tsx`: the title "Red V7" and the V grade select.
- `WallScreen.tsx`: the climb list ("V4 pink") and the pin labels on the drawing.
- `EntrySheet.tsx`: the grade select.

Each needs a `kind` pass by whichever track owns it.

Not checked:
- A real second browser login for Jo. Jo's pair was assigned by the head setter instead.
- The local sign-in dropped twice while on `localhost`. The likely cause is another session's app on the same host replacing the cookie. Moving to `ropes.localhost` stopped it.

## Grade cap widened (2026-12-07, feb44d1)

`MAX_GRADE` went from 17 to 26 (5.14d), and the `Grade` schema and `Distribution`'s keys follow. This is a shared-type change: tracks A, M and T read `Distribution` and must rebase onto it before merging.
- **Boulders:** boulder pickers stop at V17 through `MAX_BOULDER_GRADE`, and the boulder count grid stops at the gym's top grade, as before.
- **Checked:** Silver Street's colour selects still run V0 to V17 and its plan grid stops at V12. On Katy, the rope grid runs to 5.14d, and a 5.13a route saved and shows on the board (`katy-board-5-13a-390`).
- **Target spreads:** these keep round 2's keys ("0" to "17"), because two round 2 tests pin them. A rope wall's own spread on Targets therefore stops at 5.12c until `GradeTargetsSchema` is widened.

## Rope turnover (2026-12-07, 10b5542; owner's numbers via round 2)

Rope walls aim for 12 weeks and have a 16-week limit. Boulders stay at 8 weeks with no limit, and slow walls stay at 0. A head setter can change both rope numbers. They are "not a hard definition yet", so nothing hard-codes counts.
- **Data:** `setter_gyms.stale_weeks_rope` stays nullable (null means 12). Migration 0044 also adds `limit_weeks_rope`, default 16. 0044 was edited after its first local run, so a local DB that already applied it needs `ALTER TABLE setter_gyms ADD COLUMN limit_weeks_rope integer DEFAULT 16`.
- **Rule:** `turnoverOf` in `setterRopes.ts`. A wall with its own rotation on Targets keeps it as both the aim and the limit. A boulder wall gets the gym's rotation and no limit. A rope wall gets aim = the gym's rope weeks or 12, and limit = the larger of the aim and the gym's limit or 16.
- **Shared-type change (second one):** `limitWeeks: z.number().optional()` sits next to `rotationWeeks` in the wall read, the due list, the day read and the calendar's due walls. When it is missing, the limit equals the aim. `SetterRopes` gains `limitWeeksRope`, and `RopeRotationSchema` becomes `{ staleWeeksRope, limitWeeksRope }`, which rejects an aim above the limit.
- **Screens:** the Anchors sheet has Aim (12) and Limit (16) fields for the whole gym, with a guard when the aim is above the limit. "Over the limit" wording on What's due belongs to `GymScreen.tsx` (the age track).
- **Checked:** with the defaults, Katy's due list gives The Bow 12/16 and Boulder 1 8 with no limit. Aim 10 and limit 14 were saved through the sheet, and the due list then read 10/14 (`katy-turnover-sheet-390-dark`). The 500s seen in the console came from before the local column was added; after a reload no request failed.
