# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-07.

## Live now

vektclimb.com runs `main` at `7d0218b` (worker version `75080bc6`), deployed 2026-12-07. Remote migrations 0028 and 0030 to 0034 are all applied; nothing since needed one.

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
- **Crown the gym, step 2 (PRs #47, #48):** the capture moment when a log takes a wall from a real climber, and the crown line on the map (who holds the most walls, sends to pass them). Checked live signed out; the capture moment only shows signed in.
- **Climber leftovers (PR #49):** Remix icons in the person menu and All divisions sheet, `LogButton` removed, tries and `sentOnTry` in the Sessions list, and a tries-only day counts as a session.
- **Apple Watch mode (PR #35) and TestFlight run sheet (PRs #45, #46):** merged; the Watch app ships in the first TestFlight build.
- **Accent colour kept (owner, 2026-12-06):** electric indigo `#6F00FF` stays after the Grape, Send green and no-accent boards. Findings and a token-rename plan in `docs/superpowers/specs/2026-12-06-accent-colour-decision.md`.
- **Test account removed (2026-12-07):** the demo "Smoke Log Tester" held live Silver Street territory; it was purged through the worker's own purge (deleted_at backdated), and territory rebuilt. The crown reads "Crown open".
- **e2e (PR #27):** the signed-in mock answers climbs, projects and progress, and the theme checks use the pass colours. `log-anywhere`, `crew-map` and `multi-gym-fixes` hard-code `localhost:4173`, so run them on the default port.

## In progress

| Work | Branch | State |
|---|---|---|
| TestFlight beta for 5–20 Silver Street climbers. Run sheet `docs/testflight.md` | none | Waits on the owner: Apple Developer enrollment (owner will pay when ready), then App IDs, signing, a .p8 key, App Store Connect. Live sign-in is still off (`apple:false, emailOtp:false`). Cloudflare Email Sending is on hold under the no-paid-services rule. |
| Setter tool: audit (PR #30), round 1 (PR #31), round 2 and round 3 (six tracks: admin, ropes, media, age colours, live/phone, climber-facing/data) | `claude/setter-backend-ae44b1`, `claude/setter-round1`, `claude/setter-r2-1-due` (local), `claude/setter-r3-*` (local) | Rounds 2 and 3 are built and committed locally, nothing pushed. Merge order: round 1, round 2, history import (0042), then the round 3 tracks. Plan `docs/superpowers/plans/2026-12-07-setter-round3.md` on `claude/setter-r2-done`. |
| Plastic setter history import | session `import-plastic-setter-hi` | Holds migration 0042; agreed the Reports split with setter track C. |

## Next

- Check Crown the gym signed in on the live site: take a wall and see the capture moment (checked signed in locally only).
- Reload guard gap seen on the 2026-12-07 deploy: in the first minute the edge served the old page twice, the guard's one reload was also stale, and the page stayed blank until a manual reload. Consider a second, later retry.
- Katy in the climber app: the Plastic sync skips rope walls, grades read V only, and there is no ropes map, so rope sets published from the setter tool don't reach climbers.
- Check signed-in You on a real phone: the DNA should replace the old helix.
- Feel the new pill buttons and the raised Crew/Individual switch on a real phone.
- Check signed in on the live site: the goal ring and streak, the Crew roster's highlighted row, the Settings switches.
- Owner calls from the pass: the tick moment's gauge numbers (kept as is).
- Projects follow-up: queue offline tries (`apps/web/src/log/queue.ts`, now free since crown step 2 merged).
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
