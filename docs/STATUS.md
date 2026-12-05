# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-05.

## Live now

vektclimb.com runs `main` at `c9fd7fa` (worker version `cb1704b4`).

- **Climber DNA on You:** the 3D cable helix, built from your own sends. Tap it to unravel it into one bar per skill; tap a skill to see its next step and links.
- **DNA names:** each climber is named after their strongest skill (Undertow, Fine Print, Stillwater...), or Compass when no skill leads.
- **Signed-out You:** shows the DNA of an example climber with a Sign in link.
- **Map:** each grade chip sits at its climb's Plastic spot.
- **Pad floors:** Silver Street and Memorial City draw their traced pads (imported to D1 on 2026-12-05). Pads are data in `gyms.pads_json`, not code: a deploy doesn't change them.

## In progress

| Work | Branch | State |
|---|---|---|
| Show the climbers' grade instead of "V?" on ungraded climbs in Base | `claude/ungraded-chips` (worktree `plastic-positions`) | Built and checked by the map session; not committed |
| Feed tab, Crew moved into Settings, private switch on You | `claude/feed` (worktree `feed`) | 18 commits, not merged; owner to decide whether to finish or drop |
| Memorial's two missing 45 walls (as parts) and Crew Map badges that stay on their own pad | `claude/memorial-walls` (worktree `memorial-walls`) | Checked locally; needs a PR, merge, deploy, then the parts import |

## Next

- Check signed-in You on a real phone: the DNA should replace the old helix.
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
