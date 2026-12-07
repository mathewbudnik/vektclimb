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
