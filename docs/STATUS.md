# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-06.

## Live now

vektclimb.com runs `main` at `5fd2b96` (worker version `44749aeb`), deployed 2026-12-06. Remote migrations 0028 and 0030 to 0034 are all applied (0033 and 0034 on the same day, before the goal + streak deploy).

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
- **You in the pass (PR #29):** plain identity and stats, the division as one row that opens Divisions, banded sections.
- **Weekly goal + streak on You (PR #34):** a sessions-per-week goal ring, a Monday-to-Sunday day strip, this week against last, and a 12-week chart. Migration 0034.
- **Beta video (PR #32):** merged and deployed but switched off. Every beta surface stays hidden until the owner turns on R2: enable R2 in the dashboard, `npx wrangler r2 bucket create vektclimb-assets`, uncomment the `BETA` binding in `apps/worker/wrangler.jsonc`, `npm run deploy`. Migration 0033 is already applied.
- **Strava pass, step 4 (PRs #39, #40, #42, #43):** wall sheet and log-a-climb flow, Crew roster, Settings switches, and the map's top bar (Crew/Individual is a raised thumb with indigo text). The whole app is now in the pass.
- **Apple Health (PR #38):** iPhone app only. An opt-in switch saves each gym session as a Climbing workout, and your session page shows heart rate from Health. Health data never reaches the worker. The privacy policy has an Apple Health section (PR #41), so `TERMS_VERSION` is now 2026-12-06 and signed-in players agree once more.
- **Set dates (PR #37):** the wall sheet's set date uses the gym's time zone, so evening sets no longer show tomorrow's date.
- **Reload guard (PR #36):** if a deploy removes the page's main script while an old copy of the page is loading, the page reloads once instead of staying blank. Screens loaded later already reload through TanStack Router.
- **e2e (PR #27):** the signed-in mock answers climbs, projects and progress, and the theme checks use the pass colours. `log-anywhere`, `crew-map` and `multi-gym-fixes` hard-code `localhost:4173`, so run them on the default port.

## In progress

| Work | Branch | State |
|---|---|---|
| TestFlight beta for 5–20 Silver Street climbers (iOS code live since PR #25). Run sheet `docs/testflight.md`: Part A checks, App Store Connect text to paste, owner steps in order. Release build checked in the simulator against live vektclimb.com. Owner calls 2026-12-06: sign-in by Apple + emailed codes, Watch mode in build 1 | `claude/testflight-ae64c7` | Docs PR open. Today the app can't sign anyone in (`apple:false, emailOtp:false` live). Needs the owner, in order: Apple Developer enrollment (not done), App IDs, signing team, one .p8 key → Apple + APNs secrets, Cloudflare Email Sending on vektclimb.com → `EMAIL` binding PR + review login secrets, App Store Connect record, archive after PR #35 merges, internal then external testing. |
| Apple Watch session mode: start and end a climbing workout on the Watch | `claude/apple-watch-mode-694d28` (PR #35) | PR open, conflicts with main after today's merges. Watch app not yet run in paired simulators (watchOS runtime download approved 2026-12-06). |
| Setter tool, VEKT's own Plastic replacement: audit (PR #30), round 1 sign-in, walls, climb editor, publish and strip (PR #31), 3D spot placing (PR #33) | `claude/setter-backend-ae44b1`, `claude/setter-round1`, `claude/setter-3d-walls-2d79d8` | PRs open, kept out of today's deploys on the owner's word. Round 2 waits on the owner's answers about how the crew splits climbs; the Plastic history import waits on the refresh token for local runs. |
| Crown the gym, step 2: the full-screen capture moment when a log takes a wall from a real climber (server says so in `takes`), and the crown line on the map (who holds the most walls, sends to pass them). Spec `docs/superpowers/specs/2026-12-06-crown-step-2-design.md` | `claude/crown-capture-moment`, `claude/crown-line` | Two PRs open, not merged. Checked signed in against a local worker at 390 px and desktop, both themes (`docs/screenshots/crown-capture/`, `docs/screenshots/crown-line/`). |
| New accent colour: four phone boards (today's violet, Grape, Send green, no accent) | session `plan-a-new-accent-colour` | Waiting on the owner's pick. No app code. |

## Next

- Strava pass leftovers: hand-drawn X icons in `safety/PersonMenu.tsx` and `stack/DivisionsSheet.tsx`; `design/LogButton.tsx` looks unused.

- Check Crown the gym signed in on the live site once step 2 is deployed (checked signed in locally only).
- Check signed-in You on a real phone: the DNA should replace the old helix.
- Feel the new pill buttons and the raised Crew/Individual switch on a real phone.
- Check signed in on the live site: the goal ring and streak, the Crew roster's highlighted row, the Settings switches.
- Owner calls from the pass: the tick moment's gauge numbers (kept as is).
- Projects follow-ups: show `sentOnTry` and `tries` in the Sessions list (Progress session's folder); a tries-only day as a session; queue offline tries.
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
