# Copying a VEKT setting day into Plastic (row 1.31, gap G1)

Status 2026-12-15: dry run working against the live 2026-12-15 day; sender written and tested against a fake Plastic only.
Nothing has been sent to Plastic. The owner's hand reset has not been watched yet.

**First real test, done 2026-12-15 (owner's yes):** 5 ungraded (v?) Unassigned boulders added to Portside's live set
71454 through Plastic's own + button, in a browser the owner signed in to (no token on the laptop; the worker's secret
can't be read back). Plastic ids 2294893-2294897, all Not set, no dots, not published to Kaya
(`ledger-sst.json`). A passive recorder showed Plastic sent exactly
`createClimb {wall_set_id: 71454, circuit_id: 1440, grade_id: 16, anchor: null}` five times and no other write, the
same call the sender's `--mode live` makes. Before/after read of the set: 24 -> 29, none of the 24 changed or gone, the
only new ones are ours (`portside-test-2026-12-15-check.json`). Dots added the same evening (owner's yes) with Plastic's own
location map, one `updateClimb` per climb: 151,190.85 / 181,200.85 / 211,203.85 / 241,193.85 / 269,176.85, all still
Not set. A fresh read after a page reload, run through the sender's own `proveOnlyAdded`: the 24 climbs that were there
are unchanged, the only new ones are ours. Still untested against real Plastic: `createWallSet`. The 5 stay until
the owner deletes them by hand.

What the dot test taught:
- Plastic's own `updateClimb` sends more fields than the sender's echo: also `climb_type_id`, `wall_set_id`, `wall_id`,
  `thumbnail_url`, `video_thumbnail_url` (plus client-only `optimistic`, `__typename`). The sender should echo those too
  before its first real run.
- The dry run's planned dots for Portside (130,205 ... 280,185) landed on top of live climbs' markers; on a fill-in
  into a live set the planner must keep new dots clear of existing ones (20 px used here). After a full strip this
  doesn't matter.
- While one climb's dialog was open, three extra dot moves on that same climb were recorded before the intended click
  (likely clicks in the visible test window). Only our climb was touched; the last write set the final spot. Code: `tools/plastic-day/`.

## Findings first

- **Silver Street is run by VEKT on live** (`runByVekt: true` from `/api/setter/gyms/sst/admin/walls`, read
  2026-12-15). That contradicts STATUS, CLAUDE.md and gap G1, which all assume the Plastic copy still runs for it.
  With that flag the copy skips the whole gym, so anything set in Plastic by hand since then has not reached VEKT.
  Is it intended?
- **The candidate call is a new pending set per zone, and Publish Set on it replaces the whole wall.** Right after a
  full strip that is what a reset does. For a fill-in or a half-set zone it would wipe the climbs still up. The owner
  decides between this and adding climbs into the live set (below).
- **Pending only.** The dry run reads sets VEKT still has as pending. Row 1.31 says the send happens when the senior
  setter publishes the day, and VEKT's publish turns the set current. Before or after VEKT's Publish day is the
  owner's call; the filter changes only once that is answered.
- **"Taken", not "set".** The 4 Hummingbird 8 climbs have a spot and a setter but are VEKT status 1: taken, none
  ticked off yet.

Scope (owner, 2026-12-15): add only the boulders the crew set (grade, colour, zone, order along the wall) to those
zones in Plastic. No strip: old climbs are stripped in Plastic by hand. The owner reviews the result in Plastic and
presses Publish Set by hand. No setters, tags or status for now.

## How Silver Street resets in Plastic (read 2026-12-15)

- Each reset is a new wall set. Zone 2 has "Nov 15 Set", "Sep 14 Set", "Jul 22 Set"… and every climb of a set has
  that set's date: the climbs are made by the reset's count grid, then each one gets a dot and a status.
- Publish Set is `updateWall(wall_set_id)`: it points the wall at the new set, so the old set's climbs stop showing.
- A dot is Plastic's `location`: the string `"x,y"` in the wall's own 500x300 drawing (`util` `y_`/`I_`), the frame
  `toSnapshot` already reads.

## The calls: a candidate until the owner answers (exact documents from Plastic's own code, build 57945)

Read from Plastic's public JS (`WallResetView-57945.js`, `DateModal-57945.js`), not guessed:

1. `createWallSet(name, wall_id, date, set_immediately, notes, distribution, use_circuit_custom, competition_id,
   competition_round_id)`: Plastic's Full Reset. Sent with `set_immediately: false`, so it waits as a pending set.
   `distribution` is `[{ id: <circuit id>, grades: [{ id: <grade id>, count }] }]`.
   **Correction:** the 2026-12-09 rebuild map wrote this as `{circuit, grades[{grade, count}]}`; the reset form sends
   `id`, `grades[].id`, `count`.
2. `updateClimb(id, …all climb fields…)`: a full overwrite, as Plastic's own climb dialog sends it (`onUpdateClimb`
   merges the open climb with the change). The sender echoes every field from the climb `createWallSet` just made
   and changes only `location`.

3. `createClimb(wall_set_id, grade_id, circuit_id, circuit_custom_id, anchor)`: the + button on a wall page. The
   sender's `--mode live` uses it to add climbs straight into the wall's live set (they show at once as Not set; no
   Publish Set; nothing else on the wall changes). Capped at 10 climbs; reads the set before and after and fails loudly
   if any climb that was there changed or went.

Also seen and not used: `addToWallSet` (Fill-in).

Still to confirm by watching the owner do one by hand: the `date` format the form sends, whether sending only
non-zero counts is accepted (the form sends every colour and grade, zeros too), and that this is the owner's own way
to do a reset.

## Ids

`tools/plastic-day/sst-lookup-2026-12-15.json`, read from the Plastic web app's own responses in the owner's
signed-in tab: 25 boulder walls with their gym-map placement, 10 colours, 17 grades. VEKT's seeded walls are
`sst-w<Plastic wall id>` (Hummingbird 8 = `sst-w4494` = Plastic "Zone 8"). Colours match on exact hex (and second
hex). Grades map `V<n>` to Plastic's `v<n>`. A VEKT pin goes back to a Plastic dot by inverting `placeOnLayer`; the
dots for Hummingbird 8 land on Zone 8's wall face next to its current climbs. Anything that doesn't match exactly
(no colour, unknown grade, dot off the drawing, wall made in VEKT) is listed as not sent, never guessed.

## Dry run

```
npx tsx tools/plastic-day/dry-run.ts --day tools/plastic-day/sst-day-2026-12-15.json --lookup tools/plastic-day/sst-lookup-2026-12-15.json
```

`sst-day-2026-12-15.json` is the live day (`GET /api/setter/gyms/sst/day/2026-12-15`, read in the owner's session):
Hummingbird 7 has 15 planned grades and nothing taken.
Hummingbird 8 has 4 climbs taken (spot and setter, none ticked off) and 8 planned.
The dry run would make one pending "Dec 15 Set" on Zone 8 and write 4 dots: Green V0, Pink V11, Black V4, Purple V8,
left to right. 5 calls. Planned grades no one has taken are not sent (`--include-bank` sends them too, undotted).

## The sender's guards (`send.ts`)

- Separate from `apps/worker/src/plastic/client.ts`, which stays read-only. Three documents only (`createWallSet`,
  `createClimb`, `updateClimb`); any other name is refused. `--mode new-set|live` is required.
- A climb with no grade is skipped unless `--ungraded-as-unknown`, which sends it as Plastic's own v?. Never `updateWall`, strip, delete or `updateMultipleClimbs`.
- One wall per run: `--wall <id>` must be repeated in `--yes-add-to-plastic-wall <id>`.
- Before writing: refuses if that VEKT set is in the ledger, if Plastic's live set on the wall is not the one in
  the lookup (Plastic moved on: read the lookup again), or if the wall already has a set noted exactly "Added by VEKT
  from the <date> setting day" (the note the sender writes).
- One send per VEKT set: a day sent mid-way can't be topped up later by the same set; the rest goes in by hand.
- `updateClimb` only on ids the new set returned, echoing their fields; stops if Plastic changes a status.
- If the new set's climbs don't pair one-to-one with the plan by colour and grade, it writes no dots and stops.
- Ledger file: VEKT set → Plastic wall set, VEKT climb → Plastic climb, saved after every write.
- Token from `PLASTIC_REFRESH_TOKEN` in the environment only, never printed.

## G1: the copy from Plastic and a day run in VEKT

**What is true today.** Silver Street is run by VEKT on live (`runByVekt: true` on `/admin/walls`, 2026-12-15), so
the Plastic copy (`syncTurn`) already skips the whole gym. Nothing can overwrite or duplicate a VEKT day now. The
flip side: anything set in Plastic by hand does not reach VEKT.

**What would go wrong if the copy were turned back on** (`apply.ts`, `plan.ts`): after the owner publishes the sent
set, the wall list changes, the next turn reads the wall, and every Plastic climb looks new (VEKT's live climbs carry
VEKT ids, Plastic's carry Plastic ids). Most of VEKT's live climbs "vanish", so `planSync` marks the wall a reset:
VEKT's live set is banked and replaced by a copy. The same boulders exist twice in history, and any climb with no dot
in Plastic is dropped (`toSnapshot` skips climbs without a location).

**Plan.** Keep Silver Street run by VEKT for the trial. The send is VEKT → Plastic only, so Kaya shows the day, and
nothing flows back. Before the copy from Plastic is ever turned back on for a gym that also has VEKT days:

1. Keep the ledger in D1 (a `plastic_climb_id` on `setter_climbs`, written by the send), not a local file.
2. In `readState`, treat a VEKT live climb as known under its Plastic id when the ledger has one, so a published
   sent set reads as unchanged: no reset, no duplicates. Climbs the owner adds or removes by hand in Plastic come
   through as normal adds and removes.
3. Hold a wall from the moment a VEKT day strips it until Plastic's live set on that wall is the sent set (the wall's
   `wall_set_id` equals the ledger's). Held walls are skipped by `planSync` and left out of the "vanished" freeze
   count. A hold older than 7 days pushes the owner once ("Zone 8: the set sent to Plastic isn't published").
4. Per-gym `run_by_vekt` stays the switch for who is in charge; the hold is what makes a mixed week safe.

These are worker changes with a local migration only; none is needed for the one-wall trial.

## Open for the owner

- New pending set per zone (Full Reset, Set Immediately off, then Publish Set by hand), or `createClimb` into the live
  set (no Publish Set step, climbs show at once, nothing replaced)?
- Send before or after VEKT's Publish day?
- The climbs arrive in Plastic as Not set. Kaya's "Published to KAYA" needs status 5+, so they still need checking
  off in Plastic after Publish Set, as today. Sending status is a later yes.
- Silver Street being run by VEKT on live: intended for now?
