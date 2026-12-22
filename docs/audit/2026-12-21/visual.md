# Visual audit, 2026-12-21

Every shipped screen I could reach, at phone size (390 x 844, touch, device scale 2) and laptop size (1280 x 800), plus the map and a few sheets at 320 x 568 and 768 x 1024. Screenshots are in `shots/`, named `<side>-<screen>-<width>.png`. The scripts that made them are in `shots/scripts/`; the raw automatic results are in `shots/results.jsonl` (one line per capture, the last line per file wins).

## 1. How the stack ran

- **One local stack, nothing remote.** The audit worktree (`claude/audit-1221`, main at `9833906f`) was built with the live flags: `VITE_MAPFIRST_DEFAULT=1 VITE_BELT=1 vite build` (no `VITE_EXTRAS_DEFAULT`, so divisions, crews and the feed are off, as on live). The worker ran as `wrangler dev --local --port 4310 --persist-to shots/.state`, serving the built web app and `/api` together. There was no `.dev.vars`, so no Plastic token: the Plastic sync is off and nothing called Plastic or Kaya. Vars passed on the command line: `ENVIRONMENT=development` (turns on `/api/auth/dev`), `AUTH_URL=http://localhost:4310`, `OWNER_EMAILS=owner.audit@vekt.test`, a random `BETTER_AUTH_SECRET`, `GAME_OFF_GYMS=memorial,katy` (so the game is on at Silver Street, as on live).
- **Data.** Local D1: all 81 migrations, then `seed/sst.sql`, `seed/sst-zones.sql`, `seed/sst-map-flow.sql` (Silver Street, 25 walls, 319 climbs, snapshot of 2026-11-22). Spray: one wall ("The Board", 40°) created through the real API by the owner account, with a made-up 1200 x 1600 photo (coloured dots on grey, drawn with PIL), 70 holds and two problems (`scripts/spray-seed.mjs`).
- **Accounts** (all `@vekt.test`, local only): `climber390.audit` and `climber1280.audit` were signed up through the screens (Get started, test e-mail, Profile step), then logged sends through the climb sheet and the radial flick. `owner.audit` is an owner (admin at every gym) for the setter and spray staff screens.
- **Setter, three states.** First the gym as it came from the seed (`run_by_vekt = 0`, never adopted): the look-only state, files `setter-look-*`. Then I pressed the adopt API locally (`POST /api/setter/gyms/sst/adopt`), which copied sets and Plastic's colours into the setter tables: files `setter-*`. Last, to match live (adopted once, then handed back to Plastic), I set `run_by_vekt = 0` again in the local D1: files `setter-lookonly-*`. The never-adopted `setter-look-*` state showed "Nothing up" on every wall and "No set up / Plan a reset to set it" on the wall page; the live-like `setter-lookonly-*` state does not, so that is a seed artefact, not a finding.
- **Cleanup.** The local D1 folder `shots/.state` was deleted at the end (it held local sign-in sessions); the steps above rebuild it.
- **Browser.** Headless Chromium from the worktree's Playwright 1.65, one browser at a time. Every request to a host other than localhost (and Google Fonts) was set to abort; none was attempted (`blocked` is empty in every result line).
- **Automatic checks per capture** (in `scripts/lib.mjs`): console errors, page errors, failed requests and HTTP 4xx/5xx; horizontal overflow (`scrollWidth > innerWidth`); every visible interactive element under 44 x 44 CSS px; interactive elements cut by the viewport edge (bottom only when the page doesn't scroll or the element is fixed, or any side cut); visible text under 12 px; the text greys and font families in use; the visible `.vekt-cta` / `.setter-fill` / `.vekt-glass-fill` count. **That last count is unreliable:** it found none on most screens that plainly show a pink filled button, so those buttons use other classes; it is left out of the table and the "one filled action" judgement was made by eye.
- **Reading the "cut" column:** on map screens nearly every hit is a map wall (an SVG `g` with a button role) running off the screen while zoomed, which is expected; the useful hits are noted in the findings. Map walls are also left out of the small-target column.

### Screens I could not reach, or only partly

| Screen | Why |
|---|---|
| Setting day: strip, set a boulder, up to Publish | With `VITE_BELT=1` (the live build), tapping climbs on the day map opens the glass grade cards; the "tap first and last climb, Strip N climbs" bar the e2e test drives (built without the belt) never appeared, so `setter-day-strip-ready-*` shows the belt, not a strip selection. Stripping and setting were not reached; Publish was never pressed. |
| The climber zone card | No `[data-zone-label]` appeared after tapping a wall, nor after one wheel step in from the gym view (`climber-in-zoom-one-step-390.png`), so the zone card (`climbsheet/ZoneCard.tsx`) was not opened. The wall view is captured as `wall-focus` / `wall-tap`. |
| Map layers with Traffic **and** Territory on together | The two are exclusive in the menu (turning Territory on replaces Traffic). Captured separately: `climber-in-layers-traffic-*`, `climber-in-layers-territory-*`. |
| A separate "log sheet" | "Log a send" on the climb sheet logs at once (it becomes "Sent" with an Undo row); there is no log sheet to submit. `climber-in-log-sheet-*` shows that Sent state. The radial flick was captured (`petal-*`, `after-log-*`). |
| Setter account menu at 1280 | The laptop layout has a left rail with Climber side / Sign out instead of the gym pill menu, so there is no pill to open. |
| Setter never-adopted Gym / Setters / Assignment at 1280 | My first script looked for the phone tab bar; the live-like pass has them (`setter-lookonly-tab-*-1280.png`). |
| `/agree` for a climber who already agreed | Shows the map (`climber-in-agree-*`). The "New terms" screen itself was produced with a third account that skipped the terms: `climber-in-agree-needed-390.png`. |
| Signed-in Plastic send, Kaya link, push permission prompts, real phone gestures, haptics | Need Plastic/Kaya/real devices; out of bounds. |
| Divisions, crews, feed | Paused for climbers on live; not built in this pass. |
| Spray "Set a problem" steps 2 and 3, comments, logging a spray send | Only step 1 and the read screens were captured. |
| Prototypes (`/lab/*`, `/mastery-proto`, `/dna-spike`) | Not audited, only loaded on the production-style build: `/lab/halftone-map` and `/lab/world` **load and render** (see vis-22); `/mastery-proto` and `/dna-spike` show "Not found"; `/stack` redirects to the map; `/tv/sst` loads (`misc-tv-sst-1280.png`); `/admin/reports` shows "Not found" for a signed-out visitor. |

## 2. Every screen captured, with the automatic results

228 screenshots. "Console / failed requests" leaves out the console echo of the same failed request. The 401 on `/api/me` for every signed-out screen is the expected signed-out answer.

| Screenshot | Path | Overflow-x | Targets <44 px (excluding map walls) | Worst small target | Cut by viewport | Text <12 px | Console / failed requests |
|---|---|---|---|---|---|---|---|
| climber-in-after-log-dock-390.png | / | no | 0 |  | 2 | 9 e.g. 10px "V2" x1 |  |
| climber-in-after-log-dock-1280.png | / | no | 0 |  | 3 | 10 e.g. 10px "V2" x2 |  |
| climber-in-after-log-settled-390.png | / | no | 0 |  | 2 | 9 e.g. 10px "V2" x1 |  |
| climber-in-after-log-settled-1280.png | / | no | 0 |  | 3 | 10 e.g. 10px "V2" x2 |  |
| climber-in-agree-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 |  |
| climber-in-agree-1280.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-agree-needed-390.png | /agree | no | 2 | Terms (50x21) | 0 | 0 |  |
| climber-in-climb-more-menu-390.png | /climb/sst-c2248928 | no | 1 | 0 sends this week. Who sent  (117x43) | 4 | 6 e.g. 10px "V6" x1 |  |
| climber-in-climb-more-menu-1280.png | /climb/sst-c2248916 | no | 1 | 0 sends this week. Who sent  (120x43) | 4 | 8 e.g. 11.04px "V3" x1 |  |
| climber-in-climb-sheet-320.png | /climb/sst-c2268852 | no | 0 |  | 5 | 6 e.g. 10px "V7" x2 |  |
| climber-in-climb-sheet-390.png | /climb/sst-c2248928 | no | 1 | 0 sends this week. Who sent  (117x43) | 4 | 6 e.g. 10px "V6" x1 |  |
| climber-in-climb-sheet-768.png | /climb/sst-c2255753 | no | 1 | 0 sends this week. Who sent  (147x43) | 2 | 9 e.g. 10px "V2" x1 |  |
| climber-in-climb-sheet-1280.png | /climb/sst-c2248916 | no | 1 | 0 sends this week. Who sent  (120x43) | 5 | 8 e.g. 11.04px "V3" x1 |  |
| climber-in-gym-page-390.png | /gym/sst | no | 8+ (of 34 incl. walls) | V0: 22 climbs (24x72) | 0 | 10 e.g. 11px "0" x1 |  |
| climber-in-gym-page-1280.png | /gym/sst | no | 12+ (of 14 incl. walls) | Silver Street, switch gym (149x25) | 0 | 10 e.g. 11px "0" x1 |  |
| climber-in-inbox-390.png | /inbox | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-inbox-1280.png | /inbox | no | 0 |  | 0 | 0 |  |
| climber-in-layers-menu-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 |  |
| climber-in-layers-menu-1280.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-layers-territory-390.png | / | no | 1+ (of 21 incl. walls) | You 0% (62x32) | 0 | 0 |  |
| climber-in-layers-territory-1280.png | / | no | 1 | You 0% (62x32) | 0 | 0 |  |
| climber-in-layers-traffic-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 |  |
| climber-in-layers-traffic-1280.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-list-390.png | /lists/cc0a3a06-3e97-4384-861b-134f760d582a | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-list-1280.png | /lists/2af8a77c-6beb-4e10-b54b-b569402c7d6e | no | 0 |  | 0 | 0 |  |
| climber-in-lists-390.png | /lists | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-lists-1280.png | /lists | no | 0 |  | 0 | 0 |  |
| climber-in-log-sheet-390.png | /climb/sst-c2248928 | no | 2 | Undo the send (65x36) | 5 | 6 e.g. 10px "V6" x1 |  |
| climber-in-log-sheet-1280.png | /climb/sst-c2248916 | no | 2 | Undo the send (65x36) | 6 | 8 e.g. 11.04px "V3" x1 |  |
| climber-in-map-320.png | / | no | 0+ (of 23 incl. walls) |  | 0 | 0 |  |
| climber-in-map-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 |  |
| climber-in-map-768.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-map-1280.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-map-terms-not-agreed-390.png | /agree | no | 2 | Terms (50x21) | 0 | 0 |  |
| climber-in-onboarding-after-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 |  |
| climber-in-onboarding-after-1280.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-onboarding-profile-390.png | /onboarding | no | 3 | Terms (44x18) | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-in-onboarding-profile-1280.png | /onboarding | no | 3 | Terms (44x18) | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-in-onboarding-route-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 |  |
| climber-in-onboarding-route-1280.png | / | no | 0 |  | 0 | 0 |  |
| climber-in-petal-menu-390.png | / | no | 0 |  | 2 | 8 e.g. 10px "V4" x2 |  |
| climber-in-petal-menu-1280.png | / | no | 0 |  | 3 | 10 e.g. 10px "V4" x2 |  |
| climber-in-petal-slide-390.png | / | no | 0 |  | 2 | 9 e.g. 10px "V4" x2 |  |
| climber-in-petal-slide-1280.png | / | no | 0 |  | 3 | 10 e.g. 10px "V4" x2 |  |
| climber-in-projects-390.png | /projects | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-projects-1280.png | /projects | no | 0 |  | 0 | 0 |  |
| climber-in-session-390.png | /you | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-session-1280.png | /you | no | 0 |  | 0 | 0 |  |
| climber-in-sessions-390.png | /you | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-sessions-1280.png | /you | no | 0 |  | 0 | 0 |  |
| climber-in-settings-390.png | /settings | no | 0+ (of 21 incl. walls) |  | 1 | 0 | failed: POST /api/me/inbox/seen net::ERR_ABORTED |
| climber-in-settings-1280.png | /settings | no | 0 |  | 1 | 0 | failed: POST /api/me/inbox/seen net::ERR_ABORTED |
| climber-in-settings-delete-390.png | /settings/delete | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| climber-in-settings-delete-1280.png | /settings/delete | no | 0 |  | 0 | 0 |  |
| climber-in-wall-focus-390.png | / | no | 0 |  | 4 | 6 e.g. 10px "V6" x1 |  |
| climber-in-wall-focus-1280.png | / | no | 0 |  | 5 | 8 e.g. 11.04px "V3" x1 |  |
| climber-in-you-320.png | /you | no | 0+ (of 24 incl. walls) |  | 0 | 0 |  |
| climber-in-you-390.png | /you | no | 0+ (of 21 incl. walls) |  | 1 | 0 |  |
| climber-in-you-768.png | /you | no | 0 |  | 0 | 0 |  |
| climber-in-you-1280.png | /you | no | 0 |  | 1 | 0 |  |
| climber-in-you-route-390.png | /you | no | 0+ (of 21 incl. walls) |  | 1 | 0 |  |
| climber-in-you-route-1280.png | /you | no | 0 |  | 1 | 0 |  |
| climber-in-zoom-one-step-390.png | / | no | 0 |  | 5 | 0 |  |
| climber-out-climb-sheet-390.png | /climb/sst-c2248928 | no | 0 |  | 4 | 6 e.g. 10px "V6" x1 |  |
| climber-out-climb-sheet-1280.png | /climb/sst-c2248916 | no | 0 |  | 5 | 8 e.g. 11.04px "V3" x1 |  |
| climber-out-gym-switcher-390.png | /gym/sst | no | 8+ (of 34 incl. walls) | V0: 22 climbs (24x72) | 0 | 10 e.g. 11px "0" x1 | http 401: GET /api/me?gym=sst |
| climber-out-gym-switcher-1280.png | /gym/sst | no | 12+ (of 14 incl. walls) | Silver Street, switch gym (149x25) | 0 | 10 e.g. 11px "0" x1 | http 401: GET /api/me?gym=sst |
| climber-out-layers-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-layers-1280.png | / | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-map-390.png | / | no | 0+ (of 20 incl. walls) |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-map-1280.png | / | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-privacy-390.png | /privacy | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-privacy-1280.png | /privacy | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-signin-390.png | /onboarding?account=1 | no | 2 | Terms (44x18) | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-signin-1280.png | /onboarding?account=1 | no | 2 | Terms (44x18) | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-signup-390.png | /onboarding | no | 2 | Terms (44x18) | 0 | 0 |  |
| climber-out-signup-1280.png | /onboarding | no | 2 | Terms (44x18) | 0 | 0 |  |
| climber-out-terms-390.png | /terms | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-terms-1280.png | /terms | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-wall-tap-390.png | / | no | 0 |  | 4 | 6 e.g. 10px "V6" x1 |  |
| climber-out-wall-tap-1280.png | / | no | 0 |  | 5 | 8 e.g. 11.04px "V3" x1 |  |
| climber-out-welcome-390.png | /welcome | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-welcome-1280.png | /welcome | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-you-390.png | /you | no | 0+ (of 20 incl. walls) |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| climber-out-you-1280.png | /you | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| misc-admin-reports-1280.png | /admin/reports | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst; http 404: GET /api/admin/reports |
| misc-stack-1280.png | / | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| misc-tv-sst-1280.png | /tv/sst | no | 0+ (of 21 incl. walls) |  | 0 | 0 |  |
| setter-account-menu-390.png | /setter/sst | no | 0+ (of 20 incl. walls) |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-climb-picked-390.png | /setter/sst | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-climb-picked-1280.png | /setter/sst | no | 2 | V2, Wave Wall 4 (7x107) | 1 | 7 e.g. 11.96px "V4" x2 |  |
| setter-day-before-publish-390.png | /setter/sst/day/2026-12-21 | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-day-before-publish-1280.png | /setter/sst/day/2026-12-21 | no | 2 | V1, Wave Wall 5 (7x107) | 1 | 7 e.g. 11.96px "V4" x2 |  |
| setter-day-start-390.png | /setter/sst/day/2026-12-21 | no | 0+ (of 20 incl. walls) |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-day-start-1280.png | /setter/sst/day/2026-12-21 | no | 0 |  | 0 | 10 e.g. 10px "Nov 12" x2 |  |
| setter-day-strip-ready-390.png | /setter/sst/day/2026-12-21 | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-day-strip-ready-1280.png | /setter/sst/day/2026-12-21 | no | 2 | V1, Wave Wall 5 (7x107) | 1 | 7 e.g. 11.96px "V4" x2 |  |
| setter-day-wall-390.png | /setter/sst/day/2026-12-21 | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-day-wall-1280.png | /setter/sst/day/2026-12-21 | no | 0 |  | 1 | 7 e.g. 11.96px "V1" x1 |  |
| setter-map-390.png | /setter/sst | no | 0+ (of 20 incl. walls) |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-map-1280.png | /setter/sst | no | 0 |  | 0 | 10 e.g. 10px "Nov 12" x2 |  |
| setter-page-calendar-390.png | /setter/sst/calendar | no | 1 | I’m off on owner.audit (you) (51x31) | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-page-calendar-1280.png | /setter/sst/calendar | no | 0 |  | 1 | 0 |  |
| setter-page-climber-view-390.png | /setter/sst/climber-view | no | 1 | input (51x31) | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-page-climber-view-1280.png | /setter/sst/climber-view | no | 1 | input (51x31) | 0 | 0 |  |
| setter-page-colors-390.png | /setter/sst/colors | no | 0 |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-page-colors-1280.png | /setter/sst/colors | no | 0 |  | 0 | 0 |  |
| setter-page-export-390.png | /setter/sst/export | no | 0 |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-page-export-1280.png | /setter/sst/export | no | 0 |  | 0 | 0 |  |
| setter-page-reports-390.png | /setter/sst/reports | no | 12+ (of 14 incl. walls) | V0: 22 up (22x128) | 0 | 10 e.g. 11px "V0" x1 |  |
| setter-page-reports-1280.png | /setter/sst/reports | no | 0 |  | 0 | 0 |  |
| setter-page-tags-390.png | /setter/sst/tags | no | 0 |  | 1 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-page-tags-1280.png | /setter/sst/tags | no | 0 |  | 1 | 0 |  |
| setter-page-walls-390.png | /setter/sst/walls | no | 12+ (of 21 incl. walls) | Move Arch down (36x36) | 1 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-page-walls-1280.png | /setter/sst/walls | no | 12+ (of 21 incl. walls) | Move Arch down (36x36) | 0 | 0 |  |
| setter-settings-390.png | /setter/sst/settings | no | 0 |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-settings-1280.png | /setter/sst/settings | no | 0 |  | 0 | 0 |  |
| setter-tab-assignment-390.png | /setter/sst/assignment | no | 0+ (of 20 incl. walls) |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-tab-assignment-1280.png | /setter/sst/assignment | no | 0 |  | 0 | 10 e.g. 10px "Nov 12" x2 |  |
| setter-tab-gym-390.png | /setter/sst?view=list | no | 0 |  | 0 | 10 e.g. 11px "22" x1 |  |
| setter-tab-gym-1280.png | /setter/sst?view=list | no | 0 |  | 0 | 10 e.g. 11px "22" x1 |  |
| setter-tab-setters-390.png | /setter/sst/setters | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-tab-setters-1280.png | /setter/sst/setters | no | 0 |  | 0 | 0 |  |
| setter-wall-menu-390.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 1 | 4 e.g. 11px "Gym" x1 |  |
| setter-wall-menu-1280.png | /setter/sst/wall/sst-w4490 | no | 1 | Hide completed (51x31) | 0 | 0 |  |
| setter-wall-page-390.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 1 | 4 e.g. 11px "Gym" x1 |  |
| setter-wall-page-1280.png | /setter/sst/wall/sst-w4490 | no | 1 | Hide completed (51x31) | 0 | 0 |  |
| setter-zone-open-390.png | /setter/sst | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-zone-open-1280.png | /setter/sst | no | 0 |  | 1 | 7 e.g. 11.96px "V1" x1 |  |
| setter-look-account-menu-390.png | /setter/sst | no | 0+ (of 20 incl. walls) |  | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-climb-picked-390.png | /setter/sst | no | 0 |  | 3 | 8 e.g. 10px "Nothing up" x2 |  |
| setter-look-climb-picked-1280.png | /setter/sst | no | 2 | V2, Wave Wall 4 (7x107) | 1 | 7 e.g. 11.96px "V4" x2 |  |
| setter-look-map-390.png | /setter/sst | no | 0+ (of 20 incl. walls) |  | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-map-1280.png | /setter/sst | no | 0 |  | 0 | 1 e.g. 10px "Nothing up" x23 |  |
| setter-look-page-calendar-390.png | /setter/sst/calendar | no | 1 | I’m off on owner.audit (you) (51x31) | 1 | 4 e.g. 11px "Gym" x1 |  |
| setter-look-page-calendar-1280.png | /setter/sst/calendar | no | 0 |  | 0 | 0 |  |
| setter-look-page-climber-view-390.png | /setter/sst/climber-view | no | 1 | input (51x31) | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-page-climber-view-1280.png | /setter/sst/climber-view | no | 1 | input (51x31) | 0 | 0 |  |
| setter-look-page-colors-390.png | /setter/sst/colors | no | 0 |  | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-page-colors-1280.png | /setter/sst/colors | no | 0 |  | 0 | 0 |  |
| setter-look-page-export-390.png | /setter/sst/export | no | 0 |  | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-page-export-1280.png | /setter/sst/export | no | 0 |  | 0 | 0 |  |
| setter-look-page-reports-390.png | /setter/sst/reports | no | 12+ (of 14 incl. walls) | V0: 22 up (22x128) | 0 | 10 e.g. 11px "V0" x1 |  |
| setter-look-page-reports-1280.png | /setter/sst/reports | no | 0 |  | 0 | 0 |  |
| setter-look-page-tags-390.png | /setter/sst/tags | no | 0 |  | 1 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-page-tags-1280.png | /setter/sst/tags | no | 0 |  | 1 | 0 |  |
| setter-look-page-walls-390.png | /setter/sst/walls | no | 12+ (of 17 incl. walls) | Move Arch down (36x36) | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-page-walls-1280.png | /setter/sst/walls | no | 12+ (of 19 incl. walls) | Move Arch down (36x36) | 0 | 0 |  |
| setter-look-settings-390.png | /setter/sst/settings | no | 0 |  | 0 | 5 e.g. 10px "Nothing up" x13 |  |
| setter-look-settings-1280.png | /setter/sst/settings | no | 0 |  | 0 | 0 |  |
| setter-look-tab-assignment-390.png | /setter/sst/assignment | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-look-tab-gym-390.png | /setter/sst?view=list | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-look-tab-setters-390.png | /setter/sst/setters | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-look-wall-menu-390.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-look-wall-menu-1280.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 0 | 0 |  |
| setter-look-wall-page-390.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-look-wall-page-1280.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 0 | 0 |  |
| setter-look-zone-open-390.png | /setter/sst | no | 0 |  | 3 | 8 e.g. 10px "Nothing up" x2 |  |
| setter-look-zone-open-1280.png | /setter/sst | no | 0 |  | 1 | 7 e.g. 11.96px "V1" x1 |  |
| setter-lookonly-account-menu-390.png | /setter/sst | no | 0+ (of 20 incl. walls) |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-climb-picked-390.png | /setter/sst | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-lookonly-climb-picked-1280.png | /setter/sst | no | 2 | V2, Wave Wall 4 (7x107) | 1 | 7 e.g. 11.96px "V4" x2 |  |
| setter-lookonly-map-390.png | /setter/sst | no | 0+ (of 20 incl. walls) |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-map-1280.png | /setter/sst | no | 0 |  | 0 | 10 e.g. 10px "Nov 12" x2 |  |
| setter-lookonly-page-calendar-390.png | /setter/sst/calendar | no | 1 | I’m off on owner.audit (you) (51x31) | 1 | 4 e.g. 11px "Gym" x1 |  |
| setter-lookonly-page-calendar-1280.png | /setter/sst/calendar | no | 0 |  | 0 | 0 |  |
| setter-lookonly-page-climber-view-390.png | /setter/sst/climber-view | no | 1 | input (51x31) | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-page-climber-view-1280.png | /setter/sst/climber-view | no | 1 | input (51x31) | 0 | 0 |  |
| setter-lookonly-page-colors-390.png | /setter/sst/colors | no | 0 |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-page-colors-1280.png | /setter/sst/colors | no | 0 |  | 0 | 0 |  |
| setter-lookonly-page-export-390.png | /setter/sst/export | no | 0 |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-page-export-1280.png | /setter/sst/export | no | 0 |  | 0 | 0 |  |
| setter-lookonly-page-reports-390.png | /setter/sst/reports | no | 12+ (of 14 incl. walls) | V0: 22 up (22x128) | 0 | 10 e.g. 11px "V0" x1 |  |
| setter-lookonly-page-reports-1280.png | /setter/sst/reports | no | 0 |  | 0 | 0 |  |
| setter-lookonly-page-tags-390.png | /setter/sst/tags | no | 0 |  | 1 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-page-tags-1280.png | /setter/sst/tags | no | 0 |  | 1 | 0 |  |
| setter-lookonly-page-walls-390.png | /setter/sst/walls | no | 12+ (of 17 incl. walls) | Move Arch down (36x36) | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-page-walls-1280.png | /setter/sst/walls | no | 12+ (of 19 incl. walls) | Move Arch down (36x36) | 0 | 0 |  |
| setter-lookonly-settings-390.png | /setter/sst/settings | no | 0 |  | 0 | 10 e.g. 10px "Oct 23" x2 |  |
| setter-lookonly-settings-1280.png | /setter/sst/settings | no | 0 |  | 0 | 0 |  |
| setter-lookonly-tab-assignment-390.png | /setter/sst/assignment | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-lookonly-tab-assignment-1280.png | /setter/sst/assignment | no | 0 |  | 0 | 0 |  |
| setter-lookonly-tab-gym-390.png | /setter/sst?view=list | no | 0 |  | 0 | 10 e.g. 11px "29" x1 |  |
| setter-lookonly-tab-gym-1280.png | /setter/sst?view=list | no | 0 |  | 0 | 3 e.g. 11px "39" x1 |  |
| setter-lookonly-tab-setters-390.png | /setter/sst/setters | no | 0 |  | 0 | 4 e.g. 11px "Gym" x1 |  |
| setter-lookonly-tab-setters-1280.png | /setter/sst/setters | no | 0 |  | 0 | 0 |  |
| setter-lookonly-wall-menu-390.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 1 | 4 e.g. 11px "Gym" x1 |  |
| setter-lookonly-wall-menu-1280.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 3 | 0 |  |
| setter-lookonly-wall-page-390.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 1 | 4 e.g. 11px "Gym" x1 |  |
| setter-lookonly-wall-page-1280.png | /setter/sst/wall/sst-w4490 | no | 0 |  | 3 | 0 |  |
| setter-lookonly-zone-open-390.png | /setter/sst | no | 0 |  | 3 | 9 e.g. 10px "Nov 5" x2 |  |
| setter-lookonly-zone-open-1280.png | /setter/sst | no | 0 |  | 1 | 7 e.g. 11.96px "V1" x1 |  |
| spray-gym-climbs-390.png | /spray/gym/sst/climbs?show=liked | no | 0 |  | 0 | 0 |  |
| spray-gym-climbs-1280.png | /spray/gym/sst/climbs?show=liked | no | 0 |  | 0 | 0 |  |
| spray-leaderboard-390.png | /spray/gym/sst/leaderboard | no | 0 |  | 0 | 0 |  |
| spray-leaderboard-1280.png | /spray/gym/sst/leaderboard | no | 0 |  | 0 | 0 |  |
| spray-lists-390.png | /spray/gym/sst/lists | no | 0 |  | 0 | 0 |  |
| spray-lists-1280.png | /spray/gym/sst/lists | no | 0 |  | 0 | 0 |  |
| spray-new-problem-390.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/new | no | 2 | Choose a hold (133x24) | 1 | 0 |  |
| spray-new-problem-1280.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/new | no | 2 | Choose a hold (133x24) | 0 | 0 |  |
| spray-past-390.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/past | no | 0 |  | 0 | 0 |  |
| spray-past-1280.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/past | no | 0 |  | 0 | 0 |  |
| spray-problem-390.png | /spray/problem/683da9da-d2f4-4987-aab9-85c1e0922eb4 | no | 0 |  | 1 | 0 |  |
| spray-problem-1280.png | /spray/problem/683da9da-d2f4-4987-aab9-85c1e0922eb4 | no | 0 |  | 1 | 0 |  |
| spray-problem-from-wall-390.png | /spray/problem/683da9da-d2f4-4987-aab9-85c1e0922eb4?list=photo%3Dc5359341-51c7-4592-afee-a7291e84d270%26mine%3D0%26sort%3Dnew%26vq%3D1 | no | 0 |  | 1 | 0 |  |
| spray-problem-from-wall-1280.png | /spray/problem/683da9da-d2f4-4987-aab9-85c1e0922eb4?list=photo%3Dc5359341-51c7-4592-afee-a7291e84d270%26mine%3D0%26sort%3Dnew%26vq%3D1 | no | 0 |  | 1 | 0 |  |
| spray-saved-390.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/saved | no | 0 |  | 0 | 0 |  |
| spray-saved-1280.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/saved | no | 0 |  | 0 | 0 |  |
| spray-wall-390.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003 | no | 0 |  | 0 | 0 |  |
| spray-wall-1280.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003 | no | 0 |  | 0 | 0 |  |
| spray-staff-holds-editor-390.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/holds | no | 0 |  | 0 | 0 |  |
| spray-staff-holds-editor-1280.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003/holds | no | 0 |  | 0 | 0 |  |
| spray-staff-problem-edit-390.png | /spray/problem/683da9da-d2f4-4987-aab9-85c1e0922eb4/edit | no | 2 | Choose a hold (133x24) | 1 | 0 |  |
| spray-staff-problem-edit-1280.png | /spray/problem/683da9da-d2f4-4987-aab9-85c1e0922eb4/edit | no | 2 | Choose a hold (133x24) | 0 | 0 |  |
| spray-staff-wall-390.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003 | no | 0 |  | 0 | 0 |  |
| spray-staff-wall-1280.png | /spray/12213320-f6e4-45b4-bac4-494e73c20003 | no | 0 |  | 0 | 0 |  |
| state-error-gym-390.png | /gym/sst | no | 1 | Silver Street, switch gym (149x25) | 0 | 0 | failed: GET /api/gyms/sst net::ERR_CONNECTION_REFUSED; failed: GET /api/me?gym=sst net::ERR_CONNECTION_REFUSED |
| state-error-gym-1280.png | /gym/sst | no | 1 | Silver Street, switch gym (149x25) | 0 | 0 | failed: GET /api/gyms/sst net::ERR_CONNECTION_REFUSED; failed: GET /api/me?gym=sst net::ERR_CONNECTION_REFUSED |
| state-error-gym-20s-390.png | /gym/sst | no | 1 | Silver Street, switch gym (149x25) | 0 | 0 | failed: GET /api/gyms/sst net::ERR_CONNECTION_REFUSED; failed: GET /api/me?gym=sst net::ERR_CONNECTION_REFUSED |
| state-error-gym-20s-1280.png | /gym/sst | no | 1 | Silver Street, switch gym (149x25) | 0 | 0 | failed: GET /api/gyms/sst net::ERR_CONNECTION_REFUSED; failed: GET /api/me?gym=sst net::ERR_CONNECTION_REFUSED |
| state-error-inbox-390.png | /inbox | no | 0+ (of 21 incl. walls) |  | 0 | 0 | http 500: GET /api/me/climbs?gym=sst; http 500: GET /api/me/inbox?gym=sst; http 500: GET /api/me/profile; http 500: GET /api/me/sent?gym=sst |
| state-error-inbox-1280.png | /inbox | no | 0 |  | 0 | 0 | http 500: GET /api/me/climbs?gym=sst; http 500: GET /api/me/inbox?gym=sst; http 500: GET /api/me/profile; http 500: GET /api/me/sent?gym=sst |
| state-error-map-390.png | / | no | 0 |  | 0 | 0 | failed: GET /api/gyms/sst net::ERR_CONNECTION_REFUSED; failed: GET /api/gyms/sst/state net::ERR_CONNECTION_REFUSE; failed: GET /api/me?gym=sst net::ERR_CONNECTION_REFUSED |
| state-error-map-1280.png | / | no | 0 |  | 0 | 0 | failed: GET /api/gyms/sst net::ERR_CONNECTION_REFUSED; failed: GET /api/gyms/sst/state net::ERR_CONNECTION_REFUSE; failed: GET /api/me?gym=sst net::ERR_CONNECTION_REFUSED |
| state-error-you-390.png | /you | no | 0+ (of 22 incl. walls) |  | 0 | 0 | http 500: GET /api/me/climbs?gym=sst; http 500: GET /api/me/dna; http 500: GET /api/me/inbox?gym=sst; http 500: GET /api/me/profile; http 500: GET /api/me/progress; http 500: GET /api/me/projects; http 500: GET /api/me/sent?gym=sst; http 500: GET /api/me/sessions |
| state-error-you-1280.png | /you | no | 1 | Try again (97x36) | 0 | 0 | http 500: GET /api/me/climbs?gym=sst; http 500: GET /api/me/dna; http 500: GET /api/me/inbox?gym=sst; http 500: GET /api/me/profile; http 500: GET /api/me/progress; http 500: GET /api/me/projects; http 500: GET /api/me/sent?gym=sst; http 500: GET /api/me/sessions |
| state-loading-map-390.png | / | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |
| state-loading-map-1280.png | / | no | 0 |  | 0 | 0 | http 401: GET /api/me?gym=sst |

## 3. Findings, most severe first

"Defect" means clearly broken and fixable without changing how the screen looks or flows. "Design-choice" means inconsistent or unpolished, but fixing it changes the look, so the owner has to pick. Code locations are where the thing is drawn as far as I could tell from a quick search; I did not read the logic.

**A note on the rules themselves.** `DESIGN.md` "Core look (2026-12-15)" says the one main action is indigo `#7C1FFF`. What ships is pink (STATUS, #228 "pink main buttons instead of turquoise") on most screens and the wall colour on the climb sheet. Several findings below are only "wrong" against the written rule; the rule or the screens need to be brought back together.

### vis-1 · high · defect · setter wall labels pile on top of each other
Shots: `setter-map-390.png`, `setter-look-map-390.png`, `setter-tab-assignment-390.png`, `setter-day-start-390.png`, `setter-tab-assignment-1280.png`, `setter-map-1280.png`.
On the setter map at rest, wall names with their date and age lines overlap each other and the walls: Arch / Arch 1 / Arch 2 / Arch 3, Pearl Portside / Pearl Starboard and Hummingbird 9 / 10 / 11 are unreadable at 390 px, and Hummingbird 8's label shows only a stray "8" in the middle of the floor. In the opened zone a stray "12" floats at the right edge over the cards (`setter-zone-open-390.png`, `setter-climb-picked-390.png`). The dates and ages are 10 px (vis-9). On laptop it is better but still crowded at Arch and Pearl.
Likely: `apps/web/src/setter/GymFloorMap.tsx` (labels, `data-setter-label`); the belt map in `apps/web/src/setter/day/DayBoard.tsx`.

### vis-2 · high · defect · the gym sheet never gives up loading
Shots: `state-error-gym-390.png`, `state-error-gym-1280.png`.
With every `/api` call refused, `/gym/sst` still says "Loading the gym page" after 20 s (`state-error-gym-20s-390.png`, `state-error-gym-20s-1280.png`), with no error and no Try again, while the map behind it, given the same failure, shows "Can't reach VEKT. Check your connection and try again." (`state-error-map-390.png`).
Likely: `apps/web/src/gympage/GymPage.tsx`, `gympage/GymPageLoading.tsx`, `gympage/GymSheetParts.tsx`.

### vis-3 · medium · defect (inferred from code and seen) · the setting day can't start a strip at Silver Street on the live build
Shots: `setter-day-wall-390.png`, `setter-day-strip-ready-390.png`, `setter-day-strip-ready-1280.png`.
With the gym run by VEKT (adopted locally) and the live flag `VITE_BELT=1`, tapping any climb that is up on `/setter/sst/day/<today>` opens the glass grade cards instead of marking the first climb of a strip; the second tap moves the cards. "Strip N climbs" never appeared, so strip, set and Publish could not be reached. In code, `DayBoard.tsx` sends every tap on an up climb to the cards while nothing is marked (`if (MOCK && !marks.a && (!job || job.state === 'up')) return toBelt(id)`, around line 468), and nothing else I found sets the first mark, so I believe the strip bar is unreachable at Silver Street whenever the belt is on. Today live Silver Street is look-only, so nobody hits this yet; it matters the day the gym goes back to VEKT. (The e2e test drives stripping on a build without the belt.)
Likely: `apps/web/src/setter/day/DayBoard.tsx` (`MOCK`, `tapClimb`, `toBelt`).

### vis-4 · medium · design-choice · the main action looks different on every screen
Shots: `climber-in-climb-sheet-390.png` (Log a send filled sky blue, the wall colour), `climber-in-climb-sheet-320.png` (turquoise), `spray-problem-390.png` (Log a send filled pink), `climber-out-you-390.png` (Sign in: small pink pill inside the content), `climber-out-gym-switcher-390.png` (Sign in: a plain row with a chevron), `climber-in-onboarding-profile-390.png` and `climber-out-welcome-390.png` (white pills), `setter-look-tab-gym-390.png` (pink).
The same "do the thing" control is wall-coloured on the climber's climb sheet, pink on the spray problem, white on welcome and onboarding, and on signed-out sheets sometimes a pill and sometimes a row. `DESIGN.md` says one indigo action and "wall colour never on a fill behind words"; `ClimbSheet.tsx`'s header comment says the wall-colour fill is deliberate. The climber and spray "Log a send" tiles are the same control and should look the same.
Likely: `apps/web/src/climbsheet/ClimbSheet.tsx`, `apps/web/src/spray/ProblemSheet.tsx`, `apps/web/src/mapfirst/YouSheet.tsx`, `apps/web/src/screens/Onboarding.tsx`.

### vis-5 · medium · design-choice · after a quick log the dock becomes a paragraph
Shots: `climber-in-after-log-settled-390.png`, `climber-in-after-log-settled-1280.png` (and `climber-in-after-log-dock-390.png` for the moment before).
About 1 s after the flick the dock is "Sent V2 · Add details › / Undo", which reads well. A few seconds later Map layers grows into a 7-line block: "Sent V2 · +10 XP. Unverified location. Saved, but no territory: your phone didn't confirm you're at the gym. To take territory, allow location for VEKT and log from inside the gym." in small muted text, covering a third of the map. The dock is meant to be a glance.
Likely: `apps/web/src/map/hold/LogDock.tsx`, `apps/web/src/map/dockFaces.tsx`.

### vis-6 · medium · design-choice · headers and back buttons differ by side
Shots: `climber-in-settings-390.png` (title left, round close), `spray-saved-390.png` (centered title bar with back, then "Saved" again as a big title), `spray-new-problem-390.png`, `spray-leaderboard-390.png` (centered titles), `setter-look-page-reports-390.png` (back + title as a full page with the tab bar), `setter-look-settings-390.png`, `setter-page-colors-390.png`, `setter-page-walls-390.png` (the same kind of sub-page as a sheet over the dimmed setter page), `setter-tab-gym-390.png` (glass gym pill above a big title).
Climber sheets put the title at the left with a round close. Spray pages use a centered title bar. Setter sub-pages are sometimes full pages (Reports, the wall page, Calendar) and sometimes sheets (Gym settings, Colors, Walls). The Spray "Saved" page shows its title twice.
Likely: `apps/web/src/spray/*Screen.tsx` page heads, `apps/web/src/setter/routes.tsx` (which routes are sheets).

### vis-7 · medium · design-choice · the same control looks different on climber, setter and spray
Shots: `setter-look-page-reports-390.png` and `setter-wall-page-390.png` (picked segment or tab is a filled pink capsule), `spray-leaderboard-390.png` (picked segment is pink text in an outline), `spray-new-problem-390.png` (pink text, no fill), `setter-map-390.png` (active tab a filled pink capsule), `state-error-map-390.png` / `state-error-inbox-390.png` / `state-error-you-390.png` (Try again as an underlined link, a full-width pill, and a small pill), `climber-in-lists-390.png` vs `spray-lists-390.png` (New list as a "+" row vs a pill). At 1280, Reports shows two pink fills at once (picked tab and picked range, `setter-look-page-reports-1280.png`).
`DESIGN.md` says a picked chip is plain white with no rim.

### vis-8 · medium · defect · more than two text greys
Automatic (every text node's colour). Besides `--fg` (242,242,243) and `--fg-muted` (154,153,161), visible text uses: `#8E8D95` (climb sheet "This week / You" labels, gym sheet, legal "Updated" line: `climber-in-climb-sheet-390.png`, `climber-out-gym-switcher-390.png`, `climber-out-privacy-390.png`), `#77767E` (You's chart axis "8 weeks ago / This week": `climber-in-you-390.png`), `#A9A8B0` (setter zone subtitle: `setter-zone-open-390.png`), `#D9D8DE` (privacy and terms body text), `#E4E3E8` (spray sheet text) and `#9A99A2` (a near-copy of muted on You and the setter map). Mapping each to `--fg` / `--fg-muted` barely changes the look.
Likely: hard-coded colours in `climbsheet/ClimbSheet.tsx`, `you/YouView.tsx`, `legal/Legal.tsx`, `setter/day/` zone head, `spray/ProblemSheet.tsx`.

### vis-9 · medium · design-choice · text under 12 px on the phone
Automatic. Map climb chips are 10 px ("V4", on every wall/zone screen); setter map dates and ages are 10 px ("Nov 5", "6+ weeks old"); setter tab bar labels are 11 px ("Gym", "Map", "Setters", "Assignment"); You's chart axis and the climb sheet's small labels are 12-13 px but grey (vis-8). The type scale's smallest step is 12 (`.type-caption`).

### vis-10 · medium · defect · touch targets under 44 px on the phone
Automatic, worst first (390 px): Terms and Privacy Policy links on sign-in, 44x18 and 101x18 (`climber-out-signin-390.png`); spray "Choose a hold" select, 133x24 (`spray-new-problem-390.png`); setter Gym tab grade chart bars are buttons 22-24 px wide (`setter-tab-gym-390.png`, `setter-look-page-reports-390.png`); setter Walls reorder arrows 36x36 (`setter-page-walls-390.png`); the "I'm off" switch on Setters, 51x31; the climb sheet's "0 sends this week. Who sent it" button, 117x43. Map walls themselves can be tiny (Comp Wall 15 is 7x72 at gym zoom) but that is the map. The full list per screen is in the table and in `results.jsonl`.

### vis-11 · medium · design-choice · laptop layouts are mostly a phone column
Shots: `climber-out-signup-1280.png`, `climber-in-onboarding-profile-1280.png`, `setter-look-settings-1280.png` (forms in a narrow column hugging the left, two thirds of the screen empty), `setter-wall-page-1280.png` (a six-part segmented control stretched across 1,000 px over a small 3D wall), `climber-in-climb-sheet-1280.png` and `climber-out-climb-sheet-1280.png` (the climb sheet is a phone-width panel, its lower half empty), `spray-wall-1280.png` (the sheet bottom-left, the photo off to the right of centre, a dark void top-left). The map and the side panel at 1280 work; the full pages and forms do not use the width.

### vis-12 · low · design-choice · a tapped wall opens off to one side
Shots: `climber-in-wall-focus-390.png`, `climber-out-wall-tap-390.png`, `climber-in-climb-sheet-320.png`, `setter-look-zone-open-1280.png`, `setter-zone-open-390.png`.
Tapping Hummingbird 8 ("12 climbs") at 390 frames the wall against the right edge, running off the top, with the left 60% of the screen empty floor. Every mark that is drawn is fully on screen (counted: 7 drawn, 7 inside, on Hummingbird 8, Arch, Comp Wall 13 and 17); the climbs not drawn are on faces turned away, which `docs/STATUS.md` says is by design ("shows two in three"). So nothing is cut; it just looks lopsided, and the header says 12 while 7 to 8 marks show. On the setter side at 1280, a yellow V5 on Wave Wall 4 sits under the top-right turn buttons, and at 390 the last V1 is half off the right edge (seen in the shots, not counted).
Likely: `apps/web/src/map/camera.ts` (the wall fit) and the setter zone fit in `apps/web/src/setter/day/`.

### vis-13 · low · defect · a signed-in account without a profile lands on the map
Shot: none distinct (the map looks normal). Signing in with the dev sign-in as a fresh account (no name, no birth year, terms not agreed) opens the map with no Profile step; `/api/me/sent` answers 403 `profile_incomplete` on every load, which shows as a console error. Through the screens, the sign-in goes on to the Profile step, so this only bites an account whose sign-up was interrupted. Inferred for real providers (Google, Apple, e-mail code), not seen.
Likely: the first-run gate in `apps/web/src/router.tsx` / `screens/Onboarding.tsx`.

### vis-14 · low · defect · wrapping at 320 px
Shots: `climber-in-climb-sheet-320.png` ("0 / sends" on two lines, the chevron left behind), `climber-in-you-320.png` ("Sends this / month").

### vis-15 · low · defect · Past versions lists one and says there are none
Shot: `spray-past-390.png`. The page lists "Photo 1 · Now · 2 problems" and below it "This wall has no past versions with problems."
Likely: `apps/web/src/spray/PastVersions.tsx`.

### vis-16 · low · defect · setter Gym chart cuts its last labels
Shot: `setter-tab-gym-390.png`. The x axis ends "V10 V11 V1": the V12 label is clipped at the right edge. Reports ends with "V?", which may be meant (ungraded) but reads like a glitch.

### vis-17 · low · defect · empty bands
Shots: `setter-lookonly-page-walls-390.png`, `setter-look-page-walls-1280.png` (about 120 px of nothing between the Walls header and the list in the look-only state; when the gym is run by VEKT a + sits in the header and the gap is gone), `spray-staff-holds-editor-390.png` (a dark empty band between "The Board · 40° · Photo 1" and the photo).

### vis-18 · low · design-choice · the spray editor asks for a hold's role twice
Shot: `spray-new-problem-390.png`, `spray-staff-problem-edit-390.png`. Under the photo is a segmented "Start 0 / Hand 0 / Foot 0 / Finish 0", and further down a second row of "Start / Hand / Foot / Finish / Not used" chips for the chosen hold. Two controls for one choice, and the second is greyed until a hold is picked.

### vis-19 · low · defect · no tab is highlighted on the setting day
Shot: `setter-day-start-390.png`. On `/setter/sst/day/<today>` the bottom bar has no active tab, though the day is reached from Assignment.

### vis-20 · low · design-choice · Assignment says "Today" twice, above its own title
Shot: `setter-look-tab-assignment-390.png`. The date control reads "Today ˅ / Today · 21 Dec" and sits above the page title "Assignment".

### vis-21 · low · design-choice · one non-Bricolage text
Automatic. The big grade numerals on the setter wall page's swipe cards are Arial (inline `fontFamily: 'Arial, Arimo, Helvetica, sans-serif'` in `apps/web/src/setter/zone/WallSwipe.tsx`, line 116). Everything else is Bricolage Grotesque. Possibly deliberate to match printed tags; `DESIGN.md` says Bricolage everywhere.

### vis-22 · low · defect · lab prototypes are reachable on the production build
`/lab/halftone-map` and `/lab/world` load and render the map on the live-flag build (printed text: "Arch 16 of 62 Pearl 8 of 37 …"). `/mastery-proto` and `/dna-spike` correctly show Not found. Whether `/lab/*` is meant to ship is the owner's call; it is public on the site if so.
Likely: `apps/web/src/router.tsx`.

### vis-23 · low · design-choice · wall colour on You's chart and level bar
Shot: `climber-in-you-390.png`. The 8-week bar and the Level bar are turquoise (the wall colour). `DESIGN.md`: wall colour "never on … a chart". The chart rule is still marked open.
Likely: `apps/web/src/you/YouView.tsx`.

### vis-24 · low · design-choice · smaller inconsistencies
- Welcome's "Get started" opens a screen titled "Sign in", the same as "I have an account" apart from "Step 1 of 2" (`climber-out-signup-390.png`, `climber-out-signin-390.png`). (The test-account buttons there exist only on dev and staging.)
- The map's loading card is an empty "Momentum Silver Street" box with no progress text, while the gym pill says "Silver Street" (`state-loading-map-390.png`).
- The Projects sheet's grabber is turquoise; Inbox's and Settings' are grey (`climber-in-projects-390.png`, `climber-in-inbox-390.png`).
- Session rows squeeze the climb's text into three lines beside "Not scored ›" and a ⋯ button (`climber-in-session-390.png`).
- The spray wall has two "+" buttons with different jobs: add a problem (top) and zoom in (bottom right) (`spray-wall-390.png`).
- The climb sheet's Log a send / Project tiles and the spray Log / Save / Like tiles are rounded rectangles; `DESIGN.md` allows only round or pill buttons (they are `GlassTile`, which is in the kit, so this is a rule question).
- The grade card's "Change" button on the setting map draws its own pink (`background: '#FF4FA3'` inline in `apps/web/src/setter/day/BeltInfo.tsx`, line 29) instead of the kit's filled action.
- The "New terms" screen has one button and no way back or out (no sign-out) (`climber-in-agree-needed-390.png`).
- Onboarding step 1 is the pink halftone poster, step 2 is plain dark (`climber-out-signup-390.png` vs `climber-in-onboarding-profile-390.png`).

### What looked right
No horizontal overflow on any of the 228 captures, at any width. No console errors beyond the expected signed-out 401, the forced error states, a cancelled `POST /api/me/inbox/seen` when leaving the Inbox (harmless), and the 403 in vis-13. Every glass menu (Map layers, ⋯ on the climb sheet, the setter wall ⋮) uses the same layout: label, icon at the end, hairlines. Sheets share one grabber-title-close head on the climber side. The radial flick, Undo and the "Sent" state worked at both sizes. The setter laptop rail and the setter phone tab bar both work.

### Not checked
Motion (springs, interruption, momentum, depth dimming) needs frame-by-frame capture and was not judged; the stills show the map behind a menu is not visibly dimmed (`climber-in-layers-menu-390.png`), which may be the 0.5 depth at 22% or may be missing. Real phone, WebKit, reduced motion and live data were not tried.
