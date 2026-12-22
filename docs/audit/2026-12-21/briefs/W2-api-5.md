# Fix brief W2-api-5

4 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## sec-spray-feed-1 (medium, effort S)
**Spray activity list shows private-account and suspended climbers**

- File: `apps/worker/src/spray/social.ts:502`
- What goes wrong: B turns on Private account and sends a spray problem. Any signed-in climber opening that problem's activity sees B's name, day, flash/send and tries. routes/climb.ts:197 drops private and suspended accounts for climb senders and spray/leaderboard.ts:35 drops private accounts, but this query selects only show_name. The legal copy (apps/web/src/legal/copy.ts:37) says others see only the name.
- Suggested fix: Select (p.private_account = 1 OR coalesce(p.suspended_until,0) > now) AS closed in the activity query and skip those rows for everyone but the player, as sendersFor does.
- Second reader's note: apps/worker/src/spray/social.ts:500-535: the activity query reads only p.show_name and filters on deleted, character, blocks, private session days, hidden name and player holds. Nothing reads private_account or suspended_until, and the output mapping at 540-556 drops nobody. The sibling reads do filter: routes/climb.ts:197 (closed = private account or suspended) and spray/leaderboard.ts:35 (private_account = 0). So a private-account climber's spray sends, day and tries show by name to any signed-in climber who can open the problem.

## sec-spray-feed-4 (medium, effort S)
**One session or climb comment can fill many screens (no cap on lines or stacked marks, links allowed)**

- File: `packages/shared/src/feed.ts:217`
- What goes wrong: A climber posts 'a' + newline 250 times on a popular climb. CommentBodySchema only refuses embedding bidi controls, and the app draws bodies with whitespace-pre-line (apps/web/src/climbsheet/pages.tsx:137, climb/ClimbComments.tsx:114, inbox/Thread.tsx:33), so one comment is ~250 lines tall and buries the thread. 500 combining marks draw a column over neighbouring rows. Links, U+200E/200F and control characters also pass, while spray text (sprayProblems.ts:47-56) refuses them. Spray comments and descriptions have no line cap either.
- Suggested fix: Validate session and climb comments with textProblem('comment', ...) and add a rule to it: a small maximum of line breaks and no run of 3+ newlines.
- Second reader's note: packages/shared/src/feed.ts:217-224: CommentBodySchema only caps 500 characters, refuses U+202A-202E/2066-2069 and needs one visible character; newlines are explicitly allowed. The climb comment POST (climbComments.ts:77-79) and session comment POST use it with only the word filter (comments.ts), no newline normalizing. The three render sites use whitespace-pre-line with no line clamp (climbsheet/pages.tsx:137, climb/ClimbComments.tsx:114, inbox/Thread.tsx:33). 'a\n' x 250 fits in 500 characters and draws about 250 lines; 'a' plus 499 combining marks also passes. textProblem (sprayProblems.ts:47-56) refuses links, U+200E/F, controls and 4+ stacked marks for spray text but also has no line cap. Climb comments are on the shipped climb sheet; session comments sit behind the paused feed.

## hygiene-14 (low, effort S)
**Saved spray problems tie-break on a random id (the spray-lists-route flake)**

- File: `apps/worker/src/spray/lists.ts:823`
- What goes wrong: The saved page orders by `b.created_at DESC, b.problem_id DESC`. Three saves in the same millisecond (the test at apps/worker/test/spray-lists-route.test.ts:662-670; a queued offline batch in real use) come back in UUID order, not newest first. The test fails now and then.
- Suggested fix: Tie-break on insert order: `ORDER BY b.created_at DESC, b.rowid DESC`.
- Second reader's note: lists.ts:823 orders `b.created_at DESC, b.problem_id DESC`; created_at is Date.now() ms (lists.ts:792) and problem ids are UUIDs, so same-millisecond saves sort by random id. The test at spray-lists-route.test.ts:662-670 does three saves back to back and expects newest first; STATUS:74 lists the flake. spray_bookmarks (migration 0078:36-41) is an ordinary table with a composite primary key, not WITHOUT ROWID, so the rowid tie-break works. In real use each save is its own request, so a tie is rare: test flake first, user bug barely.

## fe-perf-3 (low, effort M)
**The whole shared package, setter and spray schemas included, most likely sits in the first-load chunk**

- File: `packages/shared/src/index.ts:1`
- What goes wrong: gym/fetchGym.ts:17-19 and session.ts:8 load '@vekt/shared' with a dynamic import and say this keeps zod and the schemas out of the main bundle. But first-load modules import values from the same barrel statically (screens/Map.tsx:1, log/queue.ts:3 imports the LogResponse and LogSend schemas, log/TagStep.tsx:7, gym/GymContext.tsx:3), the barrel re-exports 52 modules, the package has no sideEffects field, and the schema files run hundreds of top-level z.object calls (about 315 in api.ts, 165 in setter.ts) that a bundler cannot drop. So a signed-out climber opening the map likely downloads and runs every setter and spray schema (about 290 KB of source) before first paint. Not measured: there is no build output to confirm.
- Suggested fix: Add "sideEffects": false to packages/shared, engine and geometry, run one production build and read the chunk list. If schema files are still kept, import the plain helpers (names, gym info, levels) from sub-paths instead of the barrel. Then correct the two comments.
- Second reader's note: Now measured from apps/web/dist (a web build with the map-first default on: mapFirst-*.js has the default compiled to true). dist/index.html modulepreloads src-DCIeu1Za.js (96 KB minified, the whole shared package) and zod-CMOWogEv.js (96 KB); the entry chunk imports the src chunk statically. That chunk holds strings unique to logbookImport.ts (bad_header, too_many_rows), sprayProblems.ts (too_many_starts, too_many_finishes) and setterPublish.ts (not_complete), so setter, spray and import schemas are all in the first load. The comments at gym/fetchGym.ts:17-19 and session.ts:8 are wrong: the dynamic import('@vekt/shared') gets no chunk of its own because map/model.ts and others import the barrel statically, and asking for the whole namespace keeps every export alive. Corrections: the size is about 96 KB of shared code (not 290 KB), and zod is needed on first load anyway to parse the gym payload, so the real waste is the unused setter/spray/import schemas, perhaps half that chunk. Low rather than medium. Note that sideEffects:false alone may not fix it while the namespace dynamic imports remain.

