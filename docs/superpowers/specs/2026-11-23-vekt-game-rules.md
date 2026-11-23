# VEKT game rules

Status: draft 1, 2026-11-23. Built from the brief, the flows and the rules backlog, then tested in a balance simulation over Silver Street's real climbs. Laps, the gym title and the bounty were decided with the owner on 2026-11-23.

- Simulation: `rules/balance_sim.py`. Its last run is in `rules/balance_sim_output.txt`.
- Each scenario ran 100 simulated months.

## 0. What the simulation is, and isn't

**Input:** the 2026-11-22 Silver Street snapshot:
- 25 walls;
- 315 graded climbs (V? climbs graded from their consensus);
- the 6 areas the engine already draws from wall geometry.

**Simulated pilot:** 40 climbers, made up of:
- one crew of 6 regulars;
- a duo of keen climbers with high output;
- three trios;
- 23 solo climbers;
- in some runs, a "machine" (45 sends a session, 3 times a week) or a sandbagger.

**Levels** are drawn from where the gym's real ascents fall.

**Caveat.** The players are synthetic. The numbers are good for comparing rules against each other. They don't predict real behaviour; the pilot does that.

## 1. Level and divisions

**Level** is a V-grade, worked out from ticks and never declared, except for a first guess.

| Rule | Value | Source |
|---|---|---|
| First guess | "What do you usually send?" sets a provisional level | Flows |
| Placement | Level = your 4th-highest tick in the last 60 days | Engine `placement.nth 4` |
| Flash check | **New.** 8 ticks at or above level, 6 or more of them flashed: level goes up one | Simulation |
| Big jump hold | A tick 2+ divisions above you is held 24h before it counts | Engine `outlier` |
| Demotion lock | No demotion within 30 days of a promotion | Engine |

**Divisions: 4 bands. Base V0–2, Core V3–4, Prime V5–7, Apex V8+.**
- A wall is raced on its own in a division only if it has 3 or more climbs there. Otherwise it pools into its area.
- 5 bands don't fit Silver Street. With a V7–8 and a V9+ band, most walls would have under 3 climbs in the top two bands (18 and 23 walls of 25).
- Even with 4 bands, Apex has under 3 climbs on 17 of 25 walls. Apex is effectively raced by area, which suits a division with about 2% of the gym's ascents.
- Revisit when a gym sets more V8+.

**Simulation result (calibration).** Two sandbaggers were tested: a V7 climber who says "V4" and climbs normally, and one who only ever logs V4 and below to farm Core. **Both were moved to Prime by day 3**, the first by placement and the second by the flash check. The second held less than one Core wall before being moved. About 0.2 honest players a month (0.5%) got bumped a grade too high by the flash check. The 30-day demotion lock means that grade sticks, which is an acceptable cost.

## 2. Points for a tick

Points depend on the climb's grade relative to your level, not on the grade itself:

| Climb vs your level | Points | Flash |
|---|---|---|
| +2 or more | 180 | ×1.5 |
| +1 | 140 | ×1.5 |
| At level | 100 | ×1.5 |
| −1 | 50 | ×1.2 |
| −2 | 10 | none |
| −3 or below | 0 (XP only) | none |

- **One climb counts once per player per set.** Your first send of a climb scores. Sending it again is a **lap**; see section 4.
- XP is separate from territory: every tick earns XP, including warm-ups.
- **My call:** flash ×1.5 also applies above your level. The backlog only named "at level" and "one below".

## 3. Walls (the Me lens)

- You hold a wall in your division by having the **most points on it this month**.
- Ties go to whoever reached the score first. The simulation saw about 5 tied leads a month.
- **Fade:** a 96h shield, then your standing on that wall loses 10% a day until you tick there again. This is the engine's existing `shieldHours` and `fadePerDay`.
- **New set:** the wall's race restarts. The old set is banked to its holder.

**Simulation results:**
- **Most people hold something.** At month end, 40% of once-a-week climbers, 64% of twice-a-week and 77% of three-times-a-week climbers hold at least one wall. That's the "every session can count" promise kept.
- **Churn:** after the first 10 days, a wall changes hands about once a week. With 1–3 walls held, a typical player loses one or two a week, so the drama is there. The one-card-per-open attention budget is needed.
- **High output is rewarded but doesn't take over.** The 45-send machine holds about 3 walls; the median player holds about 1. The cap is the number of climbs at your level, not a rule.

**Diminishing returns:**
- Per-wall daily diminishing returns (100/100/70/50/35%…) **barely change territory**: the machine held 2.7 walls with it and 3.0 without. One-climb-once already stops grinding.
- **Recommendation:** keep diminishing returns for laps and XP only, not first ticks. A 50-boulder session of new climbs then shows in full, which is what the brief asks for.

## 4. Laps (decided 2026-11-23)

**The problem.** A keen duo putting out as much as a crew of six (about 130 sends a week each) runs out of new climbs at their level within one to two weeks. If laps don't count after that, headcount wins by the back door: six people have six sets of unticked climbs.

**The rule:**
- A lap scores **30%** of its tick value, with diminishing returns (100/100/70/50/35%… per wall per day).
- Laps score **toward your crew's areas only, never the wall race.**
- A lap refreshes your fade on that wall **at most once a week**, so "Lap it again to keep it" still holds.

**What the simulation tested:**

| Option tested | Duo's month wins | Side effect |
|---|---|---|
| Laps don't score (old engine) | 5 of 60 | Output stops counting once you've ticked the set |
| Laps 30% everywhere | 14 of 60 | One grinder holds 15 walls; the median player holds 0.2 |
| Laps 30%, crew areas only | 21 of 100 | Grinder holds 12 walls |
| **Laps 30%, crew areas only, weekly refresh (chosen)** | **17 of 100** | **Grinder holds 11 walls** |

**Accepted: the grinder.** The simulated grinder (45 sends a session, 3 times a week) holds about 11 Prime walls under any fade rule. They have genuinely ticked every Prime climb at the gym, so that's earned map control, not a loophole. It's the "most wanted" case the wall bounty (section 6) is for. Watch it in the pilot.

## 5. Areas (the Crew lens)

**Areas are fought across all divisions**, giving one colour per area on the crew map: 6 areas at Silver Street.
- Area score = the sum of the crew's members' live standings on that area's walls, in every division.
- Points relative to level make a V2 climber's at-level tick worth the same 100 as a V8 climber's.
- A solo climber is a crew of one.

**Why not per division.** Simulated with separate area races in each division (24 slots):
- the big crew topped out at 31%;
- **nobody won the gym in 60 months**;
- a duo could only ever reach the 1–2 divisions its members climb in, so it could never pass 50%.

Across divisions, the map also reads as one poster, which matches the Crew lens in the screens doc.

**Overextension.** A crew's score in every area is divided by `1 + α × (areas held − 1)`:

| α | Big crew's share of areas | Big crew's gym titles |
|---|---|---|
| 0 | 76% | 44 of 60 months |
| 0.25 | 53% | 30 of 60 |
| 0.5 | 47% | 28 of 60 |
| **1.0** | **41%** | **25 of 60** |

**Recommendation:** α = 1.0. It's the strongest setting tested, and it didn't make the board flip back and forth.

**Rejected: overextension for individual players** (the same divisor on walls). Holders flipped back and forth: 700–1,160 changes a month against about 320. That's noise, not a battle.

## 6. The gym title and the bounty (decided 2026-11-23)

**Title:** a crew holding **4 of 6 areas** at month end is the gym holder. Then the board resets clean.

**Back-to-back wins are allowed.**
- In the simulation, the crew of 6 takes the gym about 40% of months.
- The owner's rule: **don't punish the winners; give everyone else a reason to go after them.**
- Holders' scoring is never touched. Overextension is the only drag on them, and it applies to every crew equally.
- The brief's success metric "no single crew holds the gym two months running" is replaced by: **in bounty months, other crews go after the holders.**

**The bounty** borrows from proven patterns:
- Apex Legends' Kill Leader: the leader is publicly marked, and taking them down pays the taker.
- Boxing's lineal title: you become champion by beating the champion.
- The FA Cup's giant-killing: the upset is the story.

### Crew bounty

1. **When it goes up.** A crew wins the gym two months running. From the start of the next month, there's a bounty on them. It's announced once, as that month's opening headline on Map and the TV.
2. **It grows with the streak.** Bounty level = the holders' consecutive titles minus 1. Level 1 after two titles, level 2 after three, and so on.
3. **Taking an area off the bounty crew** pays every member of the taking crew (a solo climber is a crew of one):
   - bonus XP: 250 × bounty level;
   - a mark on their record: "Took Zones 6–12 off Low Tide."
   - It pays once per area per crew per month, so flipping back and forth can't farm it.
4. **Ending the run.** If the bounty crew doesn't win the gym that month, the bounty is **claimed** by the crew holding the most of their former areas at month end. Ties go to whoever took them first. Every member of that crew earns:
   - a dated title: "Ended Low Tide's run, March 2027";
   - an exclusive **bounty screen**: an earned finish, kept forever like the other earned finishes.
   - The claim shows on the month poster and as the next month's TV headline.
5. **Winners get theirs too.** Each extra consecutive month adds to the holders' permanent dynasty title ("Held the gym 3 months running"). A longer run means a bigger bounty and a bigger title to defend, so both sides have something to play for.

### Wall bounty (individual)

This extends the existing "dethrone (30+ days)" moment:
- A wall held by the same climber for **30+ days** carries a bounty mark in the Me lens.
- Taking it pays 150 bonus XP and counts toward a "Bounties claimed" record line and achievements.
- The holder loses nothing beyond the wall. The scar stays private as before.

**Not simulated.** A bounty changes who wants to climb where, not the scoring, so the simulation can't measure it. To read it in the pilot, compare the share of area flips that come off the bounty crew in bounty months with normal months.

**Touches other docs:**
- Voice lines: added to the voice doc.
- Map headline, TV and month poster: as described above.
- A bounty mark on the crew in Divisions' Crews view, and on walls in the Me lens.
- The bounty screen and titles: for the rewards catalogue.

## 7. Settled numbers

| Thing | Value |
|---|---|
| Divisions | Base V0–2, Core V3–4, Prime V5–7, Apex V8+ |
| Wall raced on its own | 3+ climbs in that division, else pooled into its area |
| Placement | 4th-highest tick in 60 days |
| Flash check | 8 ticks at or above level, 6+ flashed: level +1 |
| Outlier hold | 24h for ticks 2+ divisions up |
| Demotion lock | 30 days |
| Points | +2: 180, +1: 140, 0: 100, −1: 50, −2: 10, ≤−3: 0 |
| Flash | ×1.5 at or above level, ×1.2 one below |
| Counting | First send per climb per set |
| Diminishing returns | Laps and XP only: 100/100/70/50/35/25/18/13%, floor 10% |
| Shield / fade | 96h, then −10% a day |
| Crew size | Up to 6 (`CREW_MAX_MEMBERS` in shared is 8 and must change) |
| Areas | Across divisions; 6 at Silver Street |
| Overextension | α = 1.0 |
| Laps | 30%, crew areas only; a lap refreshes fade once a week per wall |
| Gym title | 4 of 6 areas at month end; back-to-back allowed |
| Crew bounty | Goes up after 2 straight titles; level = streak − 1; 250 XP × level per area taken (once per area per crew per month); claiming it earns a dated title and the bounty screen |
| Wall bounty | Wall held 30+ days by one climber; 150 XP to take it |
| Month | Clean slate; titles and record stay |

## 8. Next tests (with real players)

The owner's call: the simulation has done its job for now. Real pilot numbers come next. Simulation runs still worth doing later:
1. Lopsided gyms: one crew of 6 strong climbers vs everyone else.
2. A quiet gym: 15 players instead of 40.
3. Re-running everything on real pilot tick data in place of synthetic players.
