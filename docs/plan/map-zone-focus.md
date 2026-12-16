# Climber map: zone names, numbers, and tapping a zone

Owner, 2026-12-15, using the map-first climber map (screenshots in the session; gym view shows counts beside each
zone's wall top, zoomed view shows "Hummingbird 12 · 8" style names).

## What's wrong

1. **Zone names sit in the wrong places.** The owner is sure several are mismapped. Likely cause (not yet proven):
   `apps/web/src/map/WallNames.tsx` places a zone's name around the bounding box of the whole wall (`placeLabel` tries
   the box's corners and sides). For long or diagonal walls (Hummingbird) the box's corner is far from the wall, so the
   name lands in empty floor or beside a neighbouring zone. Check first whether any names are truly wrong (compare each
   SST zone with Plastic's map in Chrome, read only), then anchor each name to its own wall line (near the middle of
   the wall's top edge, pushed off the wall), never to the box.
2. **Numbers with no meaning.** At gym zoom each zone shows a bare number (its climb count). Climbers don't know what
   it is. Give it a meaning on sight or drop it.
3. **Tapping snaps.** Tapping a zone jumps the camera there with no motion. It should glide (a short eased zoom, with
   reduced motion respected).
4. **No sign of what's selected.** After the tap, nothing says which zone you're on.

## What the owner wants on tap

The tapped zone lifts and highlights; the other zones don't (dimmed). Only that zone's climbs show; other zones'
climbs are hidden until you leave it.

## Where

Branch `claude/marks-steady` (worktree `.claude/worktrees/deploy-main-1215`, not pushed, not merged) has the latest
map work: counts beside each Plastic floor zone, squircle marks, floor outlines. Build on it.
