# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-06.

## Live now

vektclimb.com runs `main` at `8dc39c1` (worker version `e815ba15`).

- **Climber DNA on You:** the 3D cable helix, built from your own sends. Tap it to unravel it into one bar per skill; tap a skill to see its next step and links.
- **DNA names:** each climber is named after their strongest skill (Undertow, Fine Print, Stillwater...), or Compass when no skill leads.
- **Signed-out You:** shows the DNA of an example climber with a Sign in link.
- **Map:** each grade chip sits at its climb's Plastic spot. A climb the setter left ungraded shows the climbers' grade (V1), not V?.
- **Pad floors:** Silver Street and Memorial City draw their traced pads (imported to D1 on 2026-12-05). Pads are data in `gyms.pads_json`, not code: a deploy doesn't change them.
- **Memorial's 45 walls:** the two plain walls Plastic leaves out (Right 45 to Left Wing, Left 45 to Right Cave) draw as parts of the 45s (`walls.parts_json`, imported 2026-12-05).
- **Crew Map badges:** each section's badge stays on its own pad or floor, tested against the real wall shapes.
- **App icon:** the white 3D launch tick (a V that is also a tick and an arrow) on indigo, with a flat favicon for browser tabs. Sources are the SVGs in `apps/web/public/icons/`; `node tools/render-icons.mjs` re-renders the PNGs. Phones that already added VEKT keep the old icon until it's re-added.
- **Crown the gym, step 1:** every wall has one holder, and all climbers race for it on one map (tier only scores the send; tier pills gone). Spec `docs/superpowers/specs/2026-12-05-crown-the-gym-design.md`.
- **Press-depth buttons:** main buttons have cut corners on a darker base; they sink on tap and spring back. Map corner tools match. Tab bar and UI icons are Remix Fill; tab icons pop when opened. Spec `docs/superpowers/specs/2026-12-06-press-buttons-design.md`.

## In progress

| Work | Branch | State |
|---|---|---|
| Strava pass, app-wide (owner yes 2026-12-06): spec `docs/superpowers/specs/2026-12-06-strava-pass-design.md`, DESIGN.md rewritten. Build order: foundations, then Divisions, You, the rest | `claude/divisions-redesign-c0b4b9` (worktree `divisions-redesign-c0b4b9`) | Spec in a PR; no code yet. Next: foundations branch once it merges |
| Feed + a page per gym session, Strava-style, in the pass (owner pick 2026-12-06). Ports the `claude/feed` work; Feed takes Crew's tab slot; Crew and Following move into Settings; session page with respect, comments (report/block), share. Spec `docs/superpowers/specs/2026-12-06-sessions-feed-design.md` | `claude/sessions-feed-12a27b` (worktree `sessions-feed-12a27b`) | PR #26 open (https://github.com/mathewbudnik/vektclimb/pull/26), not merged, not deployed. Checked locally signed in at 390 px and desktop, both modes. Migration `0030_feed.sql` is local only. Old `claude/feed` branch can go once this merges |
| Strava pass step 1, foundations: white / `#121214` pages, one rationed indigo, Chivo capped at 600, indigo pill buttons, Remix Line icons (Fill on the active tab), Log as a plain tab | `claude/strava-foundations-877ba8` | Merged to main (PR #22), not deployed. Checked signed out at 390 px and desktop in both modes. Next steps: Divisions, You, then Crew/Settings/log sheet/Map HUD |
| Strava pass step 2, Divisions: crest + "Bronze League" header, label-over-number stats, goal line with a 4 px bar, This week / Last week underline tabs, plain ranked rows with your row tinted and pinned, top-N and drop lines, an all-divisions sheet behind the crest, a plain week result. Floor chips, wood card, medals, "New" tag and the phone 3D stack are gone; desktop keeps the stack beside the board. Plan `docs/superpowers/plans/2026-12-06-divisions-strava-pass.md` | `claude/divisions-build-a26d3e` (worktree `divisions-build-a26d3e`) | PR open, not merged or deployed. Checked at 390 px and desktop in both modes: signed out against the live board, signed in on a local seeded league. Screenshots in `docs/screenshots/divisions-pass-2026-12-06/` |
| iOS app for App Review (Capacitor 9): bundled shell, emailed-code sign-in + review login, Sign in with Apple and native Google behind secrets, native push (APNs), one native location prompt, haptics helper (not hooked yet: `log/*` owner), privacy manifest, in-app delete releases push. Spec `docs/superpowers/specs/2026-12-06-ios-app-store-design.md` (§6 checklist, §10 owner to-do) | `claude/app-store-ios-1c3703` (worktree `app-store-ios-1c3703`) | PR #25 open, not merged. Checked in the iOS Simulator (iPhone 18 Pro Max) against a local worker: sign-in, map, log a climb, Divisions, You, Settings, push token + banner + tap, delete account, keyboard, offline. Needs owner: Apple/Google accounts, worker secrets, signing, TestFlight. Remote migrations 0031 + 0032 must run BEFORE any deploy of main after this merges (`/api/me` reads the new table) |
| Progress on You: grade pyramid (30 days / 3 months / All time) and personal bests, `GET /api/me/progress`. Spec `docs/superpowers/specs/2026-12-06-progress-design.md` | `claude/progress-pyramid-913d8a` (worktree `progress-pyramid-913d8a`) | Merged to main (PR #21), not deployed. Checked locally at 390 px and desktop in both modes. Tick-moment line needs a one-line hookup in `log/*` (note in the PR) |
| Projects and tries: + Try on a picked climb, Project bookmark, "Sent on the 6th try" on the tick, `/projects` list, Projects row on You. Migration `0028` (local only). Spec `docs/superpowers/specs/2026-12-06-projects-and-tries-design.md` | `claude/projects-attempts-e69d9b` | PR open; needs the owner's yes to merge, then the remote migration before deploy |

## Next

- Check Crown the gym signed in: take and hold a wall with a real account (only checked signed out so far).
- Check signed-in You on a real phone: the DNA should replace the old helix.
- Feel the new pill buttons on a real phone (they replace the press-depth buttons once foundations merges). The map's Crew/Individual switch is still the old black pill; the Map step restyles it.
- Projects follow-ups: show `sentOnTry` and `tries` in the Sessions list (Progress session's folder); a tries-only day as a session; queue offline tries.
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
