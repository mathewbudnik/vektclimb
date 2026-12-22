# Fix brief W1-setter-api-1

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## sec-setter-1 (high, effort S)
**Three climb-edit routes change the climber map at a gym run by Plastic**

- File: `apps/worker/src/setter/climbs.ts:211`
- What goes wrong: PUT /climbs/:id (line 211), POST /climbs/tag (103) and POST /climbs/edit-many (298) check staff but not requireVektRun, and each mirrors grade, color, pin and style tags onto the live climbs row; PUT with wallId also moves the live row to another wall's set. Silver Street is run by Plastic today and still has adopted setter rows. A setter who opens /setter/sst/climb/<id> (ClimbScreen.tsx has no runByVekt check; only WallScreen hides editing) and saves a grade changes what climbers see until the next Plastic read puts grade, color and pin back. Style tags are never put back, and a climb Plastic has no grade for keeps VEKT's.
- Suggested fix: Call requireVektRun(c, row.gym_id) in all three routes, as strip.ts and sets.ts do; also make ClimbScreen read-only when runByVekt is false.
- Second reader's note: Traced. apps/worker/src/setter/climbs.ts PUT /climbs/:id (211), POST /climbs/tag (103) and POST /climbs/edit-many (298) call requireStaff only; requireVektRun (sets.ts:21) is never called in climbs.ts, and each route writes the live climbs row (mirrorStatement, the style_tags UPDATE, the move UPDATE). No middleware sits in front of /api/setter (index.ts:128 is CORS/origin only). docs/STATUS.md:32 says Silver Street is Plastic-run again with its old setter rows still there. Web paths that reach the editor without a runByVekt check: GymScreen.tsx:236 (WallCards.open, list view), ReportsScreen.tsx:303, data/FeedbackTab.tsx:53, and the direct URL; ClimbScreen.tsx only disables Save for stripped climbs (line 140). The edit can last longer than 'the next read': the sync skips a gym whose Plastic fingerprint is unchanged for up to 6 hours (scheduled.ts:21).

## sec-platform-2 (medium, effort S)
**Setter and owner rights rest on the session email with no emailVerified check**

- File: `apps/worker/src/setter/access.ts:18`
- What goes wrong: Staff are matched by setter_staff.email = session email (access.ts:18-22, 48-56); owners by OWNER_EMAILS (auth.ts:326-331). Neither checks user.emailVerified. If any sign-in path ever creates a user row with an address the person has not proven (for example a provider ID token with email_verified false), that person becomes the gym's setter/admin or the owner; the send-to-Plastic route asks only for a setter admin (setter/plasticSend.ts:150). I found no such path in the code I read (preview emails are a hash at .invalid, dev sign-in is gated, emailed codes prove the address), and whether Better Auth's Google/Apple providers can create an unverified user is NOT VERIFIED (library source not in this checkout). Defense in depth.
- Suggested fix: In sessionEmail and requireOwner, refuse when s.user.emailVerified is not true. Before shipping, check that existing staff and owner user rows have it set.
- Second reader's note: Confirmed, and the finder's "library not in checkout" is wrong: Better Auth 1.7.27 is in apps/worker/node_modules. sessionEmail (setter/access.ts:18-22), requireStaff (:48-56) and requireOwner (auth.ts:326-331) never read emailVerified. The library passes the provider's flag straight through (core social-providers/google.mjs:132, apple.mjs:69) and creates a brand-new user even when it is false (better-auth dist/oauth2/link-account.mjs:322; the refusal at :172 only covers linking to an existing user, and requireEmailVerification is not set). So if Google or Apple ever issues an ID token with an unverified email, a person signing in with a staff or owner address that has no user row yet (staff added by email before their first sign-in) becomes that setter, admin or owner, and plasticSend.ts:150 asks only for admin. It needs a provider-side gap, which is rare, but the path exists and the prize is admin and Plastic writes, so medium rather than low. Fix caveat: emailed-code and dev sign-in set the flag true; preview users are false but can never match a staff row.

## sec-setter-3 (medium, effort S)
**Two adopt requests at once duplicate every current set and climb**

- File: `apps/worker/src/setter/adopt.ts:31`
- What goes wrong: adoptGym reads run_by_vekt at line 31, does many reads, then writes one batch at line 172 that does not re-check the flag. No unique index allows only one current setter set per wall or one setter climb per live climb. Two head setters pressing Adopt together, two devices, or a retry after a timeout both pass the read; every wall ends with two current setter sets and doubled climbs, counts and reports double, and no route undoes an adopt. The web button is disabled while busy, so a single double-tap is covered. PR #228 fixed the one-after-another case only.
- Suggested fix: Add a guard statement to the batch that aborts when run_by_vekt is already 1 (setter_guard pattern). A unique index on setter_sets(wall_id) WHERE status='current' is a second line, after checking existing rows.
- Second reader's note: adopt.ts:31 reads the flag, the single batch at 172 has no guard on run_by_vekt, and the only unique indexes on setter_sets/setter_climbs are one-pending-per-wall (0041) and place (0038). Two truly concurrent requests both insert. Overstated in two ways: rows that already have a setter copy (Silver Street's, via hadSets/hadClimbs) only get UPDATEs, so duplicates hit only sets and climbs with no copy yet; and a retry after the first batch has committed gets 409. The web button has a confirm and is disabled while busy, so it takes two head setters or two devices within the same second. Rare, but there is no undo.

## sec-setter-11 (medium, effort S)
**PUT /climbs/:id edits climbs of past sets and stripped climbs**

- File: `apps/worker/src/setter/climbs.ts:222`
- What goes wrong: The single-climb save has no refusal for a past set or a stripped climb (only the move branch checks stripped_at at 234), unlike edit-many (316). A setter regrades a climb from an old set and the edit mirrors onto its archived climbs row, so history and old recaps show the new grade.
- Suggested fix: Answer 409 not_editable when set_status is 'past' or stripped_at is set, as edit-many does.
- Second reader's note: climbs.ts:211-296 has no refusal for set_status 'past' (edit-many has it at 316; tag at 149). A past climb keeps its live_climb_id, so mirrorStatement rewrites the archived climbs row's grade, color and tags. Raised from low: this is reachable by normal taps. WallScreen.tsx:641 opens the full editor for any card when runByVekt is true, past sets included ('editable' only gates status and menu), and ClimbScreen.tsx:140 disables Save only for stripped climbs. The stripped half is weaker: a stripped climb's live link is dropped (next.live_climb_id null) so nothing mirrors, and the web blocks it.

## be-perf-6 (low, effort S)
**No timeout on any outbound request (Plastic, web push, APNs, Apple)**

- File: `apps/worker/src/plastic/client.ts:54`
- What goes wrong: plastic/client.ts:39 and :54, push/webpush.ts:93, push/apns.ts:44 and apple.ts:61 call fetch with no signal. If a push service or Plastic accepts the connection and never answers, sweepPlayer waits on Promise.all of the sends (sweep.ts:261-264) and the main cron tick hangs until the platform kills it: later players get no push and makeDueRuns/pruneExportRequests do not run. A hung Plastic request holds the sync turn; that gym then waits 90 minutes for its next one.
- Suggested fix: Add signal: AbortSignal.timeout(10_000) to each fetch (15 s for Plastic wall-set reads). The existing catch blocks already treat a throw as a failed send or failed turn.
- Second reader's note: No AbortSignal or signal: appears anywhere in apps/worker/src. push/webpush.ts:93, push/apns.ts:44, apple.ts:61 and the Plastic calls (plastic/client.ts:39 and :54 through the injected fetch, sync/scheduled.ts:123, setter/plasticSend.ts:27) have no timeout. Part of the scenario is wrong: the Plastic sync runs on its own cron trigger and returns early (index.ts:204-211), so a hung Plastic call cannot starve makeDueRuns or the prune; only the push sends sit in the main tick (sweep.ts:261-264). A push service that accepts and never answers is rare, so low; the fix is still cheap and safe.

## sec-setter-18 (low, effort S)
**The Plastic dot write can undo an edit made in Plastic during the send**

- File: `apps/worker/src/plastic/write.ts:232`
- What goes wrong: sendNewSet reads the new set once (232), then for each climb echoes all its fields back with the dot location (251), 300 ms or more apart. During a 36-climb send a setter fixes a grade on one of those new climbs in Plastic; the dot write puts the old grade back. Only climbs VEKT just created are affected; no other climb can be touched.
- Suggested fix: Re-read the climb just before its write, or keep it and note the limit on the Send to Plastic screen.
- Second reader's note: write.ts:232 reads the set once per call; the loop at 245-254 sends echoOf(m) (every echoed field from that one read) plus the location for each climb. An edit made in Plastic to one of these just-created pending climbs during the loop is written back to its old values. Only climbs in the set VEKT made are touched (the wall_set_id check at 250), so the hard rule holds. A resume re-reads the set, so the window is one press.

## sec-setter-25 (low, effort S)
**A resumed Plastic send only looks at the wall's last five sets for its own**

- File: `apps/worker/src/plastic/write.ts:191`
- What goes wrong: A resume finds the set VEKT made by its note among the wall's five newest sets (191-195). If five more sets were made on that wall in Plastic between the first press and the resume, the resume would not find it and would create a second pending set. Unlikely; not verified against real Plastic (STATUS says createWallSet has never been tried there).
- Suggested fix: Store the created set id in plastic_sends on the first press and resume by id.
- Second reader's note: write.ts:191-195 asks for count: 5 and matches by note, but only when the record has no plasticWallSetId, i.e. only when Plastic made the set and the reply was lost before store.save at 222. Once the id is known it is already saved and the resume goes by id, so the suggested fix is half in place. Needs five more sets on that wall before the resume; cannot be checked against real Plastic by reading code.

## sec-setter-14 (low, effort M)
**No index stops two live sets on one wall when a job publish and a set publish collide**

- File: `apps/worker/src/sets/fresh.ts:74`
- What goes wrong: startNewSet reads for a live set (74-78) and then inserts; the sets table has no one-active-set-per-wall index. A set publish holds the setter_sets.published_at lease, a job publish holds setter_jobs.busy_at (jobs.ts:506-516): different locks. Both on the same wall at the same moment could pass the read and leave two live sets. Not reproduced; plausible from the code.
- Suggested fix: Add a unique index on sets(wall_id) for active sets after checking existing rows, or make the insert conditional on no active set.
- Second reader's note: fresh.ts:74-78 reads then inserts with no NOT EXISTS on the INSERT (106-112), and the only index on sets is the non-unique sets_wall_idx (0000_init.sql:191). publishSet leases setter_sets.published_at; a job publish leases setter_jobs.busy_at; neither sees the other. Both end the old set and call startNewSet, so two live sets on one wall is possible if they interleave. Not reproducible by reading; timing is tight.

## sec-setter-24 (low, effort S)
**Taking a wall down is several separate writes**

- File: `apps/worker/src/setter/admin.ts:87`
- What goes wrong: takeWallDown (87-99), used by retire and delete wall, runs its steps one after another. A failure midway leaves the wall half down: for example its live set ended but its pending plan and setter rows still there.
- Suggested fix: Put the steps in one db.batch.
- Second reader's note: admin.ts:87-99: a two-statement batch, then endSetAndBank, then a separate UPDATE of setter_sets. A failure between them leaves e.g. the climbs removed and setter climbs stripped while the live set and the setter set are still open. endSetAndBank is itself many writes, so it cannot simply join one batch; the realistic fix is making a second run finish the job.

## sec-setter-17 (low, effort S)
**Setter ids saved on a climb are not checked against the gym's staff**

- File: `apps/worker/src/setter/climbs.ts:225`
- What goes wrong: PUT /climbs/:id (225) and edit-many (341) store setterIds as sent. A wrong or other-gym id shows no name on the card, and setter reports count by these ids, so a report can credit nobody or the wrong row.
- Suggested fix: Check each id is an active staff row of the gym, as tasks.ts checkRefs does.
- Second reader's note: ClimbEditSchema and EditManySchema take setterIds as plain strings (packages/shared/src/setter.ts:82, 108) and climbs.ts:225 and 341 store them without a staff lookup. The web only offers the gym's staff list, so it takes a hand-made request to store a wrong id.

