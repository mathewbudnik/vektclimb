# Fix brief W1-setter-api-2

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## sec-setter-2 (medium, effort M)
**Setting-day job writes use client-made ids with no gym or wall scope**

- File: `apps/worker/src/setter/jobs.ts:548`
- What goes wrong: Spot ids are UUIDs chosen by the client and checkSpots (line 127) never checks they are unused. Publish upserts setter_climbs ON CONFLICT (id) and overwrites set_id and wall_id (548-555); take back runs UPDATE climbs SET removed_at WHERE source_id IN (spots) and UPDATE setter_climbs SET deleted_at WHERE id IN (spots) with no gym filter (451-452); the after-publish fix does the same by id (213-214). A setter at gym A who knows a setter climb id from gym B (or another wall) starts a job with that id, publishes, and gym B's climb is pulled into gym A's set; take back then removes gym B's live climb from the map. Not critical: it needs a staff login at a VEKT-run gym and a known id, and climber routes in routes/*.ts do not hand those ids out.
- Suggested fix: Refuse a new job or added spot whose id already exists in setter_climbs outside this job, and add a gym/set filter to the three updates.
- Second reader's note: Traced. Spot ids are client UUIDs (packages/shared/src/setterJobs.ts:60) and checkSpots (jobs.ts:127) checks only wall and color. publishSet writes climbs.source_id = setter climb id (publish.ts:128), so a spot id equal to an existing setter climb id hits: the upsert ON CONFLICT (id) that rewrites set_id/wall_id (jobs.ts ~548), the take-back updates by source_id/id with no gym filter (jobs.ts:451-452), and the after-publish fix (213-214). Worse than stated: the 'moved' query in putUp (jobs.ts ~520) has no gym filter either, so the other gym's live climbs row and its sends are moved into this gym's set at publish. Needs a staff login at a VEKT-run gym plus an unguessable id from another gym (climber routes do not expose source_id), so medium is right; within one gym any setter can already change any climb.

## sec-setter-22 (low, effort S)
**Changing a color's hex does not update climbs already on the map**

- File: `apps/worker/src/setter/colors.ts:36`
- What goes wrong: A head setter corrects a hold color's hex. Setter screens show the new color at once; the climber map keeps the old one for every live climb until each climb is saved again or the wall is reset.
- Suggested fix: After the update, re-mirror hold_color onto live climbs that use the color.
- Second reader's note: colors.ts:36-47 updates only setter_colors. The map reads climbs.hold_color/hold_color2, which are written at publish and by mirrorStatement on a climb save, so live climbs keep the old hex until each is saved again or the wall is reset.

## sec-setter-15 (low, effort S)
**Day plan save skips its stale check when the client sends no rev**

- File: `apps/worker/src/setter/day.ts:230`
- What goes wrong: The stale check only runs when plan.rev is present. An older client build, or any call without rev, saves over a newer plan and hard-deletes unclaimed slots a colleague just added.
- Suggested fix: Make rev required in DayPlanSchema and refuse a save without it.
- Second reader's note: day.ts:230 runs the stale check only when plan.rev is defined, and DayPlanSchema marks rev optional (packages/shared/src/setter.ts:270). Both current web callers send it (PlanScreen.tsx:126, board/StartDay.tsx:41), so only an old cached build or a hand-made call is exposed. Hardening.

## be-perf-12 (low, effort S)
**The setter map poll re-sends every wall outline every 30 seconds**

- File: `apps/worker/src/setter/floor.ts:21`
- What goes wrong: apps/web/src/setter/api.ts:265 refetches /floor every 30 s. The handler returns polylines, zones, parts, floor lines, pads and every climb each time, with no rev/204 answer like the day and wall reads have. A setter with the gym map open downloads the whole drawing 120 times an hour though it rarely changes.
- Suggested fix: Add the same rev + 204 answer, or split the static drawing (fetched once) from the climbs.
- Second reader's note: setter/floor.ts:21-80 returns pads, floor lines, every wall's polyline/zone/parts and all current climbs with no rev or 204 path, and apps/web/src/setter/api.ts:265 refetches every 30 s. It is 3 D1 queries per poll and the poll only runs while the tab is visible (React Query default), so the cost is mostly repeated download and JSON parsing.

## hygiene-17 (low, effort S)
**Three worker routes have no test**

- File: `apps/worker/src/setter/notices.ts:90`
- What goes wrong: Of 301 routes, a test reaches all but: POST /api/setter/push/native (notices.ts:90, the iPhone setter app's token upsert with ON CONFLICT moving the token to the new user), POST /api/setter/push/unsubscribe (notices.ts:100), and GET /api/gyms/:slug/live (routes/gym.ts:509, the WebSocket upgrade; the room is tested). A break in the first means setters on the iPhone app silently stop getting pushes.
- Suggested fix: Add cases to setter-notify-events.test.ts: a setter posts a native token, a second setter posts the same token and it moves, unsubscribe by token and by endpoint, and a climber gets 403.
- Second reader's note: notices.ts:90 (/api/setter/push/native) and :100 (/api/setter/push/unsubscribe) exist and are mounted via setter/routes.ts:55. grep of apps/worker/test for setter_push_subs, apns_token under setter, or these two paths finds nothing; setter-notify-events.test.ts covers only push/subscribe and push/settings. native-push.test.ts and push-route.test.ts hit the climber routes /api/push/native and /api/push/unsubscribe, a different table. I did not recount the 301 routes or check the /live upgrade claim beyond seeing no test call to /api/gyms/:slug/live.

## sec-setter-6 (low, effort M)
**A publish that fails at its last step leaves the wall live but the set still pending**

- File: `apps/worker/src/setter/publish.ts:161`
- What goes wrong: The try/catch at 153-160 covers only endSetAndBank and startNewSet. If the final batch at 161 fails, the new live set is on the climber map while the setter set stays pending; after 60 seconds a re-press ends that minute-old live set (banking it) and opens another, so sends logged in between sit on an ended set. If startNewSet throws after endSetAndBank succeeded, the old set is already ended and the wall is bare on the map until someone publishes again.
- Suggested fix: On retry, reuse a live set already started for this publish instead of ending it; put the end and start in one batch or restore the old set in the catch.
- Second reader's note: publish.ts:153-160 wraps only endSetAndBank and startNewSet; the final batch at 161 is outside it and nothing rolls back the new live set. After 60 s the claim at 143 succeeds again and endSetAndBank ends the minute-old set. The second case (startNewSet throws after the bank) is also as described; the catch resets published_at so a re-press works at once. Both need a D1 failure mid-request and heal on a re-press, so low.

## sec-setter-7 (low, effort M)
**Publishing a day or a job goes wall by wall and can stop halfway**

- File: `apps/worker/src/setter/publishDay.ts:125`
- What goes wrong: The day publish loops walls calling publishSet (125-148) and a job's putUp runs per wall (jobs.ts:580). If wall 2 of 5 throws, wall 1 is live, the rest are not, and the setter gets a 500 with no word on which walls went up. Climbers see half a reset until someone presses again (a re-press does finish it; nothing is lost). If the D1 account has a low per-request query cap this becomes routine on big days: publishSet does one color lookup per climb (publish.ts:126). Plan not verified.
- Suggested fix: Catch per wall and answer with the walls that went up and the ones that failed; batch the color lookups into one query.
- Second reader's note: publishDay.ts:125-148 awaits publishSet per wall with no try/catch, and jobs.ts:580 loops putUp per wall (its catch frees the lease and rethrows). A throw on wall N leaves earlier walls live and answers 500 with no list. A re-press finishes it. The one-lookup-per-climb at publish.ts:126 is real; whether it can hit a query cap is not settled by reading code (needs the account's D1 plan and a count on a big day).

## sec-setter-20 (low, effort M)
**Hard deletes leave photos and videos behind**

- File: `apps/worker/src/setter/resetPlan.ts:162`
- What goes wrong: Plan reset (resetPlan.ts:162), the day save (day.ts:335-339) and set delete (admin.ts:468) remove climbs and sets without removing their setter_media rows or stored files (migration 0045 has no foreign key). Media is off in production today, so this starts costing storage and showing orphans when it is switched on. Whether the admin sweep collects them was not verified.
- Suggested fix: Delete media rows and objects in the same paths, or confirm the sweep covers rows whose climb or set is gone.
- Second reader's note: dropDeletedClimbMedia is called only from sets.ts:217 and strip.ts:118; resetPlan.ts dropPlan, the day save (day.ts:335-339) and the pending branch of set delete (admin.ts:466-470) hard-delete setter_climbs/setter_sets and leave setter_media rows and objects. The open question is answered: the sweep (media.ts:350-383) does list such rows as rowsWithoutParent but is report-only and deletes nothing. SETTER_MEDIA is commented out in the wrangler config, so nothing leaks in production today.

## sec-setter-13 (low, effort S)
**'Set now' ignores a lost publish and can leave an empty pending set blocking the wall**

- File: `apps/worker/src/setter/sets.ts:99`
- What goes wrong: POST /walls/:id/sets inserts the set, inserts the climbs and publishes as three separate steps (87-99) and does not read publishSet's 'lost' result. If the climb insert fails or the publish loses its claim, the route answers 500 or a plain 200 with the set still pending, and that pending set then blocks the wall with pending_exists.
- Suggested fix: Insert the set and its climbs in one batch and answer 409 when publishSet returns lost.
- Second reader's note: sets.ts:87-99: the set insert, insertClimbs and publishSet are three separate awaits, and publishSet's return value is discarded, so a 'lost' publish answers 200 with the set still pending. 'Blocks the wall' is overstated: the leftover is an ordinary pending set that shows on the wall and can be published or deleted; it only refuses a second new set with pending_exists.

## sec-setter-10 (low, effort S)
**Adding staff can remove the gym's last head setter**

- File: `apps/worker/src/setter/staff.ts:55`
- What goes wrong: POST /gyms/:slug/staff upserts on (gym, email) and overwrites role. The last-admin check exists only in the role route (admin.ts:489). The only head setter re-adds their own email, or the other head setter's, as 'setter' and the gym has no head setter; only the owner can fix it.
- Suggested fix: Apply the same last-admin condition in the upsert, or refuse an add that changes the role of an existing active row.
- Second reader's note: staff.ts:52-61: the upsert's DO UPDATE sets role = excluded.role with no last-admin condition; AddStaffSchema lower-cases the email so the conflict always matches. The guard exists only in admin.ts:489. A sole head setter re-adding their own email as 'setter' demotes themselves. Owners (OWNER_EMAILS) are always admin (access.ts:56), so it is recoverable.

