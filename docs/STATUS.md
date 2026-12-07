# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-06.

## Live now

vektclimb.com runs `main` at `8f263c5` (worker version `b5f92c15`), deployed 2026-12-06. Remote migrations 0028, 0030, 0031 and 0032 applied the same day.

- **Climber DNA on You:** the 3D cable helix, built from your own sends. Tap it to unravel it into one bar per skill; tap a skill to see its next step and links.
- **DNA names:** each climber is named after their strongest skill (Undertow, Fine Print, Stillwater...), or Compass when no skill leads.
- **Signed-out You:** shows the DNA of an example climber with a Sign in link.
- **Map:** each grade chip sits at its climb's Plastic spot. A climb the setter left ungraded shows the climbers' grade (V1), not V?.
- **Pad floors:** Silver Street and Memorial City draw their traced pads (imported to D1 on 2026-12-05). Pads are data in `gyms.pads_json`, not code: a deploy doesn't change them.
- **Memorial's 45 walls:** the two plain walls Plastic leaves out (Right 45 to Left Wing, Left 45 to Right Cave) draw as parts of the 45s (`walls.parts_json`, imported 2026-12-05).
- **Crew Map badges:** each section's badge stays on its own pad or floor, tested against the real wall shapes.
- **App icon:** the white 3D launch tick (a V that is also a tick and an arrow) on indigo, with a flat favicon for browser tabs. Sources are the SVGs in `apps/web/public/icons/`; `node tools/render-icons.mjs` re-renders the PNGs. Phones that already added VEKT keep the old icon until it's re-added.
- **Crown the gym, step 1:** every wall has one holder, and all climbers race for it on one map (tier only scores the send; tier pills gone). Spec `docs/superpowers/specs/2026-12-05-crown-the-gym-design.md`.
- **Strava pass, foundations (PR #22):** white / `#121214` pages, one rationed indigo, Chivo capped at 600, indigo pill buttons, Remix Line icons (Fill on the active tab). Replaces the press-depth buttons. Spec `docs/superpowers/specs/2026-12-06-strava-pass-design.md`.
- **Divisions in the pass (PR #24):** crest + league header, plain stats, This week / Last week tabs, plain ranked rows.
- **Progress on You (PR #21):** grade pyramid and personal bests.
- **Projects and tries (PR #23):** + Try, Project bookmark, "Sent on the Nth try", `/projects`.
- **Feed + session page (PR #26):** Strava-style feed in Crew's old tab slot, a page per gym session.
- **iOS app groundwork (PR #25):** emailed-code sign-in with rate limits, native push tables. App Store submission still needs the owner's accounts, secrets and signing (spec §10).

## In progress

| Work | Branch | State |
|---|---|---|
| Setter tool, round 1 (Plastic rebuilt under VEKT, spec `docs/superpowers/specs/2026-12-06-setter-round1-design.md`): invite-only sign-in, gym and wall screens, climb editor with spot, versioned saves mirrored to live climbs, Users, Colours; reset (pending or set now), fill-in, publish through the set lifecycle, strip by colour or tag, select-and-strip, delete, Assignment. A gym stays on Plastic until an admin adopts it (`run_by_vekt`). | `claude/setter-round1` (worktree `setter-backend-ae44b1`) | PR #31 open, not merged or deployed. Needs a remote D1 migration (0035) on the owner's yes. Checked in the browser at 390 px and 1280 px on a local SST copy, including the climber map showing a published set. 3D wall placement in its own session. |
| Setter tool, round 2 (the setting day, spec `docs/superpowers/specs/2026-12-06-setter-round2-design.md`): What's due with a rotation per wall; Plan a day with duplicate checks and a spread chart; a live board where setters claim a stretch, take planned climbs and get warned about neighbouring colours, duplicates, lopsided hands and style clusters; head setter can assign a stretch; one-sheet finish and bulk tagging; spread targets; tasks, days off and a calendar with due marks; setter, spread and climb reports; edit a set, retire a colour. Audit against Plastic and other apps: `docs/superpowers/specs/2026-12-07-setter-audit.md`. Decisions to check: `docs/overnight/2026-12-06-setter-round2-decisions.md`. | `claude/setter-r2-1-due` (worktree `wonderful-cerf-61ee48`), stacked on `claude/setter-round1` | Local commits only: not pushed, no PR, not deployed. Adds migrations 0036–0041 (local only). Two reviewers read the whole branch; fixes applied and re-reviewed. Checked in a browser at 390 px and 1280 px with two setters signed in at once (walk in `docs/screenshots/setter-r2/final/`). Not checked on a real phone or against live Plastic. Needs round 1 (PR #31) merged first. |
| You page in the Strava pass: plain identity + stats, division as one row like the Divisions header (wood card and hex route gone), plain This week, DNA heading in sentence case, banded sections | `claude/you-page-pass-6ceeb1` | PR open, not merged or deployed. |
| iOS app for App Review (Capacitor 9), code merged and live (PR #25): bundled shell, emailed-code sign-in + review login, Sign in with Apple and native Google behind secrets, native push (APNs), one native location prompt, haptics helper (not hooked yet: `log/*` owner), privacy manifest, in-app delete releases push. Spec `docs/superpowers/specs/2026-12-06-ios-app-store-design.md` (§6 checklist, §10 owner to-do) | `claude/app-store-ios-1c3703` (worktree `app-store-ios-1c3703`) | Merged and deployed. Checked in the iOS Simulator (iPhone 18 Pro Max) against a local worker: sign-in, map, log a climb, Divisions, You, Settings, push token + banner + tap, delete account, keyboard, offline. Needs owner: Apple/Google accounts, worker secrets, signing, TestFlight. |
| Beta video: a climber posts one clip (send or try, ≤60 s, ≤100 MB) per climb; signed-in climbers watch it on the wall sheet and from the session page; report/block/delete, purge, export, 30-day sweep. Spec `docs/superpowers/specs/2026-12-06-beta-video-design.md` | `claude/beta-video-d5513a` | PR open, not merged. Migration 0033 local only. Checked at 390 px and desktop, light and dark, against a local worker with R2. Not checked on a real iPhone (HEVC, picker, poster). Main is safe to deploy before go-live: with no `BETA` binding, session pages, export and purge never read `beta_clips`, so migration 0033 need not be applied yet. To go live (owner's yes): enable R2 in the dashboard, `npx wrangler r2 bucket create vektclimb-assets`, `npm run db:migrate:remote`, uncomment the `BETA` binding in `apps/worker/wrangler.jsonc`, `npm run deploy`. Until then every beta surface stays hidden. |

## Next

- Strava pass, remaining steps: Crew/Settings/log sheet/Map HUD (You is in review). The shared `Switch` label (17 px semibold, used by each session's private switch on You and in Settings) should come down to the pass's 15 px in the Settings step.

- Check Crown the gym signed in: take and hold a wall with a real account (only checked signed out so far).
- Check signed-in You on a real phone: the DNA should replace the old helix.
- Feel the new pill buttons on a real phone. The map's Crew/Individual switch is still the old black pill; the Map step restyles it.
- Projects follow-ups: show `sentOnTry` and `tries` in the Sessions list (Progress session's folder); a tries-only day as a session; queue offline tries.
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
