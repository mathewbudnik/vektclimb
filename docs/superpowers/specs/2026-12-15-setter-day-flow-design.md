# Setter day flow: the map board, grown

Status: design, waiting on the owner's approval (2026-12-15). Builds on `docs/plan/setter-map-board.md` and the map board
already on branch `claude/setter-map-board-068119` (`apps/web/src/setter/board/MapBoard.tsx`, `mapSpots.ts`).

## Why

The setter side should feel like one clean product, the way Apple would ship it, not a stack of Plastic-shaped screens.
The owner calls it "a high quality whiteboard": a setter looks at the screen, taps a few things, and within 10 to 15
seconds knows how everything works. It runs on a phone, often one-handed, and nothing about it should need remembering.

Setting days are flexible. Headcount changes (7, 8, 10 setters), people set in several zones, someone adds one fill-in
boulder to a zone set last week, a great V5 stays a V5 when the curve wanted a V6. The app must guide and never block:
an unusual day must never leave a setter stuck.

## The day (owner's words, 2026-12-15)

1. **Morning.** The crew pulls every hold off the zones coming down. Only once a wall is bare does the head setter (or
   any setter) strip those zones in the app. Old and new climbs never mix.
2. **The bank.** Stripping a zone gives the day its bank: the grades the gym is missing against its bell curve. The
   head setter normally goes with the curve. It peaks around V3 to V5 and tapers hard; a few V10s and V11s, maybe one
   V12, never above V13.
3. **Setting.** Each setter sets about four boulders, so the day's size follows headcount (8 setters, about 32). Most
   days everyone sets side by side across 2 or 3 zones; some days one setter spreads across 4 zones or adds a single
   fill-in. Setters pick a zone, take spots, give each boulder a grade and colour from the bank, swap, move, and give
   spots back or leave a zone for another. Setters normally do not strip.
4. **The curve is a guide.** Any grade can be set. A deviation is just a grade change, and next week's bank makes up the
   gap on its own, because the bank is always the whole gym against the curve.
5. **End of day.** The head setter checks everything over, ticking each boulder off, then publishes. Ideally a setter
   ticks their own boulder off when they step off it; in practice (Plastic makes it awkward) the setter in charge does
   it at the end. Publish puts up what is ticked; the rest goes up later.
6. **Nothing gets lost.** A boulder that was set but never ticked off or published has gone missing from Kaya before.
   The whole set must be confirmed: anything set but not up keeps showing and keeps notifying until it is published.

## Goals

- One screen for the whole day: the gym map. Everything is done on it or in a small sheet over it.
- Learnable in 15 seconds. Every gesture answers: a tap shows a thing's actions, a hold shows its details and lifts it, a
  hold then slide moves it. No action needs a particular gesture: everything a slide does is also in the tap actions.
- The plan never blocks. Over-plan grades, warm pairs and empty spots are shown, never refused.
- Every grade curve anywhere shows set against needed, per grade.
- Plastic keeps working. This design adds no Plastic writes: VEKT's setter tool today never writes to Plastic (its
  Plastic client cannot send a change), and strip, plan and publish only run on a gym VEKT runs (`requireVektRun`:
  the practice copy, or an adopted gym). Writing a day to Plastic is gap G1 and row 1.31 of
  `docs/plan/screen-inventory.md`, a separate project (Claude's call after the builder check).

## Non-goals

- Picking zones or taking spots on a zone before it is stripped. The only exception is a single fill-in boulder on a
  live zone. (The idea of picking today's zones the night before was dropped.)
- A bank editor for the head setter. The curve's bank is the default; deviations are grade changes.
- Setter colours that never repeat. Past 10 setters, colours may repeat; initials tell people apart.
- Ropes. This is the boulder day; rope walls keep their current screens.
- Releasing this to climbers differently: the climber map is unchanged.

## Anti-goals (failure even if it works)

- Looks like the board the owner rejected on 2026-12-15: "doesn't feel clean... so many different weird little
  graphics... the bell curve graph looks really low effort... from a distance the map looks way too cramped... too many
  buttons whenever you're actually stripping."
- A setter marker that could be read as a climb colour.
- Any flow that stops a setter with "you can't do that" on an ordinary flexible day.
- Tool modes to remember (pick a tool, then tap).

## Constraints

- Hard rules in `CLAUDE.md`: Plastic and Kaya must not break; no deploy, push, merge or remote migration without the
  owner's yes. A worker or D1 change gets a local migration only.
- Look: dark only, setter indigo only for the one main action, no glow, Remix icons, button words at weight 500, no
  dropdowns, no pill walls (rows with a check list instead), glass on controls (`DESIGN.md`, memories of 2026-12-13 to
  12-15).
- Reuse the existing worker routes and data (below). The map stays `GymFloorMap` in map-first mode.
- Phone first at 390 px; desktop must also work.

## Approaches

- **A. Grow the map board on this branch (picked by the owner).** Keep the day's data model: today's planned climbs are
  the bank (a planned climb no one has taken is a grade still to set). "Any grade" already works because painting
  overwrites the planned grade. Short and over are worked out live from the curve, not stored. Trade-off: the bank stays
  tied to planned climbs, so an untaken grade shows as an unused planned climb rather than a plain count.
- **B. Rebuild the day around a separate bank** (counts per grade; a boulder exists only once someone takes a spot).
  Cleaner for fill-ins and odd days, but needs worker changes and a migration, and the publish and Plastic code expects
  planned climbs today. Rejected: it risks the Plastic rule for little visible gain.
- **C. Finish the clickable prototype first.** An order, not a design. Taken as a gate (Claude's call): nothing on the
  board is restyled or given new gestures until the owner approves the look in the other session's prototype
  (`docs/prototypes/setter-day-directions-2026-12-15/` on `claude/setter-feel`).

## What the owner decided

- Tap a thing, its actions appear (not tool modes).
- Hold about a second, then slide, like moving iPhone icons. A plain drag only moves the map.
- Every curve shows set against needed per grade.
- Strip happens in the app only after the holds are physically off. Strip anything, up to the whole gym; the app
  suggests zones by age.
- Bank = the gym against the curve; any grade allowed; grades V0 to V13.
- Take four is the default; a single spot and a single fill-in on a live zone are also needed; giving spots back and
  leaving a zone for another are needed.
- More than 10 setters is fine as long as nothing a setter shows looks like a climb.
- The head setter checks the day over and publishes the whole day.
- The action list (strip, take, grade and colour, swap, move, add a spot, give back; publish for the head setter) is
  fine.

## Claude's calls (owner can veto)

- **Zones have two states on the board:** live (old climbs, normal climb icons) and stripped (empty spots, then new
  boulders). There is no "coming down" state, since the app strips only bare walls.
- **Overview is calm,** like the climber map: at gym zoom, lit zones with one quiet count each (for example "8 of 12");
  spots, boulders and initials appear only once zoomed into a zone. Exact look follows the approved prototype.
- **Who holds a boulder** is shown by a small initials badge, not a coloured ring around the boulder, so a setter's
  colour never sits on a climb icon. The setter colour (`setter_staff.mark`, migration 0080) colours the badge only.
- **One warm-pair mark:** a single thin line between the two warm boulders, with the note in the bottom bar. Still a
  guide; black is exempt.
- **The tray** shows V0 to V10, with a last chip that opens V11 to V13. Grades still in the bank are marked with how
  many are left; picking a grade the bank didn't ask for shows "V7: 1 over plan" and goes through.
- **Fill-ins wait for publish:** a boulder added to a live zone stays off the climber map until the head setter
  publishes the day, like every other new boulder.
- **The day summary** opens from the gym (tapping the day's title or bare map). It lists, without blocking Publish:
  how many are set out of the day's total; empty spots, each tappable to fly there; the curve as set against needed
  (short or over per grade); warm pairs. One button: Publish day.
- **Anyone can strip** (every setter can edit everything, per the setter-side plan), but Strip lives on a zone's tap
  actions and the gym's, not on every boulder, so setters rarely meet it.

- **Spots are flexible (owner, 2026-12-15).** A zone's spot count is a starting suggestion, never a limit: the comp wall
  may take 80, 72, 64 or 20 boulders depending on the week or a competition. A stripped zone starts with as many spots
  as climbs came off it (Claude's call; `autoPlan`'s `sizeOf` falls back to the stretch size once a zone has no live
  climbs, so the strip-then-plan step passes the count that came off). Setters add a spot anywhere on the wall line,
  slide spots along it to space boulders as they like, and set outside the zone they took. Stripping 40 with 8 setters
  is normal: whatever is set goes up, the rest is dropped at publish, and the next bank catches up.
- **Ticking off (owner, 2026-12-15).** "Done" is one of a setter's tap actions on their own boulder, and the end-of-day
  check lists every set boulder with a tick, so the setter in charge can tick the rest. A tick is the existing Complete
  status (`publishCheck` needs status 5 or more, a grade, a colour and a spot).
- **Publish the rest, add later (owner).** Publish day puts up every ticked boulder (the existing route already holds
  the rest back and tells their setter and the head setters). Claude's call: a held-back boulder stays at the top of
  the day summary and sends one reminder each morning to its setter and the head setters until it is published, so a
  single boulder can never quietly miss Kaya.
- **Untaken spots at publish are dropped**, not held back and not kept for another day: the next strip's bank
  recomputes from the gym anyway (Claude's call after the builder check). Worker change: publish day deletes planned
  climbs nobody took or painted instead of holding them back with notices.
- **Give back of a painted boulder** empties the spot and resets that planned climb to the grade the gym is now
  shortest of, so the bank stays on the curve without storing the planned grade (Claude's call after the builder
  check).
- **Branch order:** this branch was cut from the unmerged `claude/setter-feel`; it merges after that one.
- **The gate holds UI only:** worker and logic work (strip-then-plan, the fill-in change, bank maths) may go ahead
  before the owner approves the prototype look; anything on screen waits.

## Actions, by what is tapped

| Tapped | Actions | Hold, then slide |
|---|---|---|
| Your boulder or spot | Grade and colour (tray), Swap with…, Move, Give back | lift; drop on a spot = move, on your boulder = swap |
| Someone else's boulder | Whose it is, its grade and colour (no writes) | details only |
| A stripped zone | Take four, Take one, Add a spot, Give back all mine here | hold on bare wall: add a spot there; slide a spot to respace |
| A live zone | Strip (says how many climbs come off), Add a boulder (fill-in) | — |
| The gym / day title | Strip zones… (rows sorted oldest first, with a check list), Day summary, Publish day | — |

Give back keeps nothing: the spot empties and its grade returns to the bank.

## Built on what exists

| Need | Existing piece | Change |
|---|---|---|
| Strip a zone or many | `POST /climbs/strip` (by ids or selector); a bare wall ends and banks its live set | none expected |
| Plan the stripped zones from the curve | `autoPlan` (`apps/web/src/setter/autoPlan.ts`) + `PUT /gyms/:slug/day/:date` | call it from the board after a strip, for the stripped zones only |
| Take four / take one | `POST /sets/:id/stretches/:n/claim`, `POST /climbs/:id/take` | none |
| Grade and colour | `PUT /climbs/:id/pair` | none |
| Move / swap | `POST /climbs/:id/move`, `POST /climbs/swap` | none |
| Give back | `POST /sets/:id/stretches/:n/release`, `POST /climbs/:id/release` | none |
| Fill-in on a live zone | `POST /climbs` adds to the current set and puts it live at once | **worker change:** add it held back (not live), and have publish-day put held fill-ins up via the per-climb publish path |
| Day check | `GET /gyms/:slug/day/:date/ready` | none |
| Publish day | `POST /gyms/:slug/day/:date/publish` (head setter = admin) | none |
| Short / over | `autoPlan`'s `need` and `after` | compute live for the summary and tray |

## Order of work (each lands on its own, small commits)

0. Gate: the owner approves the look in the prototype.
1. Look: restyle the board to the approved prototype (calm overview, badges not rings, one warm mark, the tray's look).
2. Strip on the board, then plan the stripped zones from the curve.
3. Bank-aware tray with V11 to V13 and "over plan".
4. Take one, fill-in on a live zone (with the worker change), give back.
5. Hold then slide to move and swap.
6. Day summary and Publish day.

Each step is checked at 390 px and desktop with the Playwright click-through against the mock API, and screenshots go to
the owner.

## Risks

- `PUT /gyms/:slug/day/:date` replans by colour and grade. A replan after setters have painted could collide with
  their paint. Strip-then-plan must touch only the zones just stripped.
- Publishing a planned set on a wall replaces the wall's live set (`publishSet`). That is right for a reset and wrong
  for a fill-in, which is why fill-ins need the worker change above.
- Publish day needs the admin role. A head setter without it can't publish; the summary must say so plainly.

## Separate project: write the day into Plastic (owner, 2026-12-15)

The owner wants an automation that copies a VEKT day into Plastic under their account, so the crew does no double work:
the crew sets in VEKT, the automation sets up the same reset in Plastic, the owner reviews it in Plastic and presses
Plastic's Publish by hand. This is its own project (gap G1 and row 1.31 in `docs/plan/screen-inventory.md`), not part of
this board. It needs: Plastic's reset mutations, learned by watching the owner do one reset by hand; the existing owner
token; a dry run that lists every change first; a guard that touches only that day's walls and only does what a wall
reset does by hand; the 90-minute copy from Plastic paused for those walls; and a first trial on one wall.

Narrowed by the owner the same day: the script does not strip in Plastic. It only adds the climbs the crew set (grade,
colour, zone) to those zones. Old climbs are stripped in Plastic by hand, picked out as now. Saved here to hand to its
own session.

## Left to the builder

Exact hold length (start near half a second, tune on a phone), animation and haptics, copy wording within the plain-words
rule, how the overview count reads, and the order of rows in the summary.
