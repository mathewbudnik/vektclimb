# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-09.

## Live now

vektclimb.com runs `main` at `0863f502`, deployed 2026-12-09. Remote migrations up to 0047, plus 0055, are applied (0042 is held for the setter history import). #79 needed 0057 applied remotely before its deploy; whether it was is not recorded here.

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
- **Setter tool (PRs #30, #31, #51, #52, #54):** `/setter`, a phone-first Plastic replacement for setters. Rounds 1 to 3: due list, walls and stretches, colour families, claims, grade targets, tasks, admin, ropes with anchors and set-age colours (none under 4 weeks, orange 4–8, red 8+), media, notifications, and what climbers see. Migrations 0035–0041 and 0043–0047 applied 2026-12-07. Checked live signed out only (sign-in screen). Setters sign in with the emailed code, which is still off on the live site (`emailOtp:false`, email sending on hold), so nobody can sign in to it live yet.
- **Setter tool, Plastic baseline and round 4 (PRs #58–#66, deployed 2026-12-08):** the setter app laid out like Plastic. The map shows 3D walls with grades above them and VEKT wall names, and a wall page lists its climbs left to right. + adds a climb, and there are Assignment and Gym overview pages. Round 4 adds wall sections, two statuses (Not set, Complete) with Publish day, duplicate and neighbour checks, grade and colour swaps, rope 5.x grades, and plain wall ages with no "due" wording. The cleanup pass (#66) added quieter charts, 3D walls on the wall cards, and one Gym list. Migration 0055 (planned climbs moved to the two statuses) was applied 2026-12-08. Checked live signed out only; setter sign-in is still off.
- **Setter tool, Plastic rebuild map PRs (#68–#79, deployed 2026-12-09):** the rebuild map itself (`docs/superpowers/specs/2026-12-09-plastic-rebuild-map.md`, #68); move a climb to another wall set the same day (#70); zone page tabs Map, Wall, Gym, Setters, Tags, Photo (#69); the sidebar's Setters opens setter stats (#71); map marks at each climb's own spot (#72); progress bar and grade and status filters on the zone page (#73); sections replace (#74); small fixes (#75); change the live set from wall settings (#76); the map filter and strip by colour or tag across the filtered walls (#77); reset parity with Plastic's counts and projected charts (#78); hide grades separately for boulders and ropes, migration 0057 (#79).
- **Climber fixes (PR #53):** the reload guard reloads once more 5 s later if the first reload is also stale, and + Try / Undo work offline (queued in IndexedDB `vekt-tries`, sent in order when back online).
- **e2e (PR #27):** the signed-in mock answers climbs, projects and progress, and the theme checks use the pass colours. `log-anywhere`, `crew-map` and `multi-gym-fixes` hard-code `localhost:4173`, so run them on the default port.

## In progress

| Work | Branch | State |
|---|---|---|
| Plastic setter history import | session `import-plastic-setter-hi` | Holds migration 0042; no commits yet. |
| Gym tags with tag mode (rebuild map PR 4): each gym's own tags in Plastic's groups, and tag mode on the zone page (pick a tag, tap the climbs that have it) | merged as #80 (`2c8e3c3f`) | On `main`, not deployed. Before the worker deploy, apply migration 0056 remotely. |
| Zone polish, parts 3–4 (rebuild map PR 6): Solo/Collab setter picker (tap a card's setter avatar to open it), and after a status change the climb opens on Location (not placed) or Tags (finished, untagged), as Plastic does | merged as #81 (`886a3905`) | On `main`, not deployed. No migration. |
| Comments & ratings row (rebuild map PR 8): a read-only row on the climb page with climbers' sends, tries, consensus grade and easier / as set / harder votes. Also: RIC (PR 5) dropped, since Momentum doesn't use RIC; spec §10 unknowns settled from a read-only look at Plastic | merged as #82 (`e938d660`) | On `main`, not deployed. No migration. |
| Gym info menu (rebuild "Later" task 1): admins edit KAYA's gym menu (links, text, one-level submenus) under Settings, Gym info menu. Climbers don’t see it in VEKT yet | `claude/setter-gym-menu` | Committed, not pushed. On top of `main` after #82. Holds migration 0058: apply remotely before deploying the worker. |
| Contacts (rebuild "Later" task 2): admins keep a list of the people who would get the gym’s automated reports (name, email, role) under Settings, Contacts. Nothing is sent | `claude/setter-contacts` | Committed, not pushed. On top of `claude/setter-gym-menu`. Holds migration 0059: apply remotely before deploying the worker. |
| Automated reports (rebuild "Later" task 3): admins set a monthly or quarterly report and who gets it under Settings, Automated reports. The 10-minute tick keeps one stored run per finished period, and "Make it now" makes the same run. Nothing is emailed (`REPORT_EMAIL` unset: runs say "Not emailed") | `claude/setter-contacts` | Committed, not pushed. Same migration 0059 (adds `setter_report_runs`): apply remotely before deploying the worker. |
| Wall line editor (rebuild "Later" task 4): admins move, turn or redraw the line of a wall added in VEKT (Walls, Edit line); its placed climbs keep their place along the wall. Seeded walls stay read-only (409 `seeded_wall`). No migration | `claude/setter-wall-editor` | Committed, not pushed. On top of `claude/setter-contacts`. |
| Auto pool: Plan a day fills each zone from the gym's grade curve (zero entry; stepper, reason line, Refill from curve), a Gym curve chart on Targets (admin: Use today’s spread), Take my stretch on the board, and the Plastic sync fills the gym's targets once when VEKT has none. Design `docs/superpowers/specs/2026-12-09-setter-auto-pool-design.md` | local `claude/setter-auto-pool` | Built and checked at 390 px and desktop on the test gym; not pushed. No migration. |
| Drag on the setting-day board (drag-and-drop plan, task 1): press and hold (250 ms) or move 8 px with a mouse, then drag a pool slot into a place, a placed slot to another place (swaps inside a stretch) or into another of your stretches, or into an open stretch (claims it first). A finger drags only after the hold, so scrolling still scrolls. Buttons stay. Not built for rope boards with anchors; not checked in a browser | `claude/setter-drag-drop` | Committed, not pushed. |
| Drag a climb’s dot (drag-and-drop plan, task 2): in the climb sheet’s Location map the picked climb’s dot can be dragged (same start rule: hold 250 ms, or move 8 px with a mouse; a finger drags only after the hold). It snaps to the wall’s line (not on walls with 3D parts such as the Arch) and is handed to the sheet once, on release; Esc cancels; a tap still re-places it. The sheet saves with Done as before. Not checked in a browser | `claude/setter-drag-drop` | Committed, not pushed. |
| Colours in the map filter (Plastic parity gap 4): a Colours pick in the zone map's Filter sheet, after the grade ranges and before Date set. Any picked colour matches; a climb with no colour is hidden while one is picked; the count includes it. A filter saved before this reads as no colours. Web only, no migration | `claude/setter-map-filter` | Committed, not pushed. Plan `docs/superpowers/plans/2026-12-10-map-colour-filter.md`. |
| TestFlight beta for 5–20 Silver Street climbers. Run sheet `docs/testflight.md` | none | Waits on the owner: Apple Developer enrollment (owner will pay when ready), then App IDs, signing, a .p8 key, App Store Connect. Live sign-in is still off (`apple:false, emailOtp:false`). Cloudflare Email Sending is on hold under the no-paid-services rule. |

## Next

- Setter tool: the owner goes through the Plastic baseline and picks what to change. The setter-side branches #58–#66 are merged and can be deleted.
- Setter sign-in on the live site needs emailed codes turned on (on hold under the no-paid-services rule); then add the first setter and check the signed-in screens on a phone.
- Rope walls still show V grades in the log sheet (`EntrySheet`) and climb screen.
- Reload guard's second retry: it can only be seen on the next deploy (pages from before 2026-12-07's deploy still run the old guard). On that deploy, check a stale tab recovers on its own.
- Offline + Try on a real phone in the gym: checked locally and in e2e with the network faked off, not on a phone losing signal.
- Check Crown the gym signed in on the live site: take a wall and see the capture moment (checked signed in locally only).
- Katy in the climber app: the Plastic sync skips rope walls, grades read V only, and there is no ropes map, so rope sets published from the setter tool don't reach climbers.
- Check signed-in You on a real phone: the DNA should replace the old helix.
- Feel the new pill buttons and the raised Crew/Individual switch on a real phone.
- Check signed in on the live site: the goal ring and streak, the Crew roster's highlighted row, the Settings switches.
- Owner calls from the pass: the tick moment's gauge numbers (kept as is).
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
