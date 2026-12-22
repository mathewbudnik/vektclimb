# VEKT full audit, 2026-12-21

Audited: `main` at `9833906f` (what is live). 16 areas were each read by one reader and then by a second whose job was to disprove the findings. Nothing here was changed on live or staging.

**Result:** no critical findings. 288 confirmed (7 high, 90 medium, 191 low), 9 disproved, 9 not settled from code alone.

## On-screen sweep

228 screens were opened on a local copy at phone (390 px) and laptop (1280 px) sizes, plus 320 px and tablet once each. Findings vis-1 to vis-24 are in [visual.md](visual.md). The screenshots are in `shots/` beside this file and are not committed (34 MB).

## By area

| Area | Confirmed high | medium | low | Map and notes |
|---|---|---|---|---|
| Security: climber API | 0 | 5 | 13 | [sec-routes.md](sec-routes.md) |
| Security: setter back end and Plastic | 1 | 4 | 17 | [sec-setter.md](sec-setter.md) |
| Security: user content | 0 | 4 | 9 | [sec-spray-feed.md](sec-spray-feed.md) |
| Security: sign-in and platform | 0 | 1 | 14 | [sec-platform.md](sec-platform.md) |
| Back end: data | 0 | 3 | 12 | [be-data.md](be-data.md) |
| Back end: speed | 0 | 8 | 10 | [be-perf.md](be-perf.md) |
| Climber flows | 0 | 11 | 10 | [fe-climber.md](fe-climber.md) |
| Setter flows | 1 | 9 | 15 | [fe-setter.md](fe-setter.md) |
| Spray wall flows | 1 | 5 | 9 | [fe-spray.md](fe-spray.md) |
| Front end: speed | 0 | 1 | 12 | [fe-perf.md](fe-perf.md) |
| Styling | 0 | 6 | 18 | [style.md](style.md) |
| Motion | 0 | 4 | 11 | [motion.md](motion.md) |
| Layout and accessibility | 0 | 5 | 9 | [responsive-a11y.md](responsive-a11y.md) |
| App store and production readiness | 4 | 11 | 9 | [native-ready.md](native-ready.md) |
| Repo and tests | 0 | 9 | 13 | [hygiene.md](hygiene.md) |
| Front end and back end agreement | 0 | 4 | 10 | [api-contract.md](api-contract.md) |

Each notes file starts with a map of its area (screens and how you reach them, or routes and who may call them).

## High

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| sec-setter-1 | high | Three climb-edit routes change the climber map at a gym run by Plastic | `worker/src/setter/climbs.ts:211` | being fixed |
| fe-setter-1 | high | A look-only gym still opens the climb editor, and its Save goes through to the climber map | `web/src/setter/ClimbScreen.tsx:27` | being fixed |
| fe-spray-1 | high | Back from a just-saved problem lands on the setter again | `web/src/spray/ProblemSetter.tsx:509` | being fixed |
| native-ready-1 | high | Privacy policy never mentions location, but every send stores the phone's position | `web/src/legal/copy.ts:15` | held |
| native-ready-2 | high | A setter cannot turn setter push off in the iPhone app | `web/src/setter/live/PushSettings.tsx:96` | being fixed |
| native-ready-4 | high | Nothing records an error, on the phone or on the server | `worker/wrangler.jsonc:36` | held |
| native-ready-6 | high | Known blocker: the TestFlight app cannot sign in against live, and the App Review login does not exist yet | `worker/src/auth.ts:66` | your call |

## Every finding


### Security: climber API

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| sec-routes-2 | medium | A crewmate's private session day still shows in the crew feed | `worker/src/routes/crew.ts:247` | being fixed |
| sec-routes-3 | medium | The league board is public and carries account ids, grades and send counts for hidden names | `worker/src/routes/league.ts:123` | your call |
| sec-routes-5 | medium | One client can fill a gym's live socket room and cut everyone else off | `worker/src/gym-room.ts:896` | being fixed |
| sec-routes-6 | medium | Three throwaway accounts can hide a player's name, a crew name, a comment or a staff post without being able to see it | `worker/src/routes/reports.ts:74` | your call |
| sec-routes-8 | medium | The production Worker also answers on workers.dev and on preview URLs | `worker/wrangler.jsonc:37` | your call |
| sec-routes-1 | low | The phone apps read as signed out on the gym payload (viewer looked up only when a cookie is present) | `worker/src/routes/gym.ts:343` | being fixed |
| sec-routes-4 | low | Private account only covers the climber page; session pages and the feed ignore it | `worker/src/routes/sessionDetail.ts:41` | your call |
| sec-routes-7 | low | The JSON data export has no rate limit | `worker/src/routes/export.ts:14` | being fixed |
| sec-routes-9 | low | No security headers are set in the repo | `worker/src/index.ts:126` | being fixed |
| sec-routes-10 | low | The session comment hourly limit resets when a comment is deleted | `worker/src/routes/sessionDetail.ts:250` | being fixed |
| sec-routes-11 | low | A deleted send still lets its climber scout and name the climb | `worker/src/routes/scout.ts:39` | your call |
| sec-routes-12 | low | Send and try times have no lower bound, so a send can be dated before its climb existed | `worker/src/routes/log.ts:288` | being fixed |
| sec-routes-13 | low | A display-name change does not tell the live maps | `worker/src/routes/me.ts:160` | being fixed |
| sec-routes-14 | low | The owner's report review page reads every open report with no limit | `worker/src/routes/reports.ts:259` | being fixed |
| sec-routes-15 | low | The JSON export carries other players' account ids, against its own stated rule | `worker/src/routes/export.ts:51` | being fixed |
| sec-routes-16 | low | Latent: beta video uploads have no quota or rate limit (matters before R2 is switched on) | `worker/src/routes/beta.ts:93` | being fixed |
| sec-routes-17 | low | Latent: magic-link sends and staging passcode tries are not rate limited | `worker/src/auth.ts:376` | being fixed |
| sec-routes-18 | low | Small missing caps: follows, import preview, hourly send count, crew invite code | `worker/src/routes/follows.ts:12` | your call |

Second reader also noted: Nothing new traced end to end. Two notes from the reading: (1) routes/gym.ts:343-345 sets Vary: Cookie only; once the viewer is also resolved from the authorization header (the fix for sec-routes-1), the header should add Authorization to Vary as well, or the private answer could share a cache key with the public one. (2) Not read in this pass and still open from the finder's list: the tries lower bound (projects.ts:41), VISIBLE_CLIPS_SQL vs private_account (beta.ts), and Better Auth's default rate limits.

### Security: setter back end and Plastic

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| sec-setter-1 | high | Three climb-edit routes change the climber map at a gym run by Plastic | `worker/src/setter/climbs.ts:211` | being fixed |
| sec-setter-2 | medium | Setting-day job writes use client-made ids with no gym or wall scope | `worker/src/setter/jobs.ts:548` | being fixed |
| sec-setter-3 | medium | Two adopt requests at once duplicate every current set and climb | `worker/src/setter/adopt.ts:31` | being fixed |
| sec-setter-8 | medium | Adopt is a head-setter button that stops the Plastic sync, with no way back | `worker/src/setter/gym.ts:62` | your call |
| sec-setter-11 | medium | PUT /climbs/:id edits climbs of past sets and stripped climbs | `worker/src/setter/climbs.ts:222` | being fixed |
| sec-setter-4 | low | A Plastic read already running can reset walls right after a gym is adopted | `worker/src/sync/scheduled.ts:112` | being fixed |
| sec-setter-5 | low | Strip and delete accept climbs from past sets | `worker/src/setter/strip.ts:66` | being fixed |
| sec-setter-6 | low | A publish that fails at its last step leaves the wall live but the set still pending | `worker/src/setter/publish.ts:161` | being fixed |
| sec-setter-7 | low | Publishing a day or a job goes wall by wall and can stop halfway | `worker/src/setter/publishDay.ts:125` | being fixed |
| sec-setter-9 | low | Who may put climbs live is a different rule on different routes | `worker/src/setter/sets.ts:169` | your call |
| sec-setter-10 | low | Adding staff can remove the gym's last head setter | `worker/src/setter/staff.ts:55` | being fixed |
| sec-setter-12 | low | POST /climbs/strip answers before checking who is asking | `worker/src/setter/strip.ts:93` | being fixed |
| sec-setter-13 | low | 'Set now' ignores a lost publish and can leave an empty pending set blocking the wall | `worker/src/setter/sets.ts:99` | being fixed |
| sec-setter-14 | low | No index stops two live sets on one wall when a job publish and a set publish collide | `worker/src/sets/fresh.ts:74` | being fixed |
| sec-setter-15 | low | Day plan save skips its stale check when the client sends no rev | `worker/src/setter/day.ts:230` | being fixed |
| sec-setter-16 | low | A head setter can rename the gym and change its time zone, Plastic-run or not | `worker/src/setter/admin.ts:428` | your call |
| sec-setter-17 | low | Setter ids saved on a climb are not checked against the gym's staff | `worker/src/setter/climbs.ts:225` | being fixed |
| sec-setter-18 | low | The Plastic dot write can undo an edit made in Plastic during the send | `worker/src/plastic/write.ts:232` | being fixed |
| sec-setter-20 | low | Hard deletes leave photos and videos behind | `worker/src/setter/resetPlan.ts:162` | being fixed |
| sec-setter-22 | low | Changing a color's hex does not update climbs already on the map | `worker/src/setter/colors.ts:36` | being fixed |
| sec-setter-24 | low | Taking a wall down is several separate writes | `worker/src/setter/admin.ts:87` | being fixed |
| sec-setter-25 | low | A resumed Plastic send only looks at the wall's last five sets for its own | `worker/src/plastic/write.ts:191` | being fixed |

Disproved: sec-setter-19 (Resetting a plan already sent to Plastic leaves the pending set in Plastic); sec-setter-21 (The style route stores tags without checking them); sec-setter-23 (A job spot's color can be deleted before publish and fail the whole publish).

Second reader also noted: 1) apps/worker/src/setter/jobs.ts ~line 520 (the 'moved' query in putUp) and line 213 (after-publish fix, UPDATE climbs ... WHERE source_id = ?): neither is scoped to the gym. With a spot id that equals another gym's setter climb id, publish moves that gym's live climbs row and its sends (sendsAlong) into this gym's set. This is the strongest part of sec-setter-2 and the finder did not cite it. 2) apps/web/src/setter/WallScreen.tsx:641: tapping a card in a past set opens the full editor whenever runByVekt is true, and ClimbScreen.tsx:140 leaves Save enabled, so sec-setter-11 is a normal-tap path, not a crafted request. 3) Existence check before auth is a pattern, not one route: apps/worker/src/setter/climbs.ts:195 and 214 (GET/PUT /climbs/:id), strip.ts:107 (DELETE /climbs/:id), publishDay.ts:173 (POST /climbs/:id/publish) all answer 404 to a signed-out caller for unknown ids and 401 for real ones. Low. 4) apps/worker/src/setter/jobs.ts:429 onward (POST /jobs/:id/open, take back): runs UPDATE setter_climbs SET deleted_at by spot id with no dropDeletedClimbMedia call, same media-orphan class as sec-setter-20.

### Security: user content

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| sec-spray-feed-1 | medium | Spray activity list shows private-account and suspended climbers | `worker/src/spray/social.ts:502` | being fixed |
| sec-spray-feed-4 | medium | One session or climb comment can fill many screens (no cap on lines or stacked marks, links allowed) | `packages/shared/src/feed.ts:217` | being fixed |
| sec-spray-feed-5 | medium | Privacy text says Private account shows 'only your name'; sessions, milestones and lists still show | `web/src/legal/copy.ts:37` | your call |
| sec-spray-feed-6 | medium | Three accounts can hide any name, comment, clip or staff post; reporting needs no sight of the target and works while suspended | `worker/src/routes/reports.ts:79` | your call |
| sec-spray-feed-2 | low | After a review, the same reporters can never hide an item again, even when its content changed | `worker/src/routes/reports.ts:144` | being fixed |
| sec-spray-feed-3 | low | A suspended player's comments and sessions stay visible | `worker/src/routes/climbComments.ts:20` | being fixed |
| sec-spray-feed-7 | low | Beta clip uploads have no rate limit or storage cap (dormant: R2 is not bound in production) | `worker/src/routes/beta.ts:93` | being fixed |
| sec-spray-feed-8 | low | Session page loads every comment with no page size | `worker/src/routes/sessionDetail.ts:87` | being fixed |
| sec-spray-feed-9 | low | Two overlapping uploads of one clip leave an orphaned video in R2 | `worker/src/routes/beta.ts:115` | being fixed |
| sec-spray-feed-10 | low | Follow, block, reaction and feed-reaction writes have no rate limit | `worker/src/routes/feedReactions.ts:26` | being fixed |
| sec-spray-feed-11 | low | Account purge leaves other players' session and milestone reactions that carry the deleted player's id | `worker/src/purge.ts:110` | being fixed |
| sec-spray-feed-12 | low | A signed clip link keeps playing after the clip is held, reported or its author blocked | `worker/src/routes/beta.ts:200` | being fixed |
| sec-spray-feed-14 | low | Deleting a session comment leaves its reports and hold behind | `worker/src/routes/sessionDetail.ts:250` | being fixed |

Disproved: sec-spray-feed-13 (Recap card SVG is served from the app origin with no sandbox or nosniff).

Second reader also noted: Nothing new traced to a concrete failure. Two things seen in passing but not followed through: (1) apps/worker/src/spray/leaderboard.ts:33-35 drops private accounts but does not read suspended_until, the same gap as finding 1/3 for the spray leaderboard; (2) apps/worker/src/routes/beta.ts:108 trusts the declared body length via bodyLength() before streaming to R2 at line 116 - whether a body longer than its Content-Length can be stored was not checked (dormant until R2 is bound).

### Security: sign-in and platform

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| sec-platform-2 | medium | Setter and owner rights rest on the session email with no emailVerified check | `worker/src/setter/access.ts:18` | being fixed |
| sec-platform-1 | low | App shell and static files are served with no security headers (no CSP, frame, referrer, nosniff, HSTS) | `worker/wrangler.jsonc:10` | being fixed |
| sec-platform-3 | low | Codeless sign-in as any email is gated only by one plain variable (ENVIRONMENT=development) | `worker/src/auth.ts:69` | being fixed |
| sec-platform-4 | low | Live API and database also answer on workers.dev and per-version preview addresses | `worker/wrangler.jsonc:37` | being fixed |
| sec-platform-5 | low | Native app keeps the session token in plain app preferences, not the Keychain/Keystore | `web/src/native/token.ts:9` | your call |
| sec-platform-6 | low | No attempt limit on the staging passcode | `worker/src/auth.ts:519` | being fixed |
| sec-platform-7 | low | App Review login is a fixed 6-digit code that can be guessed if left set | `worker/src/auth.ts:130` | being fixed |
| sec-platform-8 | low | Emailed-code limits are keyed by email only, so anyone can lock a known address out or flood it | `worker/src/auth.ts:375` | your call |
| sec-platform-15 | low | Unused magic-link route has no D1 rate limit and goes live the day email is bound | `worker/src/auth.ts:207` | being fixed |
| sec-platform-9 | low | Apple web sign-in callback is blocked by the origin check, so the web redirect flow can never finish | `worker/src/index.ts:128` | being fixed |
| sec-platform-10 | low | Agent-testers 'staging only' URL check accepts look-alike hosts | `.github/workflows/agent-testers.yml:44` | being fixed |
| sec-platform-11 | low | CI hardening gaps: input interpolated into a shell line, unpinned tool and actions, no permissions block | `.github/workflows/agent-testers.yml:101` | being fixed |
| sec-platform-12 | low | Android ignore rules would let a signing key or Firebase config be committed; FileProvider shares whole roots | `web/android/.gitignore:57` | being fixed |
| sec-platform-13 | low | Test and prototype pages are reachable on the live site (not shipped features) | `web/src/router.tsx:351` | being fixed |
| sec-platform-14 | low | https://localhost is a trusted origin for web clients too | `worker/src/auth.ts:172` | being fixed |

Second reader also noted: Nothing new at high or critical. One item that sharpens sec-platform-3: /Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221/docs/ship-checklist-2026-11-28.md:26 records that PREVIEW_LOGIN_KEY is still set on the live Worker. With it set, the only thing keeping the key-gated preview login (apps/worker/src/auth.ts:64, handler at :468) off on live is ENVIRONMENT being exactly 'production'; unsetting that secret on live removes the dependency. Also, the comment at apps/worker/src/auth.ts:182-183 and the Apple client-secret signing in authHandler (auth.ts:230-237) serve a web redirect flow that can never complete (see sec-platform-9), so that code is dead until the origin check exempts the callback. I checked the two raw-HTML sinks in shipped web code (apps/web/src/setter/day/Brackets.tsx:169, apps/web/src/design/aceternity/liquid-glass.tsx:171) and found no injection.

### Back end: data

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| be-data-1 | medium | No index on xp_ledger.ref_id: per-send lookups scan the whole ledger | `worker/src/routes/sessions.ts:48` | being fixed |
| be-data-3 | medium | Account purge leaves setter push devices and the setter link behind | `worker/src/purge.ts:19` | being fixed |
| be-data-5 | medium | The gym room's 15-minute alarm scans every ascent the gym has ever had, and runs in game-off gyms too | `worker/src/gym-room.ts:842` | being fixed |
| be-data-2 | low | Account purge leaves reactions on the purged player's sessions and milestones | `worker/src/purge.ts:110` | being fixed |
| be-data-4 | low | A name change never reaches the live map | `worker/src/routes/me.ts:157` | being fixed |
| be-data-6 | low | Fresh-set bar, climb bounty and capture XP run once after the send is saved and are never repaired | `worker/src/routes/log.ts:437` | being fixed |
| be-data-7 | low | A send whose tap time is before its set started is saved at that time and vanishes from history | `worker/src/routes/log.ts:288` | being fixed |
| be-data-8 | low | Two first sends of one climb by one player can both be saved | `worker/src/routes/log.ts:251` | being fixed |
| be-data-9 | low | A retried weekly close can pay two people for one podium place or one held wall | `worker/src/league.ts:57` | being fixed |
| be-data-10 | low | A held send's climb bounty is dated into a league week that has already closed | `worker/src/gym-room.ts:884` | being fixed |
| be-data-11 | low | Weekly prevAt snapshots are written to Durable Object storage and never read | `worker/src/gym-room.ts:473` | being fixed |
| be-data-12 | low | The public league GET does writes and Durable Object reloads for signed-out callers | `worker/src/routes/league.ts:36` | being fixed |
| be-data-13 | low | GET /api/me/weeks reads every send the player has ever logged | `worker/src/routes/weeks.ts:17` | being fixed |
| be-data-14 | low | schema.ts no longer matches the migrations | `worker/src/db/schema.ts:300` | being fixed |
| be-data-15 | low | layer_events can never be pruned | `worker/migrations/0016_account_purge.sql:34` | your call |

Second reader also noted: Nothing major found beyond the list. Two small notes from the same code: (1) apps/worker/src/routes/privacy.ts:39-50 (account delete) leaves the setter push devices in place for the whole 30-day restore window, which is the immediate half of be-data-3 and should be fixed with it. (2) apps/worker/src/gym-room.ts:839 loads the context without storing it and :859 loads it again every tick, warm or cold (part of be-data-5). I checked the foreign keys to players/user (0000_init, 0010, 0012, 0025, 0032, 0034, 0070) against purge.ts and found no table that would make the purge batch abort.

### Back end: speed

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| be-perf-1 | medium | xp_ledger has no index on ref_id, but the map open, logging and the You tab look rows up by it | `worker/src/db/schema.ts:386` | being fixed |
| be-perf-2 | medium | The push sweep rebuilds the full inbox for every player with a device every 10 minutes | `worker/src/push/sweep.ts:171` | held |
| be-perf-3 | medium | The setter board poll runs about 20 D1 queries every 4 seconds to answer 'nothing changed' | `worker/src/setter/day.ts:196` | held |
| be-perf-4 | medium | Hashed JS and CSS files are re-checked with the server on every app open (no _headers file) | `worker/wrangler.jsonc:7` | being fixed |
| be-perf-5 | medium | GET /api/gyms/:slug does 12-16 D1 queries and rebuilds wall geometry on every map open | `worker/src/routes/gym.ts:335` | held |
| be-perf-7 | medium | The GymRoom alarm reloads everything from D1 every 15 minutes and scans every ascent the gym ever had | `worker/src/gym-room.ts:839` | being fixed |
| be-perf-11 | medium | Every signed-in request spends 3 D1 reads and builds a new Better Auth instance before the route starts | `worker/src/auth.ts:258` | your call |
| be-perf-13 | medium | Logging a send waits on about 25 sequential D1 round trips, with per-send and per-wall queries in loops | `worker/src/routes/log.ts:437` | held |
| be-perf-6 | low | No timeout on any outbound request (Plastic, web push, APNs, Apple) | `worker/src/plastic/client.ts:54` | being fixed |
| be-perf-9 | low | /api/me/weeks reads the player's whole history on every map open | `worker/src/routes/weeks.ts:14` | being fixed |
| be-perf-10 | low | The map's gym query has no staleTime, so the full gym payload is refetched every time the app regains focus | `web/src/screens/Map.tsx:114` | being fixed |
| be-perf-8 | low | Rooms for gyms with the game off still run the 15-minute alarm forever | `worker/src/gym-room.ts:866` | being fixed |
| be-perf-12 | low | The setter map poll re-sends every wall outline every 30 seconds | `worker/src/setter/floor.ts:21` | being fixed |
| be-perf-14 | low | Smart Placement is not set, so each of 12-25 sequential D1 calls crosses from the user's edge to the database | `worker/wrangler.jsonc:1` | not settled from code |
| be-perf-15 | low | Early-fetch preloads the app never uses: /state at game-off gyms and /api/me when signed out | `web/index.html:31` | being fixed |
| be-perf-16 | low | The map asks for live state twice on open: /state and the socket's first snapshot | `web/src/live/useGymLive.ts:180` | being fixed |
| be-perf-18 | low | A VAPID token is signed again for every device on every web push | `worker/src/push/webpush.ts:71` | being fixed |
| be-perf-19 | low | lockDueScouts re-reads every unlocked scouted climb, in every gym and past set, every 10 minutes | `worker/src/scout.ts:51` | being fixed |
| be-perf-20 | low | The inbox loads wall and region names for every gym on every request | `worker/src/inbox/items.ts:74` | being fixed |

Disproved: be-perf-17 (/popularity is cacheable for 60 s but the client forbids using the cache).

Second reader also noted: 1) apps/web/public/assets/ (helix-mini, sprites) holds unhashed files that land in the same /assets/ path as Vite's hashed chunks (vite.config.ts:36 sets no assetsDir, so the default 'assets' applies). Not a bug today, but it turns the be-perf-4 fix into one: a '/assets/* immutable' rule would freeze those files in browsers for a year. 2) apps/worker/src/setter/plasticSend.ts:27 calls Plastic with no timeout inside a setter's request, so a stalled Plastic leaves the setter's publish action hanging with no answer; be-perf-6 only described the cron side. 3) apps/worker/src/routes/log.ts:130 (CAPTURE_XP_SQL) checks kind + ref_id with neither gym nor user, so it is a whole-table probe across all gyms on every capture, the strongest single case for the ref_id index in be-perf-1.

### Climber flows

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| fe-climber-1 | medium | Pages pushed inside a sheet are not in history: Android Back closes the whole sheet, and Back from a climb returns to the sheet's first page | `web/src/you/SheetPages.tsx:91` | your call |
| fe-climber-2 | medium | Sign-out leaves the last player's data in the query cache; per-player queries are not keyed by player | `web/src/mapfirst/sheets/SettingsSheet.tsx:254` | being fixed |
| fe-climber-3 | medium | One failed /api/me makes a signed-in climber look signed out | `web/src/session.ts:36` | being fixed |
| fe-climber-4 | medium | A send logged in the climb sheet while offline is forgotten when the sheet closes | `web/src/climbsheet/ClimbSheet.tsx:275` | being fixed |
| fe-climber-20 | medium | A send deleted in Sessions still reads 'sent' on the map and cannot be logged again until reload | `web/src/map/hold/useMapLog.ts:130` | being fixed |
| fe-climber-21 | medium | A sign-out that fails still closes Settings as if it worked | `web/src/mapfirst/sheets/SettingsSheet.tsx:248` | being fixed |
| fe-climber-5 | medium | A saved climb filter still hides climbs, and map-first has no filter control to see or clear it | `web/src/screens/Map.tsx:498` | being fixed |
| fe-climber-7 | medium | No error boundary and no styled error page; a sheet chunk that fails to load stays failed | `web/src/mapfirst/registry.ts:25` | being fixed |
| fe-climber-8 | medium | Report and Block on a session inside the climb sheet reopen the session instead of opening the report step | `web/src/climbsheet/ClimbSheet.tsx:363` | being fixed |
| fe-climber-9 | medium | The new-terms gate and the name-reset step have no way to sign out or delete the account | `web/src/legal/Legal.tsx:99` | your call |
| fe-climber-10 | medium | 'A climb is missing' cannot be reached on the live build | `web/src/climb/ClimbScreen.tsx:515` | your call |
| fe-climber-6 | low | Offline with the map already loaded: the walls dim and nothing says why | `web/src/screens/Map.tsx:603` | your call |
| fe-climber-11 | low | The You sheet reads a failed load as zero | `web/src/you/ProfilePage.tsx:218` | being fixed |
| fe-climber-12 | low | Switching gym in the gym sheet pushes history, so Back shows the old gym's sheet over the new gym's map | `web/src/gym/GymPicker.tsx:39` | being fixed |
| fe-climber-13 | low | An open sheet does not follow a window resize or rotation | `web/src/design/sheetKit.tsx:150` | not settled from code |
| fe-climber-14 | low | Escape while typing a comment pops the page or closes the sheet and drops the draft | `web/src/mapfirst/SheetHost.tsx:121` | being fixed |
| fe-climber-15 | low | Close on onboarding and 'skip' on the welcome poster push the map, so Back returns to them | `web/src/screens/Onboarding.tsx:763` | being fixed |
| fe-climber-16 | low | Opening Terms or Privacy during sign-up loses what was typed | `web/src/legal/Legal.tsx:63` | being fixed |
| fe-climber-17 | low | Sheet paths still carry the old pages' lazy route components, which are never drawn | `web/src/router.tsx:309` | being fixed |
| fe-climber-18 | low | Two lab prototypes open in production | `web/src/router.tsx:351` | being fixed |
| fe-climber-19 | low | ?log=true on a sheet path hides the map's controls and draws the old Log list | `web/src/screens/Map.tsx:204` | being fixed |
| fe-climber-22 | low | Deleting your comment on a session has no confirm; on a climb it has one | `web/src/feed/glass/SessionView.tsx:465` | your call |

Second reader also noted: Nothing new of weight beyond the findings. Two small things seen while tracing: (1) climb-opening is inconsistent between sheets: mapfirst/SheetHost.tsx:25 replaces the current sheet's history entry, while mapfirst/sheets/ProjectsSheet.tsx:58 pushes, so Back from a climb behaves differently depending on where it was opened (part of finding 1's second form). (2) apps/web/src/you/MapFirstAccount.tsx:32 is a second SignOutRow call site with a no-op onSignedOut; any fix for finding 21 must cover it too.

### Setter flows

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| fe-setter-1 | high | A look-only gym still opens the climb editor, and its Save goes through to the climber map | `web/src/setter/ClimbScreen.tsx:27` | being fixed |
| fe-setter-3 | medium | A day planned ahead cannot be opened on its own day | `web/src/setter/BoardScreen.tsx:325` | your call |
| fe-setter-4 | medium | Send to Plastic and Publish day have no way in | `web/src/setter/BoardScreen.tsx:202` | your call |
| fe-setter-5 | medium | Back to the wall from a planned climb shows the live set instead | `web/src/setter/ClimbScreen.tsx:83` | being fixed |
| fe-setter-8 | medium | Two queued saves on one climb can report a false 'Someone changed it' | `web/src/setter/live/offlineQueue.ts:123` | being fixed |
| fe-setter-9 | medium | The setting day throws changes away when the sign-in has run out | `web/src/setter/day/jobs.ts:151` | being fixed |
| fe-setter-11 | medium | 'Run this gym in VEKT' is one confirm away, with no way back in the app | `web/src/setter/GymScreen.tsx:78` | your call |
| fe-setter-12 | medium | Every Settings page on a phone runs the whole setting-day map behind it | `web/src/setter/SettingsFrame.tsx:38` | being fixed |
| fe-setter-13 | medium | With the belt on, changing, stripping and adding a boulder are hidden | `web/src/setter/day/DayBoard.tsx:468` | your call |
| fe-setter-14 | medium | Old and new versions of the same screen are all still shipped | `web/src/setter/routes.tsx:101` | your call |
| fe-setter-2 | low | Look-only setting day still offers every job action | `web/src/setter/day/DayBoard.tsx:1010` | being fixed |
| fe-setter-6 | low | Back from Calendar and Reports, and Close on Settings, land on the Map tab instead of the Gym tab | `web/src/setter/CalendarScreen.tsx:232` | being fixed |
| fe-setter-7 | low | Offline saves have no owner and survive sign-out | `web/src/setter/live/offlineQueue.ts:11` | being fixed |
| fe-setter-10 | low | Three different Publish rules on three screens | `web/src/setter/WallScreen.tsx:354` | your call |
| fe-setter-15 | low | Look-only wall cards keep buttons that do nothing | `web/src/setter/WallScreen.tsx:641` | being fixed |
| fe-setter-16 | low | The wall keeps re-reading under the open ⋮ menu | `web/src/setter/WallScreen.tsx:154` | being fixed |
| fe-setter-17 | low | After 4 pm an unready Publish turns pink | `web/src/setter/day/DayBoard.tsx:955` | being fixed |
| fe-setter-18 | low | 'Couldn't send' rows cannot be seen on the setting day | `web/src/setter/SetterShell.tsx:361` | being fixed |
| fe-setter-19 | low | Undo stays armed after a refused action | `web/src/setter/day/DayBoard.tsx:239` | being fixed |
| fe-setter-20 | low | A queued tag tap the server skipped counts as sent | `web/src/setter/live/offlineQueue.ts:118` | being fixed |
| fe-setter-21 | low | 'MOCK' names and switches left in the shipped belt | `web/src/setter/day/DayBoard.tsx:30` | being fixed |
| fe-setter-22 | low | Seventeen browser confirm and alert boxes | `web/src/setter/WallScreen.tsx:288` | your call |
| fe-setter-23 | low | Leaving the climb page drops unsaved edits without asking | `web/src/setter/ClimbScreen.tsx:83` | your call |
| fe-setter-24 | low | A deep link is lost at sign-in | `web/src/setter/SetterShell.tsx:284` | being fixed |
| fe-setter-26 | low | Settings is deep, and the phone wall menu is long | `web/src/setter/ManageScreen.tsx:11` | your call |

Disproved: fe-setter-25 ('Is this me' compares emails exactly).

Second reader also noted: 1) apps/worker/src/setter/ropes.ts:202-216 (PUT /climbs/:id/route): besides lacking requireVektRun, the UPDATE has no version check (`WHERE id = ?`) and no stripped/past-set check, yet bumps version; a setter with the climb form open then gets a 'someone else saved' reapply on their next save, and a stripped climb's anchor can still be changed through the API. Low. 2) docs/STATUS.md:32 still says adopt.ts must be fixed before Silver Street is switched back ('adopting twice adds a second current set'), but apps/worker/src/setter/adopt.ts:52-61 and :107-121 were changed on 12-20 (commit 161f69af) to keep and catch up existing setter sets; the status line is out of date and should be re-checked against that fix. 3) apps/web/src/setter/day/DayBoard.tsx:141: the refusal code 'not_run_by_vekt' has no entry in REFUSED (:53-69), so any write that slips through in a look-only gym says 'That didn't go through. Try again.', inviting retries instead of saying Plastic runs the gym. Low.

### Spray wall flows

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| fe-spray-1 | high | Back from a just-saved problem lands on the setter again | `web/src/spray/ProblemSetter.tsx:509` | being fixed |
| fe-spray-2 | medium | Delete and retire leave a dead page one Back away | `web/src/spray/ProblemSheet.tsx:321` | being fixed |
| fe-spray-3 | medium | A new problem is lost if the app is closed mid-way | `web/src/spray/ProblemSetter.tsx:512` | being fixed |
| fe-spray-4 | medium | Wall list forgets sheet height and scroll after opening a problem | `web/src/spray/SprayWallScreen.tsx:238` | being fixed |
| fe-spray-5 | medium | A comment can post twice after a lost answer | `web/src/spray/SprayComments.tsx:46` | being fixed |
| fe-spray-7 | medium | The three setter steps are not history entries | `web/src/spray/ProblemSetter.tsx:420` | your call |
| fe-spray-6 | low | Zoomed photo on the setter's Check step cannot be panned vertically | `web/src/spray/ProblemSetter.tsx:544` | being fixed |
| fe-spray-8 | low | Changing step keeps the old scroll position | `web/src/spray/ProblemSetter.tsx:529` | being fixed |
| fe-spray-9 | low | Hold finder never frees its bitmap or per-tap canvases | `web/src/spray/holdDetector.ts:97` | not settled from code |
| fe-spray-10 | low | Old pill and old sign-in button on glass spray screens | `web/src/spray/SprayGymPages.tsx:151` | being fixed |
| fe-spray-11 | low | 96 px blank band in Manage wall | `web/src/spray/FootPresets.tsx:48` | being fixed |
| fe-spray-12 | low | A kept problem draft can come back for a different person | `web/src/spray/problemBackup.ts:9` | being fixed |
| fe-spray-13 | low | Gym wall list and list page share the query key ['spray','list',x] | `web/src/spray/listsApi.ts:21` | being fixed |
| fe-spray-14 | low | Past photo shows no list and no message when the wall read fails | `web/src/spray/PastPhoto.tsx:59` | being fixed |
| fe-spray-15 | low | Setter, lists, past and gym pages ignore desktop width | `web/src/spray/ProblemSetter.tsx:783` | your call |
| fe-spray-16 | low | 'Leave?' and other setter questions are inline strips, not the kit's confirm | `web/src/spray/ProblemSetter.tsx:570` | your call |

### Front end: speed

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| fe-perf-1 | medium | Hashed JS and CSS are re-checked with the server on every open (no _headers file) | `worker/wrangler.jsonc:6` | being fixed |
| fe-perf-2 | low | First paint waits on a render-blocking Google Fonts stylesheet | `web/index.html:81` | being fixed |
| fe-perf-3 | low | The whole shared package, setter and spray schemas included, most likely sits in the first-load chunk | `packages/shared/src/index.ts:1` | being fixed |
| fe-perf-4 | low | The setting day measures every chip on the map eight times a second, forever | `web/src/setter/day/DayBoard.tsx:234` | being fixed |
| fe-perf-5 | low | Every pan or pinch re-renders the whole map screen at its first frame and again at settle | `web/src/screens/Map.tsx:448` | being fixed |
| fe-perf-6 | low | Sheets and menus pay for a heavy backdrop blur that barely shows | `web/src/styles/tokens.css:98` | not settled from code |
| fe-perf-7 | low | The old pre-map-first shell still ships in the first-load chunk | `web/src/screens/Map.tsx:65` | held |
| fe-perf-8 | low | The gym payload is refetched and re-validated on every return to the app | `web/src/screens/Map.tsx:114` | being fixed |
| fe-perf-9 | low | The idle preload fetches sheets the climber cannot open | `web/src/mapfirst/registry.ts:54` | being fixed |
| fe-perf-10 | low | Deep links to a sheet skip the early API calls | `web/index.html:25` | being fixed |
| fe-perf-11 | low | About 10 MB of unreferenced images ship in the build and inside both phone apps | `web/public/tex/grade-plates-sprite.png:` | being fixed |
| fe-perf-12 | low | The halftone header photos are far larger than the space they fill | `web/src/styles/tokens.css:559` | being fixed |
| fe-perf-13 | low | Two lab prototypes are reachable on the live site (not shipped work) | `web/src/router.tsx:351` | being fixed |
| fe-perf-14 | low | The icon sets are two big lookup tables that load whole | `web/src/design/remixIcons.tsx:9` | being fixed |

Second reader also noted: 1. A production-flag build already exists at /Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221/apps/web/dist (untracked, built 2026-12-21 22:40, map-first default compiled on), so the finder's "not measured" items can be read off it. 2. First-load fan-out: apps/web/dist/index.html modulepreloads 72 JS chunks and 4 stylesheets for the entry. They include code a climber on the map does not need at start: SpraySheet, AddSprayWallSheet, useSpray, browseApi and browseFilter (spray), NotificationSettings, GymPicker, useFeed (feed is parked), useInbox, PersonMenu, sendResult, plus gsap (70 KB) and motion (163 KB) together. The static imports that pull these in start at /Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221/apps/web/src/router.tsx:13-23 and /Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221/apps/web/src/screens/Map.tsx:55-70; I did not trace each one to its importing line. Combined with fe-perf-1, every open revalidates about 76 files. Severity medium, and it is the bigger lever than fe-perf-3, 7 or 14 taken singly. 3. /Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221/apps/web/src/router.tsx:68 and :94: the lazy imports of MasteryProto and DnaSpike are unconditional, so both prototype chunks ship in the production build although their routes are DEV-only (unreachable, upload weight only; low).

### Styling

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| style-2 | medium | A fourth grey (#77767E) is under the 4.5:1 text contrast | `web/src/you/sheetParts.tsx:16` | being fixed |
| style-3 | medium | Accent color (beta) recolors only half the app | `web/src/styles/tokens.css:126` | being fixed |
| style-6 | medium | Small pill buttons on climber sheets are 32 to 36 px, under the 40 px step | `web/src/feed/glass/SessionView.tsx:232` | being fixed |
| style-7 | medium | Errors are red on the setter side and uncolored on climber and spray | `web/src/spray/SprayLogPanel.tsx:223` | being fixed |
| style-8 | medium | Four different reds; the one on destructive buttons is under 4.5:1 | `web/src/climbsheet/forms.tsx:22` | being fixed |
| style-9 | medium | The setting day board draws its own buttons, glass and colors | `web/src/setter/day/DayBoard.tsx:941` | your call |
| style-1 | low | The kit itself introduces extra greys, copied about 50 times | `web/src/design/sheetKit.tsx:266` | being fixed |
| style-4 | low | Climb sheet's main action is filled with wall color, against the written rule | `web/src/climbsheet/ClimbSheet.tsx:454` | your call |
| style-5 | low | The 'one main action' comes in four heights (44, 48, 50, 60 px) | `web/src/styles/tokens.css:487` | your call |
| style-10 | low | Words on the pink fill are three different near-blacks | `web/src/climbsheet/zoneTint.ts:9` | being fixed |
| style-11 | low | Pink is hard-coded instead of read from the token | `web/src/setter/day/DayBoard.tsx:35` | being fixed |
| style-12 | low | Page and surface colors written as hex, some not matching their surface | `web/src/setter/Sheet.tsx:151` | being fixed |
| style-13 | low | 'Dark ink on white' is written 14 times as text-[#121214] | `web/src/spray/glass.tsx:119` | being fixed |
| style-14 | low | Three different text-field looks | `web/src/settings/rows.tsx:170` | your call |
| style-15 | low | Setter list rows are 48, 50 or 56 px; kit rows are 50/60 | `web/src/setter/TagsScreen.tsx:223` | your call |
| style-16 | low | Setter section heads come in two styles (20/800 and 17/600) | `web/src/setter/fields.tsx:27` | your call |
| style-17 | low | Spray page titles are 17/600 centered; all other titles are 22/800 left | `web/src/spray/glass.tsx:166` | your call |
| style-18 | low | 14 px text is off the type scale, mostly on the setter side | `web/src/setter/fields.tsx:34` | being fixed |
| style-19 | low | UK spelling 'Grey' in visible color names | `web/src/feed/glass/parts.tsx:30` | being fixed |
| style-20 | low | Curly and straight apostrophes are mixed in UI copy | `web/src/climbsheet/ClimbSheet.tsx:437` | being fixed |
| style-21 | low | .vekt-cta has a pink focus ring; glass buttons have a white one | `web/src/styles/tokens.css:511` | being fixed |
| style-22 | low | Two old-look dialogs still appear in the map-first app | `web/src/push/PushAskSheet.tsx:45` | being fixed |
| style-23 | low | Two prototype routes are reachable in production | `web/src/router.tsx:351` | being fixed |
| style-25 | low | DESIGN.md 'Core look' no longer matches the code it describes | `DESIGN.md:37` | being fixed |

Disproved: style-24 (Light-mode and indigo leftovers in the tokens).

Second reader also noted: 1) The suggested fix for style-8 does not clear the bar on its own: --ink-vermilion-text #FF6B7B measures 4.47:1 on a flat glass control (white 0.1 over the sheet, apps/web/src/design/glass.css:106), so red words on glass buttons (apps/web/src/climbsheet/forms.tsx:22, apps/web/src/spray/glass.tsx:123) stay borderline after the swap; they need a lighter red or a tinted fill like the danger button at apps/web/src/settings/rows.tsx:159. 2) Muted text on glass controls is also under 4.5:1: --fg-muted is 4.36:1 and #8E8D95 is 3.74:1 on the same flat glass, which affects the placeholder at apps/web/src/climbsheet/forms.tsx:24 (placeholder:text-[#8E8D95] on a white/0.06 well). 3) setter/board/GradePanel.tsx (54/30/34 px buttons, #A9A8B0 text at :102) is mounted only by apps/web/src/setter/board/MapBoard.tsx:38, not by the live day board; whether MapBoard is still reachable on the live setter build was not traced and decides whether those sizes matter. All contrast figures here are computed from the hex values, not measured in a browser.

### Motion

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| motion-1 | medium | A sheet told to close while a finger still holds it stays on screen, dead | `web/src/design/sheetKit.tsx:190` | being fixed |
| motion-2 | medium | Closing a setter sheet eats the next tap for about a third of a second | `web/src/setter/Sheet.tsx:136` | being fixed |
| motion-3 | medium | Every spray pop-up sheet vanishes with no close animation and its scrim pops on and off | `web/src/spray/SpraySheet.tsx:67` | being fixed |
| motion-5 | medium | Three glass menus close with no animation and the map's dim snaps off | `web/src/feed/glass/parts.tsx:250` | being fixed |
| motion-8 | medium | The card belt repaints every card on every frame | `web/src/setter/day/Belt.tsx:52` | not settled from code |
| motion-4 | low | The main button at a sheet's foot jumps or drifts when the sheet changes height | `web/src/design/sheetKit.tsx:256` | being fixed |
| motion-6 | low | The spray wall photo resizes by animating its height, on a different curve from the sheet | `web/src/spray/SprayWallScreen.tsx:175` | your call |
| motion-7 | low | The setter day board's status line animates `top` | `web/src/setter/day/DayBoard.tsx:1146` | being fixed |
| motion-9 | low | The setter zone tabs' pill bounces, the look the owner called cheesy on the tab bar | `web/src/setter/zone/ZoneTabs.tsx:37` | your call |
| motion-10 | low | Springs outside the named set on elements that move by themselves | `web/src/log/SendGauge.tsx:126` | your call |
| motion-11 | low | The Projects and Feed sheets' header line folds by animating height | `web/src/feed/glass/parts.tsx:276` | being fixed |
| motion-12 | low | Reduced motion does not stop CSS transitions that move or resize things | `web/src/styles/tokens.css:842` | being fixed |
| motion-13 | low | The camera swoop runs outside the documented 0.55 to 0.8 s glide | `web/src/map/GymMap.tsx:864` | your call |
| motion-14 | low | Durations and curves outside the three-duration, two-curve token set | `web/src/design/glass.css:134` | being fixed |
| motion-15 | low | Shake and pop classes are removed by bare timers that are never cleared | `web/src/setter/board/GradePanel.tsx:141` | being fixed |
| motion-17 | low | Two lab prototypes are routed in production | `web/src/router.tsx:351` | being fixed |

Disproved: motion-16 (will-change left on for good on surfaces that are usually still).

Second reader also noted: No separate missed defect of weight found. One consequence the finder understated, tied to motion-1 and motion-2 together: in /Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221/apps/web/src/setter/Sheet.tsx:129-155, if the GlassSheet's exit never calls safeToRemove (motion-1), AnimatePresence never completes, slidAway (:69-72) never runs, and the invisible scrim (:131-142, pointer-events-auto, onClick a no-op once shown is false) blocks the whole setter page until a reload. Fixing motion-1 in settle() and making the scrim take no taps while leaving closes both. Note: the advisor tool was rate-limited, so these verdicts were not second-checked; nothing was run in a browser.

### Layout and accessibility

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| responsive-a11y-1 | medium | A setter's "Setter" pill runs into the Whole gym button once the map is zoomed in | `web/src/map/MapFirstHud.tsx:84` | being fixed |
| responsive-a11y-2 | medium | The map's controls are hidden by opacity only, so the keyboard and screen readers still reach them | `web/src/map/MapFirstHud.tsx:151` | being fixed |
| responsive-a11y-3 | medium | A climber sheet has no dialog role or name, takes no focus on open and returns none on close | `web/src/design/sheetKit.tsx:237` | being fixed |
| responsive-a11y-4 | medium | Modal sheets let Tab walk out into the dimmed page behind | `web/src/setter/Sheet.tsx:128` | being fixed |
| responsive-a11y-5 | medium | A climb on the map cannot be opened without a pointer | `web/src/map/ClimbRows.tsx:92` | being fixed |
| responsive-a11y-6 | low | A sheet's height comes from the window height at its last render, with no resize listener | `web/src/design/sheetKit.tsx:150` | being fixed |
| responsive-a11y-7 | low | The setter day's colour row is sized for a 390 px phone and is wider than a 360 or 320 px one | `web/src/setter/day/DayBoard.tsx:974` | being fixed |
| responsive-a11y-8 | low | Tab leaves an open glass menu when it is a radio list | `web/src/design/GlassMenu.tsx:132` | being fixed |
| responsive-a11y-9 | low | A glass menu taller than the window cannot be scrolled | `web/src/design/GlassMenu.tsx:53` | being fixed |
| responsive-a11y-10 | low | A kit row's title cannot shrink, so a long unbroken name pushes the check mark out of the row | `web/src/design/sheetKit.tsx:321` | being fixed |
| responsive-a11y-11 | low | Every screen has the same page title | `web/index.html:83` | being fixed |
| responsive-a11y-12 | low | No left or right safe-area inset anywhere | `web/src/map/MapFirstHud.tsx:84` | being fixed |
| responsive-a11y-13 | low | A few touch targets are under 44 px | `web/src/map/TerritoryBar.tsx:48` | being fixed |
| responsive-a11y-14 | low | Clear glass controls have no backing, so their words depend on what the map puts behind them | `web/src/styles/tokens.css:72` | not settled from code |
| responsive-a11y-15 | low | Two colour pairs sit just under 4.5:1 | `web/src/climbsheet/ClimbSheet.tsx:461` | not settled from code |
| responsive-a11y-16 | low | On a laptop the full-page screens are a phone column parked at the left, and the map's buttons leave while a side panel is open | `web/src/map/MapFirstHud.tsx:78` | your call |

Second reader also noted: Not a full sweep, but two things seen while checking: (1) apps/web/src/climbsheet/ZoneCard.tsx:99 has role="dialog" without aria-modal and no Tab handling, while its full-screen scrim blocks pointer only, so keyboard focus can leave the card to the map behind with the card still open (related to finding 4). (2) apps/web/src/design/sheetKit.tsx:312-323: in the non-sub SheetRow variant the `value` span (line 323) also has no shrink/truncate guard, so a long value plus a long title overflows the fixed 50 px row the same way as finding 10.

### App store and production readiness

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| native-ready-1 | high | Privacy policy never mentions location, but every send stores the phone's position | `web/src/legal/copy.ts:15` | held |
| native-ready-2 | high | A setter cannot turn setter push off in the iPhone app | `web/src/setter/live/PushSettings.tsx:96` | being fixed |
| native-ready-4 | high | Nothing records an error, on the phone or on the server | `worker/wrangler.jsonc:36` | held |
| native-ready-6 | high | Known blocker: the TestFlight app cannot sign in against live, and the App Review login does not exist yet | `worker/src/auth.ts:66` | your call |
| native-ready-3 | medium | An account without a climber profile cannot be deleted | `worker/src/routes/privacy.ts:40` | being fixed |
| native-ready-5 | medium | A render error replaces the whole app with the router's stock 'Something went wrong!' page | `web/src/router.tsx:243` | your call |
| native-ready-7 | medium | npm run deploy ships whatever is checked out, with no check before or after and no written rollback | `package.json:16` | being fixed |
| native-ready-8 | medium | /api/health cannot tell a good deploy from a bad one | `worker/src/index.ts:130` | being fixed |
| native-ready-9 | medium | The iOS build number and signing team live only on one local branch | `web/ios/App/App.xcodeproj/project.pbxproj:418` | held |
| native-ready-11 | medium | Setter push is not released at sign-out, account deletion or purge | `web/src/native/push.ts:101` | being fixed |
| native-ready-12 | medium | File download links break inside the app | `web/src/native/feel.ts:15` | not settled from code |
| native-ready-13 | medium | The data export cannot be reached by an Apple-only account | `web/src/settings/PrivacyPages.tsx:150` | your call |
| native-ready-14 | medium | The privacy policy leaves out several other things the code keeps or sends | `web/src/legal/copy.ts:43` | held |
| native-ready-15 | medium | The sign-in token is kept in plain app preferences, not the Keychain | `web/src/native/token.ts:21` | held |
| native-ready-17 | medium | The map-first app says nothing when the connection drops, and the web has no offline shell | `web/src/screens/Map.tsx:603` | your call |
| native-ready-19 | medium | Preview and staging builds are not what ships, and preview versions run on live data | `package.json:15` | your call |
| native-ready-10 | low | No build or version is visible in the app or sent to the server | `web/src/mapfirst/sheets/SettingsSheet.tsx:174` | being fixed |
| native-ready-16 | low | Links never open the app: no universal links or app links | `web/ios/App/App/App.entitlements:5` | your call |
| native-ready-18 | low | The hold-shape model is not part of the app builds | `web/package.json:12` | being fixed |
| native-ready-20 | low | Android has no way to sign in and no push (not shipped) | `web/src/native/social.ts:16` | held |
| native-ready-21 | low | The Android project is not set up for a store build (not shipped) | `web/android/app/build.gradle:15` | being fixed |
| native-ready-22 | low | The store privacy label is thinner than the data collected | `web/ios/App/App/PrivacyInfo.xcprivacy:21` | being fixed |
| native-ready-23 | low | Apple token revocation at deletion depends on a best-effort step that leaves no trace | `web/src/native/social.ts:61` | being fixed |
| native-ready-24 | low | Two lab prototypes and a test page are reachable in production | `web/src/router.tsx:351` | being fixed |
| native-ready-25 | low | CI never builds the app | `.github/workflows/checks.yml:27` | being fixed |

Second reader also noted: 1) apps/web/src/setter/live/PushSettings.tsx:67 and :75 — on native, `here` is never restored after the sheet is reopened and `on` is derived from the account-wide device count, so a setter who turned push on from a browser sees 'Push is on for this device' in the iPhone app though that phone was never registered, and cannot turn it on there (the button only offers Turn off, which does nothing; see native-ready-2). 2) apps/web/src/native/push.ts:104-106 with setter/live/PushSettings.tsx:37-47 — climber and setter push share one APNs registration: a setter who switches climber push off in Settings (usePush.ts:44 -> releaseNativePush -> push.unregister()) silently stops setter notices on that phone while setter_push_subs still holds the row and the setter sheet still reads 'on'. 3) apps/web/src/setter/live/PushSettings.tsx:118-126 — the 'On an iPhone: open this page in Safari, Add to Home Screen' instructions are shown unconditionally, including inside the native iPhone app where they are wrong (low, visible copy). 4) tools/staging/deploy.sh:41 comment says 'Same switch as the live deploy' but omits VITE_BELT=1 (covered in native-ready-19; noted because the comment is now false). None of these were verified on a device.

### Repo and tests

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| hygiene-1 | medium | The e2e suite and the CI smoke test a build without the live flags | `playwright.config.ts:28` | being fixed |
| hygiene-2 | medium | The live Silver Street setter map with the card belt has no test | `web/src/setter/GymScreen.tsx:327` | being fixed |
| hygiene-3 | medium | Playwright reuses whatever is already on ports 4173 and 5173 | `playwright.config.ts:30` | being fixed |
| hygiene-23 | medium | The live flags are typed by hand into each build script, and staging and preview builds differ from live | `tools/staging/deploy.sh:41` | being fixed |
| hygiene-6 | medium | Ten specs overwrite tracked screenshots on every ordinary run | `web/e2e/check-in.spec.ts:336` | being fixed |
| hygiene-7 | medium | The old climber shell still ships and comes back with ?mapfirst=0 | `web/src/map/mapFirst.ts:6` | your call |
| hygiene-8 | medium | Three setting-day boards and the old setter Map tab all ship | `web/src/setter/routes.tsx:101` | your call |
| hygiene-10 | medium | DESIGN.md's Core look says the main action is indigo #7C1FFF; the code is pink | `DESIGN.md:39` | being fixed |
| hygiene-12 | medium | CI is paused with nothing in the repo to bring it back, and no one local command replaces it | `.github/workflows/checks.yml:1` | being fixed |
| hygiene-4 | low | map.spec.ts:1180 is a standing failure for a screen the live shell does not have | `web/e2e/map.spec.ts:1180` | not settled from code |
| hygiene-5 | low | multi-gym-fixes.spec.ts:22 and :50 fail from a hard-coded origin and test legacy-only UI | `web/e2e/multi-gym-fixes.spec.ts:8` | being fixed |
| hygiene-9 | low | Two lab prototypes are open on the live site | `web/src/router.tsx:351` | being fixed |
| hygiene-11 | low | There is no linter, yet 39 lint-suppress comments | `package.json:10` | being fixed |
| hygiene-13 | low | A full e2e run starts a second dev server for one prototype spec | `playwright.config.ts:37` | being fixed |
| hygiene-14 | low | Saved spray problems tie-break on a random id (the spray-lists-route flake) | `worker/src/spray/lists.ts:823` | being fixed |
| hygiene-15 | low | Constants and helpers duplicated between web and worker | `web/src/setter/plastic/PlasticSendScreen.tsx:19` | being fixed |
| hygiene-16 | low | tools/demo-league.test.ts never runs | `tools/demo-league.test.ts:1` | being fixed |
| hygiene-17 | low | Three worker routes have no test | `worker/src/setter/notices.ts:90` | being fixed |
| hygiene-18 | low | Live setter code is named MOCK and has two back-door switches | `web/src/setter/day/DayBoard.tsx:100` | being fixed |
| hygiene-19 | low | crew-map and mastery-helix specs hard-code ports | `web/e2e/crew-map.spec.ts:206` | being fixed |
| hygiene-20 | low | About 1,400 lines of files nothing in the app imports | `web/src/you/YouView.tsx:1` | being fixed |
| hygiene-21 | low | STATUS.md and CLAUDE.md have drifted | `docs/STATUS.md:189` | being fixed |
| hygiene-22 | low | 83 worktrees (68 GB), about 449 merged branches and 240 MB of tracked screenshots | `docs/screenshots:` | being fixed |

Second reader also noted: 1) apps/web/src/setter/day/DayBoard.tsx:32 — `if (... new URLSearchParams(location.search).get('belt')) localStorage.setItem('vekt.mock.cards','1')` runs at module load for any truthy value, so ?belt=0 turns the belt on permanently and there is no way to turn it off short of clearing storage (matters on staging and preview builds, which lack VITE_BELT). 2) CLAUDE.md "How we work" says test runs rewrite apps/web/e2e/fixtures/sst-gym.json; nothing in e2e writes it (only tools/gym-fixture.ts:34, run by hand), so that instruction is stale. 3) Root package.json:12 `npm test` fans out to every workspace with no --maxWorkers, against CLAUDE.md's own rule to run vitest with --maxWorkers=2; tools/staging/deploy.sh:38 calls it that way too. 4) playwright.config.ts:15 seeds every spec with vekt:mapView='crew' while crews are paused on live, so even specs that turn map-first on start from a stored state no live climber has. 5) Process note: the finder wrote docs/audit/2026-12-21/hygiene.md inside the checkout; other readers' notes are there too, and they are untracked additions that must not be committed by accident with a fix PR. The advisor tool was rate-limited, so these verdicts had no second review.

### Front end and back end agreement

| Id | Severity | What | Where | Status |
|---|---|---|---|---|
| api-contract-1 | medium | Recap links do not work in the iOS/Android app | `web/src/map/WallSheet.tsx:995` | being fixed |
| api-contract-3 | medium | No way to tell an installed app it is too old, while the app parses answers with closed enums | `web/src/log/useLogQueue.tsx:38` | your call |
| api-contract-4 | medium | No request has a timeout and queries never pass their abort signal | `web/src/log/useLogQueue.tsx:30` | being fixed |
| api-contract-5 | medium | Setter day queue drops a waiting change after about 10 s of server errors, or on an ended sign-in | `web/src/setter/day/jobs.ts:151` | being fixed |
| api-contract-2 | low | Setter CSV downloads and setter media use bare /api links that fail in the native app | `web/src/setter/apiData.ts:99` | being fixed |
| api-contract-6 | low | A day change that succeeded but whose answer cannot be parsed is reported as refused | `web/src/setter/day/jobs.ts:136` | being fixed |
| api-contract-7 | low | A try can count twice when its answer is lost | `worker/src/routes/projects.ts:13` | being fixed |
| api-contract-8 | low | Climb and session comments can post twice; spray comments carry an id and cannot | `web/src/climb/useClimbComments.ts:20` | being fixed |
| api-contract-9 | low | A failed profile read leaves You on 'Reading your trophies.'; a 401 on any read but /api/me is not treated as signed out | `web/src/you/YouView.tsx:179` | being fixed |
| api-contract-10 | low | Dead endpoints, and /api/me pays for a field nobody reads | `worker/src/routes/me.ts:78` | being fixed |
| api-contract-11 | low | Three refusal body shapes, and plain-text bodies for uncaught errors and unknown /api paths | `worker/src/index.ts:127` | being fixed |
| api-contract-12 | low | Some responses are trusted with a cast instead of the shared schema | `web/src/setter/api.ts:61` | being fixed |
| api-contract-14 | low | A Plastic send that loses its connection says 'Try again' | `web/src/setter/plastic/apiPlastic.ts:79` | your call |
| api-contract-15 | low | Three day-board refusals have no words and fall to 'Try again' | `web/src/setter/day/DayBoard.tsx:55` | being fixed |

Disproved: api-contract-13 (The boulder grade ceiling is written three times in shared code).

Second reader also noted: Nothing new of weight. Two small notes from the same code: (1) apps/web/src/setter/day/jobs.ts:151 - a 429 from the server is also below 500, so a rate-limited day change is dropped on the first try like a 401 (the sibling queue at setter/live/offlineQueue.ts:101 keeps 429 waiting). I did not check whether the day-board routes can answer 429. (2) apps/web/src/log/tryQueue.ts:71 - any 5xx or 429 on one try stops the whole flush and keeps the rest in order, which is right, but with no timeout (finding 4) one stalled try holds every later try for that climber.
