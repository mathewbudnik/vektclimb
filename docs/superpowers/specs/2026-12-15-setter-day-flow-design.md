# Setter day flow: the map board, grown

Status: revised 2026-12-15 after four rounds of clickable mock-ups; approved by the owner the same day.
The first version of this doc (approved earlier the same day) is replaced: its tap menus, Swap action, day summary
chart, warm-pair mark and single Publish day did not survive the mocks. The mock this doc describes is
`docs/prototypes/setter-day-flow-2026-12-15/r4/` (version A). It builds on the map board already on branch
`claude/setter-map-board-068119` (`apps/web/src/setter/board/MapBoard.tsx`, `mapSpots.ts`).

## Why

The setter side should be "a high quality whiteboard": a setter looks at the map, taps a few things, and within 10 to
15 seconds knows how everything works. It runs on a phone, often one-handed. The owner's words across the mock rounds:
no sheets, lists or menus; everything on the map; no one-line messages that read like AI directions; it has to match
how the crew actually runs a day, not just have working buttons.

## The day (confirmed by the owner, 2026-12-15)

1. Before 7 a.m. any setter picks today's walls on the map (oldest first) and starts the day.
2. Each wall is cut evenly into sections of about four, one per setter.
3. You tap an open section on a wall to take it. Everyone sees who is where. Tap "You" to give it back.
4. Your grades come from the whiteboard: the gym's curve minus what is still up.
5. You pick a colour for each.
6. You mark a boulder finished when it's done, any time of day.
7. Anyone can change a grade or colour. Hold a boulder and drag it onto another to swap them.
8. When every boulder on a wall is finished, that wall is published on its own, in its wall colour.

Each setter picks their own grades (owner, 2026-12-15: version A of round 4, not grades dealt on taking a section).

VEKT's walls are not Plastic's zones, and the two flows differ. Every VEKT wall published here must correspond to the
right Plastic zone (set), because the Send to Plastic work on `claude/priceless-carson-c66ec6` copies a published wall
into Plastic zone by zone.

## Goals

- One screen for the whole day: the gym map. No sheets, lists or menus over it; the one panel is the grade and colour
  panel docked at the bottom while you're on a boulder.
- Learnable in 15 seconds. Tap a section to take it, tap a boulder to work on it, hold a boulder to lift it.
- Grades are separate buttons, one tap each. V0 to V8, where nearly every boulder is, get one full row; V9 to V13 (about
  7% of the curve) are a short line of small numbers under it. Under each common grade, one dot per boulder still needed
  (up to three; one amber dot when over plan). Colours are one tap. Never a stepper or a wheel. (Owner, round 6: "A, with
  the liquid glass from C", see `docs/prototypes/setter-day-flow-2026-12-15/r6/index.html#a`.)
- State is shown on the things themselves, never in a message: open sections pulse until you have one, "Open" turns to
  "You", a tick pops onto a finished boulder, swapped boulders slide into each other's places, Finished stays dim until
  the boulder has a grade and a colour, a published wall's pin fills with its wall colour and says "up".
- Nothing ever blocks an ordinary flexible day. Over-plan grades are allowed and only counted.

## Non-goals

- Toasts, hint captions, help bubbles or any instruction line (owner: "stupid one-liners").
- A Swap button or tap-then-tap swap. A swap is hold and drag.
- A grade chart or bank graphic. Rejected three times; "N still needed · M over plan" in the header is the summary.
- Warm-next-to-warm flags. "People know"; not surfaced at all.
- Indigo anywhere on the setter day.
- Grades dealt when a section is taken (round 4 version B; the owner picked each setter picking).
- Ropes. This is the boulder day. The climber map is unchanged.

## Anti-goals (failure even if it works)

- Looks like the boards the owner rejected on 2026-12-15: cramped, weird little graphics, low-effort curve, too many
  buttons, boring.
- Boulders stacked in two rows or diagonally on a wall. They sit one after another along the wall with real space
  between, as on the real wall.
- A wall top that loses its wall colour when the wall is opened.
- Any flow that stops a setter with "you can't do that" on an ordinary day.

## Constraints

- Hard rules in `CLAUDE.md`: Plastic and Kaya must not break; no deploy, push, merge or remote migration without the
  owner's yes. A worker or D1 change gets a local migration only.
- Look: dark only, Remix icons, button words at weight 500, no dropdowns, no pill walls, glass on controls. Colour rule
  (owner, 2026-12-15): an action that belongs to one wall is a filled tile in that wall's family colour, built like the
  climber side's Sent tile (`GlassTile` fill: `background: fillFor(gym, wall)`, text `ON_ACCENT`). A gym-wide action
  (Start the day) is the same tile in the app's white. Boulder caps keep the wall colour when focused.
- Phone first at 390 px; desktop must also work.
- Reuse the existing worker routes and data (below). The map stays `GymFloorMap` in map-first mode.

## Approaches

- **A. Grow the map board on this branch (picked).** Today's planned climbs are the whiteboard: a planned climb with no
  grade yet is a boulder still to grade, and "still needed" is worked out live from the curve, not stored. Sections are
  the existing stretches. Trade-off: the whiteboard stays tied to planned climbs.
- **B. Rebuild the day around a separate bank.** Needs worker changes and a migration, and the publish and Plastic code
  expects planned climbs. Rejected: risk to the Plastic rule for little visible gain.

## The screens

**Picking today's walls (step 1).** The gym map with the oldest walls already lit, enough for the crew (about four
boulders a setter). A pin on each lit wall shows its age ("7 wk"). Tapping a wall lights or unlights it. One white tile:
"Start the day · 3 walls · 34 climbs". Starting the day strips those walls in VEKT (the holds are already off).

**The gym during the day.** Header: "Today · 3 walls · 1 up" over "16 still needed · 2 over plan". Each of today's walls
has one pin: "2 open", "you · 11/13 ✓", "ready" (ringed in its wall colour) or "up" (filled in its wall colour).

**A wall.** Tapping a pin opens the wall, framed so every grade is readable. A long wall opens on your section (or its
start) and you drag along it. The wall top keeps its colour. Boulders sit one after another along the bottom of the
wall; the front face of a U-shaped wall gets its own line. Dashed dividers split the sections; one label under each says
"Open" (dashed, pulsing until you have a section), "You" (white) or the setter's initials.

**Your boulder.** Taking a section selects your first boulder and opens the panel: a small copy of the boulder in its
colour (with the owner's initials if it isn't yours) and Finished; V0 to V8 as one row of nine glass buttons (54 px tall,
14 px corners, 19 px numerals) with the still-needed dots, and V9 to V13 as a small row under it; the nine colours. Tap a grade, tap a colour, and the selection moves on to your next boulder without
a grade and colour. Tapping any boulder on the wall, anyone's, opens the panel on it.

**Hold and drag.** Hold a graded boulder about a third of a second: it lifts and follows the finger, the boulder it would
trade with shows a dashed ring, and on release the two trade grade, colour and finished, sliding into place. A quick
drag that does not hold moves the map. Near the side of the screen the map slides along so a boulder can travel the
whole wall. An empty or open spot can't be lifted.

**Publishing a wall (step 8).** When every boulder on a wall is finished, the wall's pin says "ready" and the wall shows
one tile in its wall colour: "✓ Publish Hummingbird 9 · 14". It puts that wall up on its own.

## Claude's calls (owner can veto)

- **Sections stay the existing stretches for now** (revised while planning): a 13-boulder wall with stretch size 4 is
  4/4/4/1, not the mock's 5/4/4. Even sections looked small in the mock but the stretch size runs through about ten
  files (claims, places, rope anchors, the day checks, the drag rules), so it is its own follow-up, not part of this
  build.
- **Taking a second section** gives back your first one if none of its boulders is finished yet; if one is, you hold
  both.
- **Give back** empties the section's grades, colours and finished ticks, and the label goes back to "Open". A section
  with a finished boulder in it can't be given back by tapping "You".
- **Finished is not a lock.** Anyone can change a finished boulder's grade or colour, or swap it.
- **Publish is per wall and needs every boulder on it finished.** This replaces the earlier Publish day with held-back
  boulders: an unfinished wall stays on the map as "11/13 ✓" until it is done, so a boulder can't quietly miss the
  climber map.
- **Who may publish:** any setter (the existing `/sets/:id/publish` route allows staff; with every boulder finished there
  is no one else's unfinished climb to refuse on).
- **Fill-ins and adding a spot** (from the first version: a single boulder on a live wall; more spots than came off) are
  still wanted but were not in the mocks. They come after this flow, each with its own small mock.
- **Haptics:** a light tick on lift, on swap and on finished.

## Built on what exists

| Need | Existing piece | Change |
|---|---|---|
| Strip today's walls | `POST /climbs/strip` | none expected |
| Plan the stripped walls from the curve | `autoPlan` (`apps/web/src/setter/autoPlan.ts`) + `PUT /gyms/:slug/day/:date` | call it for the walls just stripped, only |
| Sections, take, give back | `POST /sets/:id/stretches/:n/claim`, `/release`; `sectionsFor`, `placeInSections` | none |
| Grade and colour | `PUT /climbs/:id/pair` | any setter of the gym, not only the holder (anyone edits anything) |
| Swap | `POST /climbs/swap` | any setter; a new `what: 'all'` trades grade, colour and finished in one write |
| Finished | the existing Complete status (5) | a small route to set or clear it alone, open to any setter |
| Publish a wall | `POST /sets/:id/publish` | none expected |
| Still needed / over plan | `autoPlan`'s `need` and `after` | compute live for the header and the grade buttons |
| Copy a published wall into Plastic | Send to Plastic, branch `claude/priceless-carson-c66ec6` (not merged, not deployed) | its own project |

## Order of work (each lands on its own, small commits)

1. Boulders in one row along the wall; wall tops keep their colour; section dividers and labels.
2. Pick today's walls and Start the day (strip, then plan the stripped walls).
3. Take and give back a section.
4. The grade and colour panel with live still-needed dots, auto-advance, Finished.
5. Hold and drag to swap.
6. Publish a wall in its wall colour; pins and header counts.
7. No messages: remove the board's toasts and hint lines, add the in-place cues.

Each step is checked at 390 px and desktop with the Playwright click-through against the mock API, and screenshots go
to the owner. Hold and drag also needs a check on a real phone.

## Risks

- `PUT /gyms/:slug/day/:date` replans by colour and grade. A replan after setters have painted could collide with their
  paint. Planning must touch only the walls just stripped.
- Hold and drag versus panning the map: a shaky finger during the hold can turn into a pan. Tune the hold length and
  movement slop on a real phone.
- Publishing a set replaces the wall's live set (`publishSet`), which is right for a reset. Fill-ins must not go through
  it (the first version of this doc, in git history, has the fill-in worker change).

## Left to the builder

Exact hold length and movement slop (start near 320 ms and 8 px), animation curves, haptic strength, and how the grade
buttons show over-plan counts.
