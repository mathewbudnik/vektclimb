# Divisions: the nine-floor ladder and weekly zone podiums (design, 2026-11-25)

Amends `2026-11-25-divisions-league-design.md`. Everything there stands unless this doc changes it.

## Why
The owner wants Divisions to work like Duolingo's league path: if you keep climbing, you rise, and
falling is rare. Zone battles on the map should feed that climb. Finishing 1st, 2nd or 3rd in a zone
earns XP, and XP is what moves you up the floors. Taking part is optional: sends alone still move you up.

Three things stay separate (owner, 2026-11-25):
- **Divisions:** the weekly league path (this doc).
- **Zone podiums:** 1st/2nd/3rd in a zone each week. They pay XP into Divisions (this doc).
- **Style mastery:** the style ribbon ("DNA strand"). Not in this doc, and it no longer uses metal names.

## Decided (owner, 2026-11-25)
1. **Nine floors:** Bronze, Silver, Gold, Platinum, Diamond, Spectre, Jade, Sleepwalker, Alphane.
   The top four are real boulders. This replaces Sapphire and Ruby and the "start with 5" rule.
2. **Demotion as friendly as Duolingo's:** only the bottom 5 of a group of 30 drop. Players with no
   veks that week sit at the bottom, so they drop first. Nobody drops out of Bronze.
3. **Zone podiums pay every week.** The standings at the weekly reset decide 1st, 2nd and 3rd.
4. **Podium XP: 30 / 20 / 10** for 1st / 2nd / 3rd, in each zone on your tier's map.
5. **Guard:** you only place in a zone if you sent there that week.
6. **Payout approach A:** the weekly close pays podium XP into the week that is ending, then closes
   the groups. The Sunday-night fight counts toward that week's promotion.
7. **The app's look follows the highest floor you have reached.** Your badge shows this week's floor.
   The look itself (accent colours, badge art) is parked for the art phase (see Non-goals).
8. **Podiums are named by place, not metal:** "2nd at Portside". Bronze, Silver and Gold now mean
   only league floors.

## Approaches considered (payout timing)
- **A. Pay just before the week closes (picked).** One job in a fixed order, idempotent. The Sunday
  fight counts toward the week it happened in.
- B. Pay into the new week. Simpler to order, but the reward lands a week late and feels unrelated.
- C. Live podium XP that moves with the standings. Visible all week, but XP that is taken back is
  confusing, and Duolingo never removes XP.

## The ladder

| Floor | Name | Share promoted (group of 30) | Demoted |
|---|---|---|---|
| 0 | Bronze | 2/3 (20) | none |
| 1 | Silver | 1/2 (15) | 5 |
| 2 | Gold | 1/2 (15) | 5 |
| 3 | Platinum | 1/3 (10) | 5 |
| 4 | Diamond | 1/3 (10) | 5 |
| 5 | Spectre | 1/4 (7) | 5 |
| 6 | Jade | 1/5 (6) | 5 |
| 7 | Sleepwalker | 1/6 (5) | 5 |
| 8 | Alphane | top floor, none | 5 |

- **Config:** `floors` holds the nine names. `upShare` gets 8 entries:
  `[2/3, 1/2, 1/2, 1/3, 1/3, 1/4, 1/5, 1/6]` (my call: generous low down, tight at the top, the same shape
  as Duolingo).
- **Demotion count:** `downShare` changes from 0.25 to **1/6**, rounded down, so 30 → 5, 12 → 2 and
  6 → 1. The small-group rule stays: with 5 or fewer in a group, nobody goes down.
- **Unchanged:** 0 veks can't go up, ties go to whoever reached the total first, one floor per week at
  most, and the inactive rule. Alphane is at least eight weeks from Bronze.
- **Existing rows:** floors are stored as indexes. Rows on floor 3 or 4 (Sapphire, Ruby) become
  Platinum and Diamond, with no data change. Only local demo data has such rows today.

## Zone podiums

**What a zone is:** a map area (a region: "Zones 6–12", "Portside", "Arch"), on one tier's map.
These are the areas the map's area markers show. There are about seven per tier at SST.

**Who places:** sides are ranked the way `territorySummary` ranks an area's holder:
- most walls held in the area at that tier;
- on a tie, the previous holder keeps it, otherwise the side whose earliest-held wall was reached first.

1st, 2nd and 3rd are the top three sides that hold **at least one wall** there. A side holding no
walls never places, so an area with one holder pays only 1st.

**The guard:** a player is paid only if they have at least one counted send (`counts_for_territory`)
in that area, at that tier, with `effective_at` inside the week. A side that places but has no player
meeting the guard pays nothing. The place is not passed down to the next side, so the numbers on
screen stay the ones the map showed.

**Crews:** a side can be a crew. A crew's place pays **each member who meets the guard** the full
amount for that place. This is my call: it matches how a crew holds walls together, and the guard
stops idle members from collecting.

**Amounts:** 30 / 20 / 10 per zone per week. Sends pay 10 XP each today, so 1st is worth three sends.
A climber who places 1st in every zone at their tier earns about 210 XP, about a solid week of sends.

**When:** at the week's end (Monday 00:00 gym-local, the league's `weekOf` boundary). Standings are
computed **as at `endsAt`**: only ascents with `effective_at < endsAt`, with fade measured at `endsAt`.
That holds even if the close runs later, because the close is lazy (the cron or the first read).

**Where it's written:** `xp_ledger` rows with a new `kind = 'podium'`:
- `created_at = endsAt - 1`, so they fall inside the closing week's window;
- deterministic `id = podium:{gymId}:{weekStart}:{regionId}:{tier}:{place}:{userId}`, inserted with
  `INSERT OR IGNORE`, so a rerun never pays twice;
- `ref_id` = the same key without the user.

The column is plain `text`, so this needs no SQL migration. Only the Drizzle enum and the shared
types change.

**Order inside `closeWeek`:** pay podiums for that week first, then rank and close the groups. The
existing `result IS NULL` guard keeps the close idempotent. The podium inserts are idempotent through
their ids.

**Computing the standings:** the inputs (climbs, ascents, walls, regions, crews) are what GymRoom's
`loadContext` reads. Builder's choice: compute in the worker from D1 with the engine's `scoreLayers` and
`territorySummary`, or ask GymRoom for "territory at T". Either way, use the engine functions as they
are and the stored previous holders for ties. One new pure engine function, `zonePodium`, takes a
`Territory` area plus the layers and returns the top three sides with their places. It is unit-tested
on its own.

**Crew membership** is read as it is at close time. This is my call: crews change rarely, and storing crew
history isn't worth it for the pilot.

**Membership:** a podium payout to someone with no league row this week joins them mid-week, as a
send does (existing rule). In practice they always have a row, because the guard needs a send.

## On screen
- **Divisions board:** no change to rows. Veks already include podium XP.
- **Week result (Duolingo-style screen):** under rank and veks, one line per podium,
  "2nd at Portside +20". Up to three lines, then "+N more". This is my call: it shows the player why their
  zone fight mattered.
- **Area view of the map's sheet (`GymSheet`, `data-sheet-view="area"`):** the area's top three
  sides right now and what each place pays: "Pays Monday: 1st +30, 2nd +20, 3rd +10". One muted line
  explains the guard: "Send here this week to collect". The order comes from the payload's `counts`,
  ranked with `zonePodium`'s rule, so the sheet and the payout agree. Sides holding no walls aren't
  listed. This is what makes Sunday night a fight.
- **Divisions slabs (`Planes.tsx`):** nine slabs. The label column must fit "Sleepwalker", the longest
  name (`colW` was sized for "Sapphire"). Check at 390 px and desktop that the stack still fits above
  the board.
- **Floor picker:** nine chips. It scrolls sideways at phone width.
- **Badges:** placeholders (text plus the existing slab) until the art phase.

## Non-goals
- Badge art, the per-league app look, and its accent colours: a separate art-phase project. The
  concept board (`.superpowers/brainstorm/…/league-themes-v2.html`) is its starting point.
- Style mastery, and renaming its tiers away from metals. That belongs to the progression work.
- Any change to the bank, send XP, placement or territory scoring.
- Month-end podium trophies (dated titles). The rewards spec owns them and they're unchanged, except
  that they're named by place.

## Anti-goals
- A podium never pays twice for the same week, zone, tier and place.
- Podium XP is never taken back once paid.
- No one places in a zone they didn't send in that week.
- Podiums never outweigh climbing: at most about a week of sends' worth of XP.

## Left to the builder
- Whether standings are computed in the worker or in GymRoom (above).
- Copy wording within the lines above; the voice spec applies.
- Tests:
  - engine: `zonePodium` ranking, ties and the no-walls rule; `moves` with the new `downShare` (30 → 5,
    12 → 2, ≤5 → 0, floor 0 → 0);
  - worker: a closing week pays 30/20/10 before ranking, and the payout changes who goes up; the guard;
    a crew pays only members who sent; a rerun pays nothing new; a send after `endsAt` doesn't count;
  - e2e: nine slabs and chips at 390 px; the week result's podium lines; the area sheet's "Pays
    Monday" lines.
