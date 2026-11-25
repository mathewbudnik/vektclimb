# Map area markers (short design, owner approved the mockup 2026-11-25)

Mockup: https://claude.ai/artifact/XnRndMx88cV6go3RDAaMfx

## Why
The map printed a tag and a state square on every wall plus an inked area name ("Arch and 3 more").
Nobody could tell what was happening. The owner wants simple icons someone can read at a glance,
and later avatars on the markers.

## What
- **One marker per area** (phone and desktop, not the TV):
  - a round badge with the holder's initial, filled indigo (you or your crew), red (a rival), or a dashed empty circle (open);
  - the area's short name under it in plain ink ("Arch", "Zones 6–12");
  - who holds it, in words, in the holder's ink: "You hold", "Low Tide holds", "Lou holds", "Open".
- **A status icon on the badge only when something is happening:** Phosphor duotone `sword` = contested (any wall in the area contested), `hourglass-medium` = fading (any wall fading, nothing contested).
- **Wall tags hide** on the whole-gym view. They show for the walls of a tapped area, and for a selected wall. The TV keeps its tags.
- **A Key button** next to Fit opens a small card with the five meanings.
- A tapped marker frames the area and opens the area sheet, as tapping the area name does today.

## Approaches
1. Markers per area, tags on tap (picked: least on screen, matches the mockup).
2. A "what's happening" line on top of the map (clear, but the map itself stays unreadable).
3. Only swap the squares for icons (cheap, still ~30 tags).

## Left to the builder
- The badge takes an initial now. It is a single component, so a later avatar image drops into the same circle.
- Placement reuses the area-label placer: marker plus two lines as one box, tried above the cluster first.
