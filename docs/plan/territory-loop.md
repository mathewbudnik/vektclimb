# The territory game loop

Started 2026-12-29. A plan to settle piece by piece with the owner. "Proposed" means not decided.

## The loop

1. **Open the map.** See who holds what, and one thing worth doing today.
2. **Pick a wall.** Know who holds it and what it takes.
3. **Climb and log.** The send counts at once.
4. **The wall answers.** It moves closer, turns into a fight, or is yours.
5. **You leave.** Somebody else climbs. You hear about it only if it matters to you.
6. **You come back.** See what changed, and the fight waiting for you. Back to 1.

## Where each piece stands

| Piece | State |
|---|---|
| 1. Open the map: colors, dividers, fights | Built on this branch |
| 1. One thing worth doing today | Partly: your closest fight shows its score. Nothing if you have no fight |
| 2. Tapped wall: closest rival, then everybody's points | Built |
| 2. What it takes to win it | Built: a flag on the climb that would do it, and "Send V5 to take it" under the score. Nothing shows when no climb within reach does it |
| 3. Hold and flick to log | Built |
| 3. A send logged from the climb's own page | Counts, but nothing plays |
| 4. Capture moment | Animation built, sound in progress in its own session |
| 4. A send that doesn't take the wall | Built: the front moves and the score counts |
| 5. "Maya took Wave Wall 5" alert | Built on the server. Its effect on the new map is not checked |
| 5. Warning that a wall is close to being lost | Missing |
| 6. What changed since your last visit | An old version exists, not on the new map |
| 7. A wall is re-set: how a hold ends | The rule exists. No moment on the new map |
| 8. First day: new climber, nothing held | Missing |
| 9. Climbers who will rarely hold a wall | Missing |
| 10. Trust: false sends, hiding your name | Partly: presence check, and a 24-hour wait on big grade jumps |

## Problem 1: leveling up can make you weaker

Points depend on four level bands (V0-2, V3-4, V5-7, V8+). Moving into a new band turns most climbs you can do into warm-ups worth
25, at most two per wall. Over Silver Street's 25 walls, the most a climber could score on a typical wall:

| Grade | V1 | V2 | V3 | V4 | V5 | V6 | V7 | V8 | V9 | V10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Today | 220 | 340 | 150 | 370 | 250 | 390 | 610 | 250 | 290 | 390 |
| Proposed | 216 | 328 | 337 | 346 | 365 | 374 | 373 | 372 | 371 | 350 |

Going from V2 to V3 lowers your best possible score on 19 of the 25 walls, V4 to V5 on 21, and V7 to V8 on 15.
(Assumes a climber sends everything up to their grade and flashes everything below it.)

**First idea, dropped:** the same points for everybody. The owner spotted the hole (2026-12-29): a V5 climber can do about 8 climbs on a
typical wall and a V3 climber 5, so the stronger climber has more chances and better-paid ones.

**Decided (owner, 2026-12-29): a handicap, as in golf:**
- A send is worth 100, plus 10 per V grade of the climb, minus 7 per V grade of the climber, plus 20 for a flash.
- Only your best three on a wall count, so having more climbs to choose from is not a head start.
- A V3 climber can then reach about 95% of a V5's best and 89% of a V8's. The stronger climber keeps a small edge.
- Moving up a grade can still cost a few points on some walls, but no longer a cliff.

**Built 2026-12-29, off everywhere until switched on.** A gym plays by it once its `config_json` has `handicap` (the values are `HANDICAP` in
`packages/engine/src/config.ts`); without it, scoring is as before. It needs migration `0086_ascents_level.sql` first.
- A climber's grade is their fourth-hardest send in 60 days at that gym (the easiest, with fewer than four), never under the band they are placed in.
- Each send keeps the grade its climber had then. Older sends have none and are read from the band, so holders can change when it is switched on.
- A climb more than one grade above the climber is paid as if it were one grade above, so a new climber's first sends are not a jackpot.
- A climb sent again after three weeks still counts once more (rule of 2026-12-02), so it can fill a second of the three places.
- The new map, its log bar and the inbox say points ("40 to take the Arch from Maya"), not a count of sends.
- Switching the handicap on or off moves holders without telling anybody they lost a wall.
- With the handicap the map gets up to 50 climbers a wall, not five, so "everybody's points" is everybody and a sixth-placed climber sees true numbers.
- A send two level bands up waits 24 hours on the server; the dial no longer promises the wall for it.
- Still on the old points: the old wall sheet (`?mapfirst=0`), the old capture panel, the crew section sheet, game characters (off), the weekly podium.

## Problem 2: walls go quiet

Simulated eight weeks, 60 climbers, 12 runs, guessed climbing habits. Read it as a comparison between rules, not a forecast.

**Decided (owner, 2026-12-29): a send counts until the wall is re-set,** as in the rule of 2026-12-02.

| | Walls changing hands per week, weeks 1-2 | weeks 7-8 | Climbers who ever hold a wall | V1-2 climbers who ever hold one |
|---|---|---|---|---|
| Today | 40 | 9 | 69% | 73% |
| Same points for everybody, best four | 25 | 6 | 67% | 45% |
| Handicap, best three | 26 | 9 | 71% | 51% |

The last two rows were run with a tie going to the challenger (since decided against) and a new hold safe for 3 days (still open). Beginners hold fewer walls than
today because a V1 climber can do about two climbs per wall, so piece 9 has to give them something of their own.

**Decided (owner, 2026-12-29): the holder keeps a tie.** A challenger needs at least one point more. That is how the engine already works.

**Attempts count (owner's idea, 2026-12-29; built).** A flash adds 30, a second try 20, a third 10. Only when the tries were counted
with "+ Try" before the send; a plain send gets no bonus. Simulated with the holder keeping ties, 60 climbers, 30 runs, guessed habits:

| Set age | Walls somebody could still take, flash only | With attempts |
|---|---|---|
| 2 weeks | 86% | almost all |
| 4 weeks | 71% | 98% |
| 8 weeks | 49% | 94% |

"Could still take" is the best case: sending the climbs they have left, up to one grade above their own, all by flash or second try.
Attempts do not make walls change hands more often (about 4 a week by week 8 either way). A bigger winning margin (10 points) halves it.
Exact ties are rare, about 4 in 100 close calls. Silver Street's sets were 0 to 8 weeks old in the saved copy. Script: `.audit-logs/sim/age.ts`.

**Every score ends in 0 (owner, 2026-12-29: 139 and 119 "read odd"; built).** A send is rounded to the nearest 10. A climber's own grade pays 110
(V2 to V4) or 120 (V5 to V8), each grade up 10 more, each grade down 10 less. Simulated, 60 climbers: close calls that end in a tie go from 2% to 13%, and
late in a set about 2.5 walls a week change hands instead of 3.8. The tables above were run before the rounding. Script: `.audit-logs/sim/round.ts`.

**The dial (owner, 2026-12-29; B chosen):** "give more emphasis to what flashing would do, what attempts would do, what a send would do", with sound and
feel adding to it. On at every gym playing Territory with the handicap: points on the petals, and the wall and score change under the finger before it lifts. The other
version and the `?dial` switch are gone. Proposed feel: Try a light tap, Send firmer, Flash the hardest. The feel is not decided.

**Motion (owner, 2026-12-29):** not "too playful"; "relatively professional, minimalist", sleek, nothing over the top. Modeled on things that
exist and look good, in our own style. Built: one highlight swings between the petals (idea from Kokonut UI's Marking Menu, MIT; no
code copied), the wall's color and the score move with the finger, and letting go runs into the send without a jump.
Also built there: the climb presses in under the finger, the dial opens like a fan from Send, a send that takes no wall goes on from where the preview
left the color, tries stay on the climb as small notches, three at most (owner's pick over a number: "as long as it doesn't look cluttered and it feels clean"), and a line under the score names the climb that takes it ("Send V5 to take it").

Proposed next, not built and not yet agreed:

| Moment | Today | Proposal | Modeled on |
|---|---|---|---|
| Score changes | counts up | only the digits that change roll | NumberFlow (MIT, 5.4 KB, a new package) |
| Undo | wall jumps back | the color runs back the way it came | Kokonut UI's Hold Button |
| Wall lost while watching | the old wipe | their color runs across, quietly | our own capture run |
| Opening the map next day | already in its new colors | changed walls run from yesterday's color to today's | our own capture run |

The wall capture stays as it is (owner, 2026-12-29, asked whether to calm it: "Keep it as is").

Script: `.audit-logs/sim/sim2.ts` (not in the repo).

**Winning and losing a wall (owner, 2026-12-29: "Win A, lose B"):** after a capture the score over the wall says "You took Wave Wall 5" (modeled on KYRO's
"Captured"); built. A lost wall gets a panel from the bottom with the score and the climbs that take it back (modeled on Stryde's "Take it back"); built.
It opens from the alert or the inbox, once per alert. Known: after a change of scoring rules it can say somebody "took" a wall they only hold.

**Which climbs would win a wall (settled from research, 2026-12-29; built):** up to one grade above the climber. A climb two above usually pays the same,
and each V grade takes about three times as many tries (Drummond and Popinga, arXiv 2111.08140, 100 climbers' logbooks). Check it against our own logs once
tries are counted. One send: every climb that does it alone. Two or three: the easiest set that does it. Never counts a try bonus, so it is always true.

**A safe period after a capture: none for now (2026-12-29).** Research does not settle it; no published test was found. Simulated with walls re-set in turn, 60 climbers,
guessed habits:

| | none | 1 day | 2 days | 3 days |
|---|---|---|---|---|
| Walls changing hands per week | 11.8 | 10.2 | 9.4 | 8.7 |
| Times a week somebody scores enough and is told no | 0 | 4.4 | 8.1 | 11.0 |
| Climbers who take a wall in 8 weeks | 70% | 68% | 65% | 63% |

In the first run (all walls set on one day) a safe period also cut walls lost before their holder came back, from 47% to 22% at 3 days. Ask friends on staging how losing one the same day feels. If it
stings, try 1 day, and only for walls taken from somebody.

Choices waiting for the owner: `docs/plan/taste-list.md`.

## Order (proposed)

1. **The rules:** scoring and ties are decided. Attempts are built. No safe period for now.
2. **The target:** what it takes to win a wall, shown on the wall.
3. **Coming back:** what changed, and the alert that brings you.
4. **First day,** and something to win for climbers who rarely hold a wall.
5. **Re-set day:** how a wall ends and starts again.
6. **Trust.**

Each one: decide it with a mock-up, build it on the real map, then the next. Staging with friends comes after 3.
