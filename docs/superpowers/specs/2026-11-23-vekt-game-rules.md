# VEKT game rules

Status: draft 1, 2026-11-23. Built from the brief, the flows and the rules backlog, then tested in a balance simulation over Silver Street's real climbs. Sections marked **Open** need the owner's call.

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

## 4. Laps (Open)

Laps decide whether output beyond your climbs-at-level counts. It's the hardest balance question the simulation found.

**The problem.** A keen duo putting out as much as a crew of six (about 130 sends a week each) runs out of new climbs at their level within one to two weeks. After that, their output earns nothing, so headcount wins by the back door: six people have six sets of unticked climbs. In the best setup without laps, the duo won 5 of 60 months.

| Option tested | Duo's month wins | Side effect |
|---|---|---|
| Laps don't score (current engine) | 5 of 60 | Output stops counting once you've ticked the set |
| Laps score 30% everywhere | 14 of 60 | **One grinder holds 15 walls**; the median player holds 0.2 |
| Laps score 30% for crew areas only | 21 of 100 | The machine still holds 12 walls, because laps keep its walls from fading |

**What the third row shows.** "Lap it again to keep it" (a lap refreshes your fade) is what lets a daily grinder hold everything they've ticked all month.

**Proposal to decide:**
- Laps score 30% (with the diminishing returns) **toward your crew's areas only**, never the wall race.
- **A lap refreshes your fade on that wall at most once a week.**
- This keeps the defend window, and the voice line "Lap it again to keep it" still holds. A grinder can no longer freeze the board.
- The once-a-week refresh **is not simulated yet**. It's the next test once the direction is agreed.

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

## 6. The gym title (Open)

- **Proposed rule:** a crew holding **4 of 6 areas** (60%+) at month end is the gym holder. Then the board resets clean.
- **Simulation:** with α = 1.0 and crew-only laps, someone takes the gym about 70% of months. **The crew of 6 takes it about 40% of the time.** Back to back, that's roughly 1 month in 6, which misses the brief's metric "no single crew holds the gym two months running".
- Requiring 5 of 6 areas barely changes who wins; it only lowers how often anyone does.

**Levers to choose from** (not simulated yet):
1. **Holder's handicap.** Last month's gym holder starts the next month as if holding one extra area, so overextension bites from day one. This works like a reigning-champion handicap.
2. **Title needs a margin.** 4 of 6 areas *and* the most total output.
3. **Accept it.** Let the pilot show whether a dominant crew is a problem in practice. Real crews may not be as balanced as the simulated one.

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
| Gym title | 4 of 6 areas at month end (Open: repeat-winner lever) |
| Month | Clean slate; titles and record stay |

## 8. Next tests (after the open calls)

1. Once-a-week lap refresh, against the machine scenario.
2. The chosen repeat-winner lever, over 2-month runs: how often does the same crew win twice?
3. Lopsided gyms: one crew of 6 strong climbers vs everyone else.
4. A quiet gym: 15 players instead of 40.
