# Setter tool: the auto pool (plan a reset from the gym's curve)

Date: 2026-12-09. Status: built (local branch claude/setter-auto-pool, 2026-12-10). The owner's request (from testing staging) was relayed by the parent session.

## The problem

Today, planning a reset in Plan a day (`PlanScreen.tsx`) means filling a colour × grade count grid by hand: purple V0–V12, V?, orange V0–V?, black, and so on. The grid starts as a copy of the climbs coming down (`prefillOf`). The owner called it "way too much and too tedious."

The crew already works from a curve. The head setter keeps target counts per grade, peaking around V3–V5. When a zone comes down, its climbs leave the curve, and the crew sets whatever refills it. The owner asked for exactly that: "Someone clicks a zone, plans a day, we automatically surface the boulders that need to be set, and then people pick from that pool of climbs."

## What Plastic does (checked read-only, SST, 2026-12-09)

- The targets are **absolute counts per grade** for the whole gym (`GradeTarget {grade_id, target}`). Walls can have their own targets too.
- The zone page's Gym tab charts all 297 climbs by grade, stacked by colour, with each target drawn as a circle. It flags the grades that are off: "v2 (33/28)" as a warning, "v9 (13/10)" and "v11 (2/4)" as alerts. A screenshot is in the shared notes as `plastic-zone6-gym-curve-targets.jpg`.
- A zone at SST is small. Zone 6 holds 6 climbs: V1, V3, V4, V5, V7 and V8, each in a different colour.
- Plastic never builds the set for you. The setter still fills the counts on the reset screen, which is the screen VEKT copied.

## What VEKT already has

- **Targets** (`TargetsScreen.tsx`): a weight per grade for the gym, and optionally for each wall. Admins edit them and any setter can read them. `expected()` scales the weights to any total, so entering Plastic's absolute counts gives the same curve.
- **Plan a day**: tap walls on the gym map to add them to the day. Each wall gets a count grid, and saving makes that wall's pending set for the date.
- **The day board** (`BoardScreen.tsx`): the pool of each wall's unclaimed climbs. Setters claim a stretch and place climbs from the pool. Its warnings already encode the crew rules: 4 different grades and 4 different colours per stretch, warm next to warm, red next to green.

So only one piece is missing: **filling the grid**. Everything after the save, including the pool, claiming and warnings, exists.

## The design

### 1. Where the curve is set

On Settings → Targets, as now, and only by admins (the head setter). Two changes:
- Rename the gym chart's heading to "Gym curve". Under it, show **standing vs target** per grade, the way Plastic's Gym tab does: bars for the climbs up now, a tick for each target, and the "short"/"over" words `gaps()` already writes.
- **Import the curve from Plastic.** The head setter's curve already lives there (`gradeTargets`). The live sync that already reads SST from Plastic, read-only with its own managed token, can read the targets too and fill VEKT's when VEKT has none. That makes it zero entry.
- A one-tap **"Use today's spread"** fills the targets from the climbs up now. It is for a gym that has no targets in Plastic either.

### 2. How the pool is worked out (pure, shared, unit-tested)

`autoPlan(day, wallIds) → Record<wallId, Counts>` sits next to `plan.ts`.

1. **Standing** = the climbs up now on every boulder wall **not** being reset that day, by their current grade. The day read (`day.ts`) already carries every wall's live climbs, so no new worker read is needed. Ungraded climbs ("V?", 15 at SST) count toward the gym total but toward no grade, exactly as `expectedOf()` treats "none". A climb regraded in VEKT counts at its new grade, so the curve moves week to week on its own. Walls already planned that day count at their planned grades.
2. **Size** of each wall's new set = the number of climbs coming down (its live count). The wall card has a stepper for it: one number, not a grid. This allows for the planned density cut.
3. **Want** = `expected(gymTargets, standing + new)`.
4. **Need per grade** = want − standing, floored at 0. The positive needs always add up to at least the day's new climbs, so trimming is the only case: the new climbs are shared out across grades in proportion to need (largest remainder), with ties going to the middle of the curve.
5. **Spread across the day's walls**: deal the needed grades out across the walls in grade order, round-robin, so each zone gets a low-to-high spread like Zone 6's V1–V8 rather than five V4s. **Rope walls** keep today's grid for now. Their curve uses route grades, and SST has none. A wall with its **own** targets (a kids' wall, a training wall) fills from its own curve first, and that fill counts as standing for the rest.
6. **Colours**: each climb gets a colour whose grade range covers it (colours have `gradeStart`/`gradeEnd`). On each wall, prefer colours not yet used there. Then prefer the colour least used at that grade across the gym, which keeps a balanced colour mix per grade. Ties go to alternating warm/cool in grade order, with black exempt. Climbs are not given positions: setters still place them, and the board's warnings judge the placement.

The output is the existing `Counts`, so Save, `lowerBlocked`, pending sets and the board all stay as they are.

### 3. Plan a day at 390 px

- Tap a zone on the map, and its card opens **already filled**:
  - **Zone 6 · 6 climbs [−][+]**
  - a row of pool chips (colour circle, grade inside), lowest grade first
  - one line on why: "Refills V4 (3 short), V5, V7. Gym after this day: on target." The words come from `gaps()`, against the gym after the day.
- The day's curve chart, already under the tabs, shows standing plus planned against the targets.
- **"Change counts"** opens today's grid for that wall, as the exception. "Use current set counts" (the old prefill) stays as a button inside it.
- Adding or removing a zone re-runs the auto fill for the untouched cards. A card someone has edited by hand is kept, and it gets a small "Edited" mark with "Refill from curve" to go back.
- Save, as now.

### 4. How setters pick

This is unchanged: the board's pool, as now. One addition is **"Take my stretch"**. It claims one stretch's worth of pool climbs in one tap: the wall's `stretchSize`, which is 4 for the crew today and never hard-coded. They are chosen to pass the stretch checks: grades spread out, all different colours, no warm pair. The setter can swap any of them in the existing sheet. Claiming one at a time still works.

### 5. Later (same view, not in the first build)

- **Mismatches** that stay up: a colour set outside its grade range, and a climb whose climber consensus sits a grade away from its set grade. They would show as rows under the curve with "Regrade" or "Reset next".
- A whole-gym "what to reset next" pick that combines age with curve need.

## Build order (each its own PR, from `origin/main`)

1. `autoPlan` (shared, pure) with tests: standing, need, the deal across walls, colours, own-target walls, and a gym with no targets (falls back to the climbs coming down, which is today's behaviour).
2. Plan a day wiring: cards filled on tap, the size stepper, the reason line, "Change counts" and "Refill from curve".
3. Targets: the "Gym curve" standing-vs-target chart and "Use today's spread".
4. "Take my stretch" on the board.
5. Importing Plastic's targets through the live sync, as its own small PR.

## Rulings (each reversible)

- **Weights are kept, not absolute counts.** `expected()` scales them to the gym's real size, so entering Plastic's counts gives the same numbers, and the planned density cut needs no re-entry. Cost if wrong: the head setter reads "weights" where Plastic says "targets". The screen can label them as counts.
- **"Changed grade" means VEKT's set grade**, which setters edit, and not climbers' consensus. Consensus goes to the mismatch list (§5).
- **The default size of a new set is the number of climbs coming down.**
- **Each zone gets a spread** (round-robin by grade), even when the gym's need is concentrated in a few grades.
