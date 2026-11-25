# Every wall winnable on every tier (design, 2026-11-25)

## Why
Setters don't put every grade on every wall. In the current set (319 climbs, 25 walls) Apex has no
climbs on 10 walls (Portside, Starboard, Zones 5, 12–14, 17, 18 and two more) and Base none on Zone 17.
A climber whose tier has nothing on a wall sees "No Apex climbs on this wall right now" and has no
real way to take it. The owner: "if I wanted to climb something in the cave, but I don't have a grade
in my range in the cave, how do I contest the cave?"

## Decided (owner, 2026-11-25)
- Strava's segment brackets: the wall is the segment, your tier is your bracket. Everyone climbs the
  same walls; your sends count on **your tier's map only**.
- Where a wall has nothing in your tier, its nearest-grade climbs score as your grade.
- **The area stays the prize** where a tier is thin: no change to how thin walls pool into their
  area's layer. "Taking the cave" means taking the area the cave sits in.
- Owner's worry about strong climbers: with "your tier's map only", tiers never compete with each
  other; the stand-in only changes how climbers of one tier fight each other on walls with nothing
  at their grade. Sandbagging into a low tier is a separate, existing placement question.

## What the engine does today
Already bracketed: `scoreLayers` keys every send by `tierAtSend` (the player's placed tier), not the
climb's grade. Points by climb tier against player tier: harder 130 (stretch), same 100 (flash 120),
easier 25 (warm-up, at most 2 per wall per set). A wall with fewer than 3 climbs at a tier pools into
its area's layer for that tier.

So an Apex climber can already take Portside, but only with warm-ups: 25 points, two per set. A Base
climber can take Zone 17 with stretches (130), so Base isn't the problem; Apex (and any tier on a wall
the setters skipped) is.

## The change: a stand-in tier per wall
For a wall in a set and a player tier T:
- If the wall has at least one climb at T: nothing changes.
- If it has none at T, its **stand-in tier** is the hardest tier below T that has climbs on that
  wall. Sends on stand-in climbs score as T: 100 (flash 120), kind `at`/`flash`, no warm-up cap.
- If there is no tier below T with climbs (Base, or a wall with only harder climbs), there is no
  stand-in. Harder climbs are already stretches.
- Layer size is unchanged: a wall with fewer than `thinLayerMin` climbs at T still pools into its
  area's layer for T (owner, 2026-11-25: the area is the prize).

One engine function, `standInTier(wallId, setId, tier, climbs, cfg): Tier | null`, used by:
- `scoreLayers` (points),
- `routes/log.ts` `resultOf` (the points the log response reports),
- `Payoff.tsx` `predictPoints` (the instant payoff before the server answers).
`sendPoints` gains an optional `standIn` argument: when the climb's tier equals it, it scores as at-tier.

## On screen
- **Wall sheet, viewing your own tier's map:** a wall with no climbs at your tier lists its stand-in
  climbs as yours, under one line: "No Apex climbs here this set. Prime climbs count as Apex."
  Other tiers' maps are browsing and stay as they are.
- The tick moment shows the at-tier points, so nothing new to explain there.
- Map markers and the area sheet need no change: the walls simply stop being dead.

## Approaches considered
(Within the pick: a split giving each stand-in wall its own layer was considered and dropped.)

1. Brackets with stand-in (picked).
2. Borrow the next tier's climbs for that tier's map for everyone (strong climbers take walls with
   climbs everyone uses; odd).
3. Grey the wall out as "no Apex climbs this set" (honest but leaves the cave unwinnable).

## Non-goals
- No change to placement (4th-hardest send in 60 days, demotion lock).
- No change to the bank, league veks or XP.
- No new log `kind`; stand-in sends report as `at` / `flash`.

## Anti-goals
- Never let a send count on more than one tier's map.
- Never let a wall that has climbs at your tier be taken with easier climbs at full points.

## Existing data
`scoreLayers` recomputes from ascents, so the rule applies to sends already logged on the next
rebuild. GymRoom's cached layer state needs a rebuild (it rebuilds from D1 when its storage is
cleared); the build step names how.

## Left to the builder
- Ungraded climbs never act as a stand-in.
- The sheet line uses the tier names the gym shows (Base/Core/Prime/Apex).
- Tests: engine unit tests for `standInTier`, `sendPoints` with stand-in, and
  `scoreLayers` (an Apex player on an all-Prime wall: 100 each, no cap; on a wall with one Apex
  climb: Prime sends stay warm-ups), plus a worker log-route test and an e2e for the sheet line.
