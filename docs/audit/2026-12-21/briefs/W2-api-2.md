# Fix brief W2-api-2

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## sec-routes-2 (medium, effort S)
**A crewmate's private session day still shows in the crew feed**

- File: `apps/worker/src/routes/crew.ts:247`
- What goes wrong: A marks today's session private. B, in A's crew, calls GET /api/crews/mine: feedFor (crew.ts:247-256) reads A's ascents with no session_privacy filter and no hold_until filter, so B sees each of A's sends today with wall, grade and time. The feed (feed/visible.ts:32-34) and sendsToday (gym.ts:465-473) both hide a private day from everyone but its owner. Crews are paused for climbers unless ?extras=1, but the route answers for anyone in a crew.
- Suggested fix: In feedFor, drop rows whose (user, gym, local day) is in privateSessions, except the viewer's own; also skip sends still on hold.
- Second reader's note: Real: feedFor (routes/crew.ts:241-256) has no session_privacy read at all (the only 'private' hit in the file is a comment about names at :318) and GET /api/crews/mine (crew.ts:301) returns it to any member. Held sends also pass: a held send is stored with counts_for_territory=1 and hold_until in the future (routes/log.ts:357-358) and the feed query checks only counts_for_territory. sendsToday (gym.ts:463-474) and feed/visible.ts:32-35 do hide a private day. Audience is limited to the person's own crewmates and the crew UI is paused without ?extras=1, so medium at most.

## be-perf-18 (low, effort S)
**A VAPID token is signed again for every device on every web push**

- File: `apps/worker/src/push/webpush.ts:71`
- What goes wrong: vapidAuthHeader imports the private key and signs an ES256 JWT on each sendPush call. A push to a player with three browsers signs three tokens, although the token's audience is the push service origin and it lasts 12 hours. APNs already caches its token for 50 minutes (push/apns.ts:27). It is CPU spent inside the cron tick.
- Suggested fix: Cache the header per (push origin, key) for a few hours, the way apnsJwt does.
- Second reader's note: push/webpush.ts:71-79 imports the key and signs a fresh ES256 JWT on every call, and sendPush calls it per device per push (line 96), while apns.ts:27-40 caches its token for 50 minutes. Cost is a sub-millisecond signature each; real but tiny.

## sec-routes-16 (low, effort M)
**Latent: beta video uploads have no quota or rate limit (matters before R2 is switched on)**

- File: `apps/worker/src/routes/beta.ts:93`
- What goes wrong: Once the BETA bucket is bound: one account uploads a 100 MB clip to each of 300 live climbs (30 GB) and replaces them in a loop. PUT /api/beta/climbs/:id has no hourly count and no total cap, does not require a send of the climb, and its climb check (beta.ts:103) allows climbs on archived sets. VISIBLE_CLIPS_SQL also ignores private_account. Today the bucket is not bound (wrangler.jsonc:24), so every beta route answers disabled.
- Suggested fix: Before go-live: add a per-user hourly upload count and a total-bytes cap inside the insert statement, and require a send of the climb.
- Second reader's note: Accurate and latent: PUT /api/beta/climbs/:climbId (beta.ts:93-125) has no hourly count or total-bytes cap, the climb check filters only c.removed_at IS NULL (no set status, no send required), and it returns 503 'disabled' without the BETA bucket, which is commented out in wrangler.jsonc:24. One clip per user per climb is replaced, so storage per account is bounded by climbs x 100 MB. The VISIBLE_CLIPS_SQL/private_account sub-claim was not read.

## sec-spray-feed-7 (low, effort M)
**Beta clip uploads have no rate limit or storage cap (dormant: R2 is not bound in production)**

- File: `apps/worker/src/routes/beta.ts:93`
- What goes wrong: Once the BETA bucket is switched on (commented out in apps/worker/wrangler.jsonc:24 today), one signed-in account can upload 100 MB to every live climb at a gym (tens of GB) and re-upload in a loop. There is no hourly count, no per-player total, the bytes are not checked to be a video, and duration comes from the query string (line 109). The poster route (line 141) is the same.
- Suggested fix: Before enabling R2: count uploads per player per hour inside the insert (as spray/routes.ts does per gym) and cap a player's total clips or bytes.
- Second reader's note: Not reachable today: the BETA bucket is commented out at apps/worker/wrangler.jsonc:24 and the PUT returns 503 without it (beta.ts:96). Once bound, the claims hold: beta.ts:93-131 has no hourly count or per-player total, BETA_MAX_BYTES is 100,000,000 (packages/shared/src/beta.ts:5), only the content-type header is checked, and durationMs comes from the query (line 109). The one bound is one clip per player per climb (the upsert). Gate before enabling R2; low while dormant.

## sec-spray-feed-9 (low, effort S)
**Two overlapping uploads of one clip leave an orphaned video in R2**

- File: `apps/worker/src/routes/beta.ts:115`
- What goes wrong: Two PUTs for the same climb overlap. Both read the same 'previous' before their long body upload; the second upsert replaces the first's row id and deletes only the earlier 'previous' objects, so the first upload's object stays in the bucket with no row. Dormant until R2 is on.
- Suggested fix: Have the upsert return the id it replaced (or re-read after the write) and delete that object, not the one read before the upload.
- Second reader's note: Not reachable until R2 is bound. beta.ts:111-129: 'previous' is read before the long bucket.put; two overlapping PUTs both read the same previous, the second upsert overwrites the first one's row id, and each deletes only the previous it read, so the first upload's object has no row. sweepBeta (apps/worker/src/beta.ts:81-100) works from rows only, so it never finds the orphan.

## sec-spray-feed-12 (low, effort S)
**A signed clip link keeps playing after the clip is held, reported or its author blocked**

- File: `apps/worker/src/routes/beta.ts:200`
- What goes wrong: A viewer loads a climb's clips, then the clip gets three reports and is held (or the author blocks the viewer). The media route checks only the signature and that the row exists, so the link works for another 60-70 minutes. Dormant until R2 is on.
- Suggested fix: Refuse when an open moderation hold exists for the clip, with a separate signed kind for the owner's review link.
- Second reader's note: Not reachable until R2 is bound. beta.ts:200-209: serveMedia checks only verifyMedia (signature and exp) and that the beta_clips row exists; no hold, block or suspension check. Links last 60-70 minutes (apps/worker/src/beta.ts:8, 31-35) and the response is cached private, max-age=3600. Removal by the owner deletes the row, so only the held-but-not-yet-reviewed window is exposed.

## sec-spray-feed-3 (low, effort S)
**A suspended player's comments and sessions stay visible**

- File: `apps/worker/src/routes/climbComments.ts:20`
- What goes wrong: Owner suspends a climber forever for harassing comments. Clips, public lists, the climber page, climb senders and inbox items hide a suspended player, but climb comments (climbComments.ts:20-25), spray comments (spray/photoSql.ts:29-33), session comments (routes/sessionDetail.ts:87-108) and their session pages/feed cards (feed/visible.ts:20) do not, so every other comment they wrote stays on screen until each is reported or removed one by one.
- Suggested fix: Add (p.suspended_until IS NULL OR p.suspended_until <= now) to the three comment visibility queries (author still sees their own); decide whether personVisible should treat suspended as gone.
- Second reader's note: None of climbComments.ts:20-25, spray/photoSql.ts:29-33, sessionDetail.ts:87-108 or feed/person.ts:32-46 reads suspended_until, so a suspended climber's existing comments and session cards stay up (new comments are refused by comments.ts guardCommentPost and spray/social.ts refuseIfSuspended). But auth.ts:306-308 states the rule: suspension only stops naming, the player still climbs and scores. Other surfaces (climber.ts:38, lists.ts:35, beta.ts:56, inbox/items.ts:84, climb.ts:197) do hide a suspended player, so it is inconsistent, but what suspension should hide is an owner policy call (design-choice), not a clear-cut defect. The reported comment itself is removed by the same review action.

## sec-routes-7 (low, effort S)
**The JSON data export has no rate limit**

- File: `apps/worker/src/routes/export.ts:14`
- What goes wrong: A signed-in script calls GET /api/me/export in a loop. Each call runs 34 queries with no LIMIT over the player's whole history (ascents, XP ledger, up to 10,000 imported rows, spray tables) plus one more for push settings. The CSV export beside it is limited to 10 an hour (export.ts:253-268); the JSON one is not.
- Suggested fix: Call takeExport (the export_requests table) at the top of the JSON route too, and answer 429 when over.
- Second reader's note: Real: the JSON route (export.ts:14-16) goes straight from requirePlayer to the big Promise.all; takeExport is called only by the CSV route (export.ts:268). Lowered to low: signed-in only, the caller reads only their own rows, and a single account's history is bounded, so this is a cost concern rather than a medium weakness.

## sec-routes-15 (low, effort S)
**The JSON export carries other players' account ids, against its own stated rule**

- File: `apps/worker/src/routes/export.ts:51`
- What goes wrong: A comments on B's session and downloads their export. The comments block includes owner_id AS ownerId (B's account id), and session reactions (export.ts:39) carry targetId '{B}:{gym}:{day}'. The file header at export.ts:2 says 'No other player's id'.
- Suggested fix: Drop ownerId from exported session comments and strip the user part from session and milestone reaction target ids.
- Second reader's note: Real: export.ts:51 selects owner_id AS ownerId for the player's session comments, which is another player's account id, against the header at export.ts:2 ('No other player's id or name'). Reactions are exported with target_id as stored (export.ts:39); session ids are built from the owner's user id (sessionId(userId, gym, day) in sessionDetail.ts:49), so those carry it too.

## sec-spray-feed-10 (low, effort S)
**Follow, block, reaction and feed-reaction writes have no rate limit**

- File: `apps/worker/src/routes/feedReactions.ts:26`
- What goes wrong: A script toggles a reaction on one session in a loop. Each call runs the full session-page visibility read (about a dozen D1 statements) plus a delete or insert, with no hourly cap; follows.ts:12, blocks.ts:25 and reactions.ts:18 are also uncapped. Rows cannot grow without bound, so this is load, not storage.
- Suggested fix: Add an hourly count inside the insert, as comments and spray acts have.
- Second reader's note: feedReactions.ts:26-62 has no count or cap and runs canOpenSession (the full session read) per call; follows.ts, blocks.ts and reactions.ts contain no limit either, and apps/worker/src/index.ts has no rate-limit middleware (only CORS and origin check at line 128). Rows are bounded by unique keys, so this is load only. Low.

