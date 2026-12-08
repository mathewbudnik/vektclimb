# Setter tool, round 2: the setting day

2026-12-06. The owner approved the scope and approach in conversation, then said to build overnight on sensible assumptions; the calls made without them are listed under "For the owner to correct". Starts from the owner's notes (`2026-12-06-setter-round2-notes.md`), the owner's account of how the Momentum crew sets (this conversation), and what other setting apps do (`2026-12-06-setter-apps-research.md`). Builds on round 1 (`2026-12-06-setter-round1-design.md`, PR #31).

## Why

The crew plans a reset on a whiteboard: a bell curve of grades and colours. Each setter takes a run of four boulders and sets them left to right. People walk to the hold room without saying what grade or colour they're taking, so the mistakes are found after the climbs are up:

- two climbs of the same colour and grade on one structure ("the orange V5 on the Geo... front or back?"),
- similar colours side by side (orange next to red; red next to green, which colour-blind climbers can't tell apart),
- three or four crimpy V7s in one set,
- the last setter left with V0, V1, V2, V3,
- nobody knowing who has what.

No setting app checks any of this, and none lets a setter claim a slot (research doc). In the 2026 setter ratings, spreadsheets beat every app. So the bar is the whiteboard: one glance, almost no typing, on a phone, one-handed.

The owner also wants one place any setter can open to see what's due: every wall has its own rotation (the top-out boulder is slow, the speed and training walls at Katy run for years), and the gyms have turnover quotas to hit.

The owner then widened the round: build the whole setting tool, with the features the other apps have, and audit it against them.

## Words

- **Wall**: one Plastic wall face ("Zone 15", shown as "Comp Wall 15"). Already a `walls` row.
- **Structure**: a named wall made of several walls ("Comp Wall", "Geo"), from `packages/shared/src/wallNames.ts`. A wall that isn't part of one is its own structure.
- **Slot**: one planned climb, a colour and a grade. A `setter_climbs` row with status "Not set".
- **Pool**: a planned set's slots that nobody has taken yet. This is the whiteboard.
- **Stretch**: one setter's run of boulders on a wall, four by default, set left to right. The crew calls this a "zone"; this doc doesn't, because Plastic's zones are walls.
- **Hand**: the slots a setter holds in one stretch. A setter with two stretches has two hands, and each is checked on its own.
- **Setting day**: every set at a gym that shares a set date, pending or already published. A wall stays on the day's board after it goes live.

## Goals

A setter on a phone, at a gym run in VEKT, can:

1. Open **What's due** and see every wall ordered by how far past its rotation it is, and today's setting day.
2. **Plan the day**: pick the walls being reset and fill each one's colour × grade grid while watching the bell curve against the target, with duplicates flagged as the numbers change.
3. Open **the board** for the day: every wall being set, its stretches left to right, who holds each, what's in the pool, everyone's hand, and the warnings. It updates for the whole crew without anyone refreshing.
4. **Claim a stretch**, then **take slots** from the pool into it, picking a style with one tap. A slot or stretch someone else holds can't be taken.
5. See a warning before a pick that clashes with a neighbour, duplicates a colour and grade on the structure, repeats a grade or colour in their hand, bunches their hand, leaves a bad remainder for the others, or adds to a same-style cluster.
6. **Finish a climb at the wall** from one sheet: tap its spot, tap style chips, done. Tag many climbs at once.
7. Set **spread targets** for the gym and for a wall, and see where a plan misses them.
8. Head setters: a **calendar** of resets weeks ahead, setters' days off, and a **task list** (strip, wash, inspect).
9. Head setters: **reports** on what each setter set, the gym's spread and styles, and how climbers sent, tried and graded each climb.

Then an **audit**: agents compare the built app, feature by feature, against the Plastic audit and the research doc, and write down what's still missing.

## Non-goals

- Rope routes (anchors, lead and top-rope). Katy waits; nothing here blocks it.
- Printed climb cards, "last chance to climb" messages, hold inventory, competitions, news posts, Kaya-style climber settings. They go on the audit's gap list, not in this round's build.
- Deploying, remote migrations, or switching a live gym off Plastic. Round 2 runs locally, like round 1.
- Any change to climber screens or the game.

## What must not happen

- Two setters hold the same slot or the same stretch. The server refuses the second one, every time.
- A warning blocks work. Every check is a warning a setter can read and ignore. The only hard stops are a taken slot, a taken stretch and a full stretch.
- The board needs a good connection to be safe. A phone that was offline for a minute must not be able to overwrite what happened meanwhile.
- The board is slower to read than the whiteboard.

## Approaches

1. **Extend round 1's climbs; the board refreshes by asking again (chosen).** A slot is already a `setter_climbs` row. It gains who took it, its stretch and its place in the stretch. A claim is one conditional write ("only if still free"), the same guard round 1 uses for stale edits. Phones re-read the board every 4 seconds while it's on screen. Least new code, nothing new to run, fine on gym wifi.
2. **The same data pushed over a socket.** Instant, but needs a new always-on room per gym. The climbers' `GymRoom` can't be reused: it is a cache of territory scores rebuilt from ascents. Worth adding later if 4 seconds proves annoying; the data model doesn't change.
3. **Separate "setting day" tables turned into climbs at publish.** Cleaner separation, but two copies of every climb to keep in step, and round 1's wall and climb screens wouldn't see planned work.

The owner left the how to me and didn't object to 1.

## Design

### Data (one migration per stage; take the next free number at build time, round 1 holds 0035)

| Change | Holds | Stage |
|---|---|---|
| `setter_walls` (new) | `wall_id` (PK), `rotation_weeks` (null = the gym's `stale_weeks`), `stretch_size` (default 4), `grade_targets_json` (null = the gym's) | 1, 5 |
| `setter_gyms.grade_targets_json` | The gym's target share per grade, as whole-number weights (`{"0":2,"1":4,...}`) | 5 |
| `setter_colors.family` | `warm`, `cool` or `neutral`. Filled on migration from the colour's name (table below); editable | 2 |
| `setter_color_clashes` (new) | `gym_id`, `color_a`, `color_b` (ids, a < b), `reason`. Seeded with red/green where both exist | 2 |
| `setter_stretches` (new) | `set_id`, `n` (0 = leftmost), `staff_id`, `claimed_at`. Primary key (`set_id`, `n`) | 3 |
| `setter_climbs.claimed_by`, `claimed_at`, `stretch`, `pos` | Who took the slot (a `setter_staff.id`), and where it sits: stretch number and place in it (0 = leftmost). All null while the slot is in the pool | 3 |
| `setter_tasks` (new) | `id`, `gym_id`, `wall_id` (optional), `kind` (`strip`, `wash`, `inspect`, `other`), `title`, `due_day`, `assignee` (staff id, optional), `done_at`, `done_by`, `created_by`, `created_at` | 6 |
| `setter_days_off` (new) | `staff_id`, `day` (`YYYY-MM-DD`) | 6 |

Default families by colour name (my call; the head setter can change any of them): red, orange, yellow, pink → warm; green, blue, purple, teal → cool; black, white, grey, brown/wood, and any unrecognised name → neutral. Neutral colours never trigger the family warning.

Taking a slot also writes the taker into `setter_ids_json`, so round 1's wall, climb and Assignment screens show the setter with no change. Statuses 2–4 stay untouched; a claim is its own fields.

A planned style is the climb's ordinary `tags_json` with one tag in it. No new column.

### The checks (`packages/shared/src/setterChecks.ts`)

One pure module, used by the plan screen, the board and the worker. The worker runs it and sends the warnings with the board, so every phone shows the same list. The same functions run in the browser against "the board if I took this" to warn before a pick.

Each warning is `{ kind, slotIds, staffIds, text }`. The thresholds are my calls and sit in one constants block.

| Kind | Fires when | Scope |
|---|---|---|
| `duplicate` | Two or more climbs share a colour and a grade (every colour, black included) | One structure, counting the day's slots plus live climbs on walls of that structure that aren't being reset. Covers "front and back of Geo" because both sides are walls of one structure |
| `same-colour-neighbour` | Two neighbouring climbs have the same colour. A neutral colour (black) is an exception: two blacks side by side are fine | Neighbours, below |
| `family-neighbour` | Two neighbours are both warm or both cool | Neighbours. Neutral is exempt |
| `clash-neighbour` | Two neighbours are a pair in `setter_color_clashes` | Neighbours |
| `hand-repeat` | A hand has the same grade twice, or the same colour twice (a neutral colour such as black can repeat) | One stretch |
| `hand-bunched` | A full stretch spans fewer grades than it has places (for 4 places: V0–V3 spans 3, so it fires; V2/V4/V6/V8 spans 6) | One stretch |
| `bad-remainder` | After a pick, the pool on that wall has n ≥ 2 graded slots left and they span fewer grades than min(n, the wall's stretch size): V0–V3 (4 slots, span 3) fires, V0 and V4 doesn't, eight slots V0–V5 doesn't. Text: "What's left on Comp Wall 13 is only V0–V3" | One wall's pool; shown to the picker before they confirm |
| `style-cluster` | 3+ climbs of one grade share a holds or movement tag | The setting day. Terrain tags don't count: the wall decides those |

**Neighbours** are climbs next to each other in left-to-right order: place `pos` and `pos + 1` in a stretch; the last place of stretch `n` and the first of `n + 1`; and the last placed climb of one wall and the first of the next wall in the same structure, only when the two walls stand side by side (wall order differs by one; a wall with nothing placed between them breaks the pair). Wall order inside a structure is the order of `pieces` in `wallNames.ts` (Comp Wall 13 → 18); a wall outside any structure has no neighbours on other walls. This order is my call; if a structure's faces aren't numbered left to right, the owner corrects the table. Walls not being reset contribute their live climbs only to `duplicate`, since live climbs have no left-to-right order stored.

A neighbour warning names both setters ("Your green V3 is next to Jared's red V4"), and both see it on the board.

### Who can do what

As round 1: any staff member of the gym can plan, claim, take, release and finish. Admins also edit rotations, targets, colour families and clashes, days off for others, and can release or reassign anyone's stretch or slot. A setter can release only their own.

### Worker API (added under `/api/setter`)

- `GET /gyms/:slug/due`: walls with current set date, age in days, rotation weeks, days over or left, pending set date if any; plus how many walls are over. `rotation_weeks = 0` means the wall has no rotation: it sits at the bottom of the list and never counts as over. How the gyms' turnover quota is measured isn't known yet (owner: later), so no quota number is shown.
- `PUT /walls/:id/settings` (admin): rotation weeks, stretch size, grade targets.
- `GET /gyms/:slug/day/:date`: (the plan screen runs the checks in the browser from this one read, so there is no separate check route) the setting day. For each pending set on that date: wall, structure, stretches with holder, slots (pool and placed), and for the gym: staff, hands, warnings, a `rev` number. `?rev=` returns 204 when nothing changed.
- `PUT /gyms/:slug/day/:date`: save the plan: `{walls: [{wallId, distribution}]}`. It is the whole day, so the same call creates and edits. Per wall:
  - no pending set: one is created through round 1's set creation;
  - a pending set on this date: counts going up add pool slots; counts going down remove unclaimed pool slots of that colour and grade, and the save is refused, naming the holders, if that would need a taken slot;
  - a pending set on another date (from round 1's Reset screen or an earlier plan): it moves to this date and is then treated as above;
  - a wall left out of the list that has a pending set on this date: the set is deleted if none of its slots is taken, else the save is refused, naming the holders.
  The save is all-or-nothing across walls. Returns the plan's warnings. Fill-ins on a wall that stays up keep round 1's flow and aren't part of a day.
- `POST /sets/:id/stretches/:n/claim` (optional `{staffId}`: an admin assigns the stretch to an active setter of the gym; same conflict rules), `.../release`.
- `POST /climbs/:id/take` `{stretch, pos, tag?}`: only if the slot is unclaimed, the stretch is the caller's, and the place is empty. `POST /climbs/:id/release`. `POST /climbs/:id/move` `{pos}` inside the caller's stretch.
- `POST /climbs/tag` `{ids, add: [tags], remove: [tags]}`: bulk tagging. Each climb's version moves on.
- `PUT /gyms/:slug/targets`, `PUT /colors/:id` gains `family`, `GET/POST/DELETE /gyms/:slug/clashes` (admin).
- `GET/POST/PUT /gyms/:slug/tasks`, `GET/PUT /gyms/:slug/days-off`, `GET /gyms/:slug/calendar?from=&to=`.
- `GET /gyms/:slug/reports/setters?from=&to=`, `/reports/spread`, `/reports/climbs`.

A setter may hold more than one stretch (a second round of four once the first is done); nothing limits it.

An owner account (`OWNER_EMAILS`) with no staff row gets one, as admin, the first time it opens a gym in the setter app, so claims always key on a `setter_staff.id`.

**Round 1 routes and claims.** In a pending set:
- A slot's colour and grade change only through the plan. `PUT /climbs/:id` refuses a different colour or grade there.
- Only the holder or an admin may edit, strip or delete a taken slot. Pool slots are removed through the plan.
- `claimed_by` is the truth. The holder is always in `setter_ids_json`; the editor can add co-setters but can't remove the holder.
- Release puts the slot back in the pool as it was planned: holder and co-setters, stretch, place, style tags, spot and status are cleared.
Climbs in a current set keep round 1's rules.

**Publishing.** Round 1's publish puts every climb of the set on the climber map, blank ones too. Round 2 changes two things in `publishSet`:
- Order and default spots follow wall order: `stretch`, then `pos`, then `created_at` for slots never placed.
- When the set has slots that are in the pool or not Complete, the publish button asks: "Publish all 12" (round 1's behaviour, for crews who finish details afterwards) or "Publish the 9 finished" (the rest are deleted from the set).
The board keeps the wall after it's published, marked live.

Claims and takes are single conditional statements (`INSERT ... ON CONFLICT DO NOTHING` for a stretch; `UPDATE ... WHERE id = ? AND claimed_by IS NULL` for a slot) and report `taken` with the holder's name when they change nothing. Stretch count for a set is `ceil(slots / stretch_size)`.

### Screens (`apps/web/src/setter/`)

Look and shell as round 1 (VEKT tokens, sidebar on desktop, menu button on a phone). The setter app now opens on What's due.

| Route | Screen |
|---|---|
| `/setter/$gym` | **What's due.** Today's setting day at the top if there is one (walls, who's on them, slots left), then every wall, most overdue first: name, age, rotation, "9 days over" or "12 days left", pending date. Round 1's wall list is this list. Button: Plan a day. |
| `/setter/$gym/plan` | **Plan the day.** Date; pick walls (overdue ones first); per wall a colour × grade grid (round 1's grid, pre-filled from the wall's current set); a bell-curve bar chart of the whole plan with the target drawn over it; warnings under the chart. Save creates the pending sets. |
| `/setter/$gym/day/$date` | **The board.** See below. |
| `/setter/$gym/wall/$wall`, `/climb/$climb` | Round 1's, plus: multi-select gains "Tag"; the climb screen opens as the one-sheet entry for a slot the setter holds. |
| `/setter/$gym/targets` | Targets: weights per grade for the gym, optional override per wall, rotation weeks and stretch size per wall. |
| `/setter/$gym/colors` | Round 1's, plus family per colour and the clash pairs. |
| `/setter/$gym/calendar` | Month view of set dates, days off and tasks due. |
| `/setter/$gym/tasks` | Task list: open first, filter by mine, wall, kind; add, assign, tick off. |
| `/setter/$gym/reports` | Tabs: Setters, Spread, Climbs. |

**The board on a phone (390 px).** One wall per section, stacked; stretches scroll sideways inside a wall, leftmost first.

```
Mon 8 Dec · Comp Wall                    ⚠ 2
plan ▂▅█▅▃▁   target ╌╌╌        pool 9 left

Comp Wall 13
┌ 1 · Zach ──┐┌ 2 · You ───┐┌ 3 · open ──┐
│ 🟠V2  🔵V4 ││ 🟢V3  ⚫V5 ││            │
│ 🟡V6  🟣V8 ││ ⚪V6   +   ││   Claim    │
└────────────┘└────────────┘└────────────┘
Pool  🔴V4 🔴V7 🔵V1 🟢V5 🟣V3 …

⚠ Your green V3 is next to Zach's… (tap)
Hands  Zach 2·4·6·8 ✓   You 3·5·6   Jared –
```

- Tap an open stretch: Claim. Tap `+` in your stretch: the pool opens as a sheet, each slot marked if taking it would raise a warning (and which). Tap a slot, optionally one style chip (six holds, six movement), and it's placed. Two taps for a slot with no style.
- Tap a placed slot of yours: move left or right, change style, release, or open it to finish (the entry sheet).
- A slot's chip shows colour, grade, a small style mark once tagged, and a tick once its status is Complete.
- Warnings list at the bottom; tapping one highlights its slots. Slots with a warning carry a small mark.
- Desktop: walls side by side, hands in a right-hand column.

**One-sheet entry.** Opens over the board or the wall. Colour and grade are shown, already set. Tap the wall drawing for the spot (round 1's 3D view), tap style chips (all 18, grouped), Done: status becomes Complete and the setter's name is already on it. Notes, name, gem, benchmark, points and the risk/intensity/complexity scores are folded under More. A stale version reloads the sheet, as in round 1.

### Stages, one PR each, in order

| # | Stage | Depends on |
|---|---|---|
| 1 | What's due: `setter_walls`, rotation per wall, the due list, today's day summary | round 1 |
| 2 | Checks module, colour families and clashes, Plan the day | 1 |
| 3 | The board: stretches, claims, taking slots, hands, live warnings, refresh | 2 |
| 4 | One-sheet entry and bulk tagging | 3 |
| 5 | Spread targets (gym and wall), drawn on the plan and the board | 2 |
| 6 | Calendar, days off, tasks | 1 |
| 7 | Reports | 3 |
| 8 | Audit against the Plastic audit and the research doc; writes `2026-12-0X-setter-audit.md` with a gap list | all |

Each stage gets its own plan in `docs/superpowers/plans/`. Stages 5 and 6 can be built alongside 3 and 4 by separate agents: they touch different screens and tables (5 edits the plan screen's chart only after 2 has landed).

Base: `claude/setter-round1` (PR #31), which isn't merged. Each stage branches from the previous stage's branch and opens its PR against it, the way the 3D-walls PR stacked on round 1. If the owner merges round 1 first, the stages rebase onto `main`.

### Reports (stage 7), from data VEKT already has

- **Setters:** per setter in a date range: climbs set, sets worked, grade histogram, style counts, gems.
- **Spread:** the gym's live climbs by grade against the target, by colour, by style; per wall on tap.
- **Climbs:** per live climb: sends (`ascents`), tries (`climb_tries`), and the climbers' consensus grade against the setter's ("stiffness"). Sortable, so sandbags and climbs nobody tries stand out. VEKT has no rating of a climb; adding one is a climber-side change and goes on the audit's list.

No exports or emailed reports in this round; they go on the audit's list.

### Checks before a stage is called done

- Worker: vitest route tests on the in-memory D1 for every new route, including two staff racing for one slot and for one stretch (exactly one wins), and a stale phone's take being refused.
- `setterChecks`: unit tests for each warning kind at and around its threshold, neighbours across stretches and across walls of one structure, and neutral colours.
- Browser, against a local worker seeded with Silver Street and a planned setting day: two setters signed in in separate browser contexts (opening the climber map in the same context ends a setter session, see the 3D-walls note). One claims and picks; the other's board shows it within the refresh, and their attempt at the same slot is refused. At 390 px and desktop, light and dark, with screenshots of each screen's end state and a clean console.
- Typecheck and existing tests stay green; test runs that rewrite `docs/screenshots/` or the e2e fixture are put back.

## Left to the builder

Component structure, query keys, exact SQL, the bar chart's drawing, icons, empty states, how the pool sheet sorts, how hands are drawn, the calendar's layout, and wording of warnings (plain and specific: name the climbs and the setters).

## For the owner to correct

- Stretch size 4 everywhere, changeable per wall.
- Wall order inside each structure follows Plastic's zone numbers.
- The default colour families and the single default clash pair (red/green).
- The thresholds in the checks table.
- Any setter can plan a day and release only their own claims; admins can release anyone's.
- A setter can hold more than one stretch, and the hand checks run per stretch.
- Publishing a wall with unfinished slots asks "all" or "finished only".
- No turnover-quota number until you say how Momentum measures it; walls can be marked "no rotation".


## Changed during the build (2026-12-07)

The sections above are the design as approved. The build, its reviews and the audit changed these points; the code and `docs/overnight/2026-12-06-setter-round2-decisions.md` are the record.

- **rev** is a string built from separate counters and stamps, not a number. `PUT /gyms/:slug/day/:date` takes the `rev` the plan was loaded with and answers 409 `stale` if the day changed since. `GET /walls/:id` carries its own `rev` and 204.
- **One planned set per wall** is enforced by a unique index (migration 0041); a second answers 409 `pending_exists`.
- **Publishing:** "Publish the finished" answers 409 `nothing_finished` when nothing is finished and 403 `not_yours` (with the holders' names) when it would delete unfinished climbs another setter holds, unless the caller is an admin.
- **Checks:** a neighbouring pair gets one warning (same colour, then hard-to-tell-apart, then family); neutral colours are exempt from same-colour neighbour and the colour half of hand-repeat; walls are neighbours only when their order differs by one; a duplicate needs at least one planned climb; the remainder rule is span < min(n, stretch size).
- **Assigning:** an admin may claim a stretch for a named setter (`{ staffId }` on the claim route).
- **Board:** warning marks on chips are for neighbour and hand problems only; duplicates, clusters and remainders sit in a folded "Across the set" group. Chips name the colour.
- **Targets:** the expected spread uses largest remainder so it sums to the plan's size.
- **Added beyond the stage table (stage 8):** edit a set (`PUT /sets/:id`), retire a colour, gym default rotation (`PUT /gyms/:slug/settings`), wall screen refresh, read-only Colours and Targets for setters, calendar due marks, status change and "Hide finished" on the wall list.
- **Migrations:** 0036 walls settings, 0037 colour families and clash pairs, 0038 claims, 0039 gym targets, 0040 tasks and days off, 0041 one planned set per wall.
- **Not built from the design:** nothing in goals 1 to 9 was dropped. The separate `POST /day/check` route was never needed.
