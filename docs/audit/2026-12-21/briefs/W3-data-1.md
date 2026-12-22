# Fix brief W3-data-1

12 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## be-perf-1 (medium, effort S)
**xp_ledger has no index on ref_id, but the map open, logging and the You tab look rows up by it**

- File: `apps/worker/src/db/schema.ts:386`
- What goes wrong: Only (user_id) and (gym_id, created_at) indexes exist. GET /api/gyms/:slug (routes/gym.ts:195) filters gym_id + kind + ref_id IN (this week's bounties), so every map open, signed in or not, walks every ledger row the gym ever had to find about a dozen. routes/log.ts:130, 215, 253, routes/sessions.ts:48 and routes/scout.ts:101 use ref_id = ? with no index, so a repeat send, a capture and each You-tab open read the whole table. After a season (~100k rows) this is slow on every open and can use up the D1 Free plan's 5M rows/day.
- Suggested fix: Add a migration: CREATE INDEX xp_ledger_ref_idx ON xp_ledger (ref_id), and the same in schema.ts. Remote apply needs the owner's yes. Confirm with EXPLAIN QUERY PLAN on the gym.ts ledger query.
- Second reader's note: Only xp_ledger_user_idx (migrations/0000_init.sql:229) and xp_ledger_gym_time_idx (0010_league.sql:18) exist; no migration adds a ref_id index. routes/gym.ts:193-197 filters gym_id + kind + ref_id IN (...) so it walks every ledger row of the gym on each map open. log.ts:130 (kind+ref_id, no gym or user) is a full-table probe; log.ts:215, log.ts:253 and sessions.ts:48 are correlated subqueries on ref_id run once per ascent row, the worst case (SQLite may build a temporary index, which is itself a full scan per request). scout.ts:101 is the same. Small at pilot size today, grows with every send.

## sec-routes-5 (medium, effort S)
**One client can fill a gym's live socket room and cut everyone else off**

- File: `apps/worker/src/gym-room.ts:896`
- What goes wrong: A script opens 500 WebSockets to /api/gyms/sst/live. The route (routes/gym.ts:509-518) needs no session and originCheck skips GETs; the room's only cap is MAX_SOCKETS = 500 in total (gym-room.ts:16), with no per-IP or per-user count. Every climber after that gets 503 and their map stops updating live until those sockets close.
- Suggested fix: Tag each accepted socket with cf-connecting-ip and refuse (or close the oldest) past a small per-IP count, for example 5.
- Second reader's note: Real: routes/gym.ts:509-518 needs no session, originCheck returns early for GET (auth.ts:364), and gym-room.ts:896 is the only cap (MAX_SOCKETS = 500 at :16, counted across all sockets, no per-IP or per-user tag). A single client holding 500 sockets makes every later upgrade answer 503. Any zone-level rate limiting is not visible in the repo. Not checked: how the map behaves when the socket is refused (it may still load the snapshot over HTTP), so the effect is loss of live updates, not of the app.

## be-data-5 (medium, effort M)
**The gym room's 15-minute alarm scans every ascent the gym has ever had, and runs in game-off gyms too**

- File: `apps/worker/src/gym-room.ts:842`
- What goes wrong: doAlarm's two hold_until queries (:842, :877) have only gym_id indexed, so each tick walks all of the gym's ascents twice; on a cold room loadContext also runs twice (:837 and recompute(true)). The alarm re-arms forever once a room is touched, and forgetEverywhere/onSetEvent touch every gym's room, so memorial and katy (game off, nothing to score) run this 96 times a day each. Rows read grow with total history, not with live sets.
- Suggested fix: Partial index: CREATE INDEX ascents_hold_idx ON ascents (gym_id, hold_until) WHERE hold_until IS NOT NULL. Reuse the context from recompute(true). Skip the alarm body (or do not re-arm) when gameOn(env, slug) is false.
- Second reader's note: gym-room.ts:839-846 and :874-880 filter on gym_id plus hold_until; the only gym-leading ascents indexes are (gym_id,set_id) and (gym_id,logged_at), so both walk every ascent of the gym each tick. Line 839 reads `this.context ?? await this.loadContext()` without storing it, then recompute(true) at :859 loads again (:486). load() arms the alarm (:160) and doAlarm always re-arms in finally (:866); there is no gameOn check anywhere in gym-room.ts, and forgetEverywhere (names.ts:125-135) calls forgetNames -> load() on every gym, so memorial and katy tick too. Background cost only; small at pilot volume.

## be-perf-7 (medium, effort M)
**The GymRoom alarm reloads everything from D1 every 15 minutes and scans every ascent the gym ever had**

- File: `apps/worker/src/gym-room.ts:839`
- What goes wrong: Each alarm runs two hold_until reads (lines 839-845 and 874-880) that no index covers, so both walk all the gym's ascents; then recompute(true) reloads the context (7 queries including live-set ascents, likely driven from the gym's whole ascent history), reads the entire crew_members table and re-scores. 96 runs a day per gym; with 100k ascents that is roughly 30 million rows read a day for a job that usually finds nothing due. Fine on Paid, fatal on the Free plan's 5M rows/day.
- Suggested fix: Add a partial index on ascents (gym_id, hold_until) WHERE hold_until IS NOT NULL. In the alarm, call recompute(false) when the context is still in memory and no hold came due. Check the live-set ascent read with EXPLAIN QUERY PLAN.
- Second reader's note: gym-room.ts:839-845 and 874-880 filter ascents on gym_id + hold_until; the only gym-led indexes are (gym_id,set_id) and (gym_id,logged_at), so both walk all of the gym's ascents every 15 minutes (ALARM_MS, line 13). doAlarm then calls recompute(true) (line 861), which reloads the whole context, and line 389 reads the whole crew_members table. Not settled by reading: whether the live-set ascent read (199-202) is driven from the gym's full history needs EXPLAIN QUERY PLAN. The 30M rows/day figure assumes 100k ascents; the pilot is far below that today.

## native-ready-8 (medium, effort S)
**/api/health cannot tell a good deploy from a bad one**

- File: `apps/worker/src/index.ts:130`
- What goes wrong: D1 is unreachable or a migration is missing after a deploy. /api/health still answers 200 {ok:true, version:'0.0.1'}: it reads only package.json's version, which never changes, and touches neither D1 nor KV, so it also cannot say which commit is live.
- Suggested fix: Run `SELECT 1` on D1 (503 on failure) and return the commit passed at deploy time (`--var GIT_SHA:...`) plus the newest applied migration name.
- Second reader's note: apps/worker/src/index.ts:130 is `c.json({ ok: true, version: pkg.version })` with no D1 or KV read and no commit id. Severity is arguably low (nothing consumes the health route today), but it is the only post-deploy probe available.

## be-data-14 (low, effort S)
**schema.ts no longer matches the migrations**

- File: `apps/worker/src/db/schema.ts:300`
- What goes wrong: ascents_user_climb_idx is declared twice (:299-300); weekly_goals, every setter_* table and plastic_sends are missing. Only auth.ts uses the file at run time (four auth tables) so nothing breaks today, but running drizzle-kit generate (drizzle.config.ts points at it) would emit a migration that drops the missing tables. Migration numbers 0058 and 0059 are each used twice and 0029, 0042, 0048-0054 are unused (harmless: files apply in name order).
- Suggested fix: Remove the duplicate index line and add a header note that migrations are hand-written and drizzle-kit generate must not be run, or bring the file up to date.
- Second reader's note: schema.ts:299-300 declares ascents_user_climb_idx twice; weekly_goals, setter_* and plastic_sends are absent; only auth.ts:17 imports the file; migration prefixes 0058 and 0059 are each used twice. One claim is wrong: migrations/meta stops at 0009_snapshot.json, so `npm run db:generate` would diff against that old snapshot and emit CREATEs for tables that already exist, not DROPs of the missing ones. Still a trap worth a header note.

## be-data-10 (low, effort S)
**A held send's climb bounty is dated into a league week that has already closed**

- File: `apps/worker/src/gym-room.ts:884`
- What goes wrong: claimReleasedBounties stamps the bounty XP at the send's logged_at. Holds last 24 h. A send logged Wednesday evening whose hold clears Thursday evening (after the Thursday 00:00 close) writes bounty XP dated Wednesday: it is in nobody's final_veks and not in the new week, so it never counts toward a division.
- Suggested fix: When the send's league week has closed, stamp the row at now (or the start of the current week) instead of logged_at.
- Second reader's note: gym-room.ts:884 passes a.logged_at as `at`, and insertLedger (bounties.ts:177-181) writes it as created_at. standings (league.ts:23-36) sums by created_at within the week and closeWeek freezes final_veks. A send held 24 h across the week boundary gets its bounty row dated in the closed week after final_veks was written, so it counts in neither week. Stamping at send time is deliberate (bounties.ts:186-187); the gap is only the already-closed case.

## be-data-11 (low, effort S)
**Weekly prevAt snapshots are written to Durable Object storage and never read**

- File: `apps/worker/src/gym-room.ts:473`
- What goes wrong: snapshotPrevHolders saves who held each area at the week's end 'so a late close ranks ties as at endsAt', but no code reads the prevAt: keys (podiumAt/standingsAt do not take them). A close that runs late ranks ties by today's holders, and the storage writes are dead.
- Suggested fix: Either pass the snapshot into standingsAt for a late close, or delete snapshotPrevHolders and the snapWeek key.
- Second reader's note: Grep for prevAt/snapWeek across apps/worker/src shows only writes (gym-room.ts:473-478), the load of snapWeek (:149) and a comment (:656). podiumAt, holdBountiesAt and heldAt all go through standingsAt (:698-706), which takes no snapshot. The storage writes are dead. Whether a late close actually mis-ranks a tie depends on whether those reads need the previous holder at all (:656 says the wall holder does not), so only the dead-storage half is certain.

## be-perf-8 (low, effort S)
**Rooms for gyms with the game off still run the 15-minute alarm forever**

- File: `apps/worker/src/gym-room.ts:866`
- What goes wrong: The alarm is armed on first load (line 160) and re-armed unconditionally. Memorial and Katy rooms are created by the early /state preload (apps/web/index.html:31), by notifyRoom from the Plastic sync (sets/fresh.ts:46, not gated by gameOn), forgetEverywhere (names.ts:125), crewChanged and the purge rebuild. Two rooms then run the full D1 reload 96 times a day each for a game nobody plays there.
- Suggested fix: Tell the room whether the game is on (or check GAME_OFF_GYMS in doAlarm) and do not re-arm when off; skip notifyRoom, forgetNames and crewChanged for game-off gyms.
- Second reader's note: gym-room.ts:160 arms the alarm on first load and the finally block at 866 re-arms it with no game check. GET /:slug/state (routes/gym.ts:487-496) has no gameOn check and index.html:30 preloads it for any gym, so opening the map at Memorial or Katy creates and keeps alive that gym's room. The other creators named (notifyRoom, forgetEverywhere, crewChanged) were not each opened, but one path is enough.

## sec-routes-9 (low, effort S)
**No security headers are set in the repo**

- File: `apps/worker/src/index.ts:126`
- What goes wrong: There is no _headers file, no CSP meta tag in apps/web/index.html, and the /api/* middleware adds only CORS and the origin check. Unless headers are added at the Cloudflare zone (not checkable from the repo), pages and API answers go out with no frame-ancestors or X-Frame-Options, no Strict-Transport-Security, no X-Content-Type-Options and no Referrer-Policy. Another site can frame vektclimb.com; JSON and the recap SVG (recap.ts:28) are served without nosniff. The SameSite=Lax cookie limits what framing can do.
- Suggested fix: Add a _headers file to the web build for the pages and one small middleware for /api/* (nosniff, frame-ancestors 'none', HSTS, referrer policy). May overlap with another reader.
- Second reader's note: Real: no _headers file anywhere in the repo, no CSP meta in apps/web/index.html, no secureHeaders or equivalent in the worker; nosniff appears only on three media responses (setter/media.ts:329, spray/routes.ts:421, routes/beta.ts:217). index.ts:128 applies only nativeCors and originCheck. Zone-level headers (HSTS can be set in the Cloudflare dashboard) are not checkable from code.

## sec-platform-9 (low, effort S)
**Apple web sign-in callback is blocked by the origin check, so the web redirect flow can never finish**

- File: `apps/worker/src/index.ts:128`
- What goes wrong: isServedAuthRoute allows POST /api/auth/callback/apple (auth.ts:48), but Apple returns with a cross-site form POST whose Origin is Apple's, and originCheck (auth.ts:364-370) runs first on every /api/* and answers 403 bad_origin. Nobody hits it today: the web shows only Google and the emailed code, and the app uses Apple's native sheet. If an Apple button is added on the web every sign-in ends on a JSON 403. NOT VERIFIED against the library's Apple flow (form_post assumed).
- Suggested fix: Let POST /api/auth/callback/<provider> skip originCheck (the OAuth state is its CSRF check), or drop POST from the callback allowlist and say so in the comment.
- Second reader's note: The library's Apple provider uses responseMode "form_post" (@better-auth/core dist/social-providers/apple.mjs:32), so Apple returns with a cross-site POST whose Origin is Apple's. originCheck runs on every /api/* before the auth routes (index.ts:128) and has no exemption for callbacks (auth.ts:364-370), so that POST gets 403 bad_origin even though isServedAuthRoute allows it (auth.ts:48). Nobody can reach it today: visibleProviders (native/social.ts:12-22) shows Apple only in the native app, which signs in by ID token, and the web shows Google only. Latent dead path.

## api-contract-11 (low, effort S)
**Three refusal body shapes, and plain-text bodies for uncaught errors and unknown /api paths**

- File: `apps/worker/src/index.ts:127`
- What goes wrong: Climber and setter routes answer {error, field}, spray answers {error, reason}, Plastic send answers {error, message}. With no app.onError or app.notFound, a D1 throw inside a setter handler is the text 'Internal Server Error'; the setter client turns it into the code http_500 and shows an unexplained 'That didn't go through'.
- Suggested fix: Add app.onError and app.notFound that answer {error:'server_error'} and {error:'not_found'}, and settle on one detail key.
- Second reader's note: No .onError( or app.notFound anywhere in apps/worker/src (searched), so an uncaught throw is Hono's plain-text 500 and an unknown /api path is plain-text 404. setter call() turns a non-JSON body into http_500 (apps/web/src/setter/api.ts:65-66). The three detail keys are real: {error, field} (routes/projects.ts:17), {error, reason} (spray/social.ts:59), {error, message} (setter/plasticSend.ts:165,168). The user-visible effect is only a generic line.

