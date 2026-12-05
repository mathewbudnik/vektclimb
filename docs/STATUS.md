# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-05.

## Live now

vektclimb.com runs `main` at `3633bd8` (worker version `792f2d88`).

- **Climber DNA on You:** the 3D cable helix, built from your own sends. Tap it to unravel it into one bar per skill; tap a skill to see its next step and links.
- **DNA names:** each climber is named after their strongest skill (Undertow, Fine Print, Stillwater...), or Compass when no skill leads.
- **Signed-out You:** shows the DNA of an example climber with a Sign in link.
- **Map:** each grade chip sits at its climb's Plastic spot.
- **Pad floors:** Silver Street and Memorial City draw their traced pads (imported to D1 on 2026-12-05). Pads are data in `gyms.pads_json`, not code: a deploy doesn't change them.
- **Memorial's 45 walls:** the two plain walls Plastic leaves out (Right 45 to Left Wing, Left 45 to Right Cave) draw as parts of the 45s (`walls.parts_json`, imported 2026-12-05).
- **Crew Map badges:** each section's badge stays on its own pad or floor, tested against the real wall shapes.

## In progress

| Work | Branch | State |
|---|---|---|
| Show the climbers' grade instead of "V?" on ungraded climbs in Base | `claude/ungraded-chips` (worktree `plastic-positions`) | Built and checked by the map session; not committed |
| Feed tab, Crew moved into Settings, private switch on You | `claude/feed` (worktree `feed`) | 18 commits, not merged; owner to decide whether to finish or drop |

## Next

- Check signed-in You on a real phone: the DNA should replace the old helix.
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
