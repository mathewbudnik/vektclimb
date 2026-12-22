# The map is the setting board

Owner, 2026-12-15, after four mock-up rounds. The approved look is in `docs/prototypes/setter-whiteboard-2026-12-15/`
(`map-board-*.jpg` for the first pass, `edit-*.jpg` for the second). Owner: "this is what I'm looking for. It's like an
actual map, very simple. You pick your zone."

## What a setter does

1. Opens the setter side on the day. The gym map shows today's zones lit; the rest of the gym is dimmed.
2. Each lit zone's name carries the initials of the setters in it (up to 10+ setters at once, so who-is-where must read
   from the map, not from a list).
3. Taps a zone's name to take spots in it (four by default). Spots nobody has taken are dashed outlines on the wall,
   with no grade: boulders are not pre-placed or pre-graded.
4. Taps one of their spots: a small tray opens with a grade row (V0 to V10) and a colour row (warm, then cool, black and
   white). Picking sets that boulder's grade and colour.
5. Tap one of their boulders, then another of theirs: they swap places on the wall (grade and colour move together).
   Changing only a grade or colour is done in the tray.
6. Every boulder snaps to the wall line of its zone, evenly spaced in wall order. No free placement.

## Colour guidance (not a rule)

The crew aims to alternate warm and cool and not to stack warm colours (red, orange, yellow, pink) side by side. The
mix per setter varies (2 warm 2 cool, 3 and 1) depending on the neighbours. So nothing is blocked: two warm boulders
next to each other, including a neighbour from another setter, get a small amber dot and a one-line note
("Orange next to red: both warm"). Black is exempt.

## Who is who (owner, 2026-12-15)

- Each setter shows as two initials, first and last name ("JR"), so ten or more people stay readable.
- Each setter has their own colour, used for their initials bubble and the ring on their boulders. These colours must
  sit clearly apart from hold colours (red, orange, yellow, pink, blue, green, purple, black, white, and the
  salmon, teal and grey families): muted, mid-light tones, so a setter's ring never reads as a climb's colour.
  Assigned once per setter and kept.

## Look

- Marks are the climber map's own small grade squircles; no big tiles.
- Empty spot: dashed outline, no fill, no text. Black boulder: solid black with a bright white edge and white text,
  so the two never look alike.
- Yours: a ring in your setter colour. Selected: a white ring and a slight grow.
- Hold colours with clearly separated yellow (lemon) and orange (deep orange).
- No grade graph, Filter, Pool or Hands on this screen. The curve lives on its own page. Publish day is gone (D10): each set
  goes up whole from the setting day (`docs/plan/setting-day.md`). Send to Plastic is the one owner-only row in this
  board's ⋮ menu, shown only when the gym is run by VEKT.

## Still to settle while building

- How today's zones are chosen stays as approved on 2026-12-12 (someone taps them on the map before the day opens).
- Where two zones' walls run close together, light the zone being touched more strongly so it's clear which wall is
  which.
- Live updates between setters use the existing day and section data (`setter/board`, the worker's day routes).
