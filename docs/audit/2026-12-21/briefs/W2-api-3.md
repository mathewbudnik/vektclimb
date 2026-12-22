# Fix brief W2-api-3

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## native-ready-3 (medium, effort M)
**An account without a climber profile cannot be deleted**

- File: `apps/worker/src/routes/privacy.ts:40`
- What goes wrong: Someone signs in with Apple or Google (a user row with their email is created) and stops at the name and birth-year step, or is staff who never made a climber profile. POST /api/me/delete uses requirePlayer and answers 403 profile_incomplete; the settings sheet shows no Delete row in that state (mapfirst/sheets/SettingsSheet.tsx:145-156) and screens/DeleteAccount.tsx:21 says 'Sign in to delete your account'. The purge keys on players.deleted_at, so the user, account and session rows are never removed. Apple 5.1.1(v) requires in-app deletion for any account the app creates.
- Suggested fix: Let /api/me/delete accept requireUser; with no players row, delete the Better Auth rows at once and revoke Apple tokens. Show the Delete account row for any signed-in account.
- Second reader's note: routes/privacy.ts:40 uses requirePlayer, which throws 403 profile_incomplete with no players row or no birth year (auth.ts:296-300). SettingsSheet.tsx:144-155 shows only Finish your profile, the setter row and Sign out in that state, and screens/DeleteAccount.tsx:19-25 says 'Sign in to delete your account'. purge.ts:36-41 selects from players by deleted_at, so the user/account/session rows of a profile-less account are never purged. Real, but lowered to medium: the account holds only an email and sessions, the person can finish the profile then delete, and a reviewer would normally test with a full account.

## sec-routes-1 (low, effort S)
**The phone apps read as signed out on the gym payload (viewer looked up only when a cookie is present)**

- File: `apps/worker/src/routes/gym.ts:343`
- What goes wrong: The iOS and Android apps send a bearer token and no cookie (apps/web/src/native/shim.ts:53, credentials 'omit'). gym.ts:343 only resolves the viewer when a cookie header exists, so in the apps GET /api/gyms/:slug is always the anonymous payload: scout.youScouted and canScout are false on every climb, bounties never show youClaimed and an earned sealed reward stays hidden, a held FA name reads as gone to its own namer, and the answer is marked public, max-age=60. The same account in a browser gets its own values. Visible effect today is small: only the classic map (map/WallSheet.tsx:646, map/bountyCopy.ts) reads these fields; nothing under apps/web/src/mapfirst does. Where the classic wall sheet shows in the app, a scout is offered twice and the second POST returns 409 already_scouted.
- Suggested fix: Resolve the viewer when either a cookie or an authorization header is present, with the same finished-and-live-profile rule routes/climb.ts:52-59 uses.
- Second reader's note: Real: routes/gym.ts:343 resolves the viewer only when a cookie header exists, while the apps send a bearer token with credentials 'omit' (apps/web/src/native/shim.ts:52-68) and routes/climb.ts:53 already accepts either header. Lowered to low: the only readers of youScouted/canScout/youClaimed are map/WallSheet.tsx:636-646, map/bountyCopy.ts:12 and log/scout.ts, and nothing under apps/web/src/mapfirst imports them; screens/Map.tsx:155 only opens the classic wall sheet when map-first is off, which the live build (VITE_MAPFIRST_DEFAULT=1) is not unless ?mapfirst=0 is used.

## be-data-12 (low, effort S)
**The public league GET does writes and Durable Object reloads for signed-out callers**

- File: `apps/worker/src/routes/league.ts:36`
- What goes wrong: GET /api/gyms/:slug/league runs ensureBounties and ensureWeek (D1 writes, room.getState, and on a close two full loadContext reads) on every request, before any sign-in check. The cron already does this every 10 minutes. Anyone can loop the URL and make the room reload from D1 each time.
- Suggested fix: Serve what is stored and leave the roll to the cron, or run the lazy roll only for a signed-in player and at most once a minute per gym.
- Second reader's note: routes/league.ts:36-45 runs ensureBounties and ensureWeek before any sign-in check, and index.ts:128 puts only CORS and an origin check in front of /api/*, no throttle. But the scenario is overstated: in a steady week both calls are a handful of indexed D1 reads; `layers` is a lazy callback only used when a new bounty week is created (bounties.ts:168), and loadContext runs only on an actual close. The room is not reloaded per request. index.ts:201 says the lazy roll on reads is intended. What remains is unauthenticated D1 reads per hit.

## sec-routes-12 (low, effort S)
**Send and try times have no lower bound, so a send can be dated before its climb existed**

- File: `apps/worker/src/routes/log.ts:288`
- What goes wrong: A client posts a send with tappedAt 0 and no day (schema allows min 0, packages/shared/src/api.ts:397). It is saved as stale with effective_at = 0 and shows in that climber's logbook, pyramid and CSV in 1970; at a game-off gym (Memorial, Katy) it is a real send on their climber page. Only a back-dated send (day given) is checked against the set's start (visits.ts:89). Tries with at 0 (api.ts:865, projects.ts:41) create a climb_tries row on a fake day.
- Suggested fix: Clamp effectiveAt to no earlier than the climb's set start (or reject as bad_day), and clamp a try's day the same way.
- Second reader's note: Real for sends: LogSendSchema.tappedAt is min(0) (packages/shared/src/api.ts:397) and timeOf uses Math.min(s.tappedAt, now) with no lower bound (log.ts:288). The only later checks compare against the set's end and removal (log.ts:324), and an old time just gets reason 'stale' (log.ts:349) or 'game_off' (:348) and is still inserted (:369-372). Only the back-dated path checks set_started_at (visits.ts:89). So a send dated 1970 is saved as a non-scoring row in that player's own history. The tries half (projects.ts:41) was not read.

## be-data-6 (low, effort M)
**Fresh-set bar, climb bounty and capture XP run once after the send is saved and are never repaired**

- File: `apps/worker/src/routes/log.ts:437`
- What goes wrong: The ascents commit at :437. Capture XP (:470), fresh-set progress (:496) and climb bounties (:508) run afterwards, each only logging on failure. If the Worker is cut off or one throws, the phone's retry is answered from the client_id dedupe (:222) and returns before any of them. Result: sets.fresh_progress (a +delta counter, sets/fresh.ts:139) stays short, an earned climb bounty is never paid, a taken wall pays no capture XP. Nothing reconciles them later.
- Suggested fix: Make them recomputable: derive fresh progress from a count of counting first sends on the set (plus the Plastic delta) instead of +delta, and on a dedupe replay call claimClimbBounties again for the stored ascents (it is idempotent by ledger id).
- Second reader's note: The batch commits at log.ts:437; payCapture (:470), applyFreshProgress (:496) and claimClimbBounties (:508) run after it and only log on failure. A retry hits the dedupe and returns at `if (fresh.length === 0)` (:232) before any of them. applyFreshProgress is a +delta UPDATE (fresh.ts:139) and its only other caller is the Plastic sync (sync/apply.ts:114); claimClimbBounties is otherwise called only for released holds (gym-room.ts:884). Lowered to low: it needs the Worker cut off or a step throwing right after a successful commit, the loss is a few XP or one fresh-bar tick, and the fresh set still flips on the 72-hour clock.

## be-data-7 (low, effort S)
**A send whose tap time is before its set started is saved at that time and vanishes from history**

- File: `apps/worker/src/routes/log.ts:288`
- What goes wrong: effectiveAt = Math.min(s.tappedAt, now) and tappedAt only has min(0) in the schema. A phone with a wrong clock (or tappedAt 0) gets its send saved with effective_at weeks or decades back, reason 'stale'. It falls outside the 84-day You window (sessions.ts:50) so the climber cannot see or re-date it, yet the climb now reads as sent: tries answer 409 (projects.ts:31), send XP is paid, and a later real send is not a first send for tries. Back-dated sends are clamped to the set start (visits.ts:91); live ones are not.
- Suggested fix: Clamp effectiveAt to max(tappedAt, climb.set_started_at), or reject with bad_day when tappedAt < set_started_at.
- Second reader's note: log.ts:288 uses Math.min(s.tappedAt, now) with no lower bound and the schema is z.number().int().min(0) (packages/shared/src/api.ts:397). A live tap sends tappedAt = Date.now() and no `day` (ClimbScreen.tsx:201-207), so a wrong phone clock takes this path, not the clamped back-dated one. The row is saved with reason 'stale', SEND_XP_SQL still pays, projects.ts:31 answers 409. Lowered: it only disappears from You if the clock is more than 84 days behind; a small skew is visible and editable. The later real send still counts for territory (`scored` does not hold the climb); only tries and XP are used up.

## be-data-8 (low, effort M)
**Two first sends of one climb by one player can both be saved**

- File: `apps/worker/src/routes/log.ts:251`
- What goes wrong: Prior sends are read before the batch and there is no unique index on (user_id, climb_id) for first sends. Two devices, or the offline queue plus a live tap, post different clientIds for the same climb at once: both rows get is_repeat = 0. Territory and XP are safe (engine and SQL guards) but history shows the climb twice as a first send, session and week counts are one high and the fresh bar gets 2. Also, a send that did not count (unverified, or any send at game-off memorial/katy) never marks the climb used, so every extra tap the client does not flag isRepeat is another first send.
- Suggested fix: Decide is_repeat inside the INSERT (SELECT ... EXISTS(prior non-void first send)), or treat any prior first send as making the next one a repeat for history.
- Second reader's note: priorRows is read at log.ts:251-258 before the batch and no unique index covers (user_id, climb_id) (only the plain ascents_user_climb_idx from 0068). Two requests with different clientIds for one climb both insert is_repeat = 0; XP is guarded by SEND_XP_SQL, so only history and the fresh bar are off by one. The second half of the finding is not a defect: the comment at log.ts:249 says a send that did not count is meant not to use up the climb. Only the race stands.

## sec-routes-13 (low, effort S)
**A display-name change does not tell the live maps**

- File: `apps/worker/src/routes/me.ts:160`
- What goes wrong: A player renames through POST /api/me/profile (me.ts:144-165). The upsert is not followed by forgetEverywhere, which every other name change calls (privacy.ts:26, me.ts:176, reports.ts:112). The old name can keep showing on held walls until each gym room next re-reads names (how often was not read). There is also no limit on renames and names are not unique, so a player can take another climber's exact name.
- Suggested fix: Call forgetEverywhere(c.env, [u.id]) after the upsert, in a try/catch as the ink route does.
- Second reader's note: Real: POST /api/me/profile (me.ts:144-165) upserts display_name with no forgetEverywhere, while ink (me.ts:176), privacy (privacy.ts:26,47,81) and moderation (reports.ts:112) all call it. The gym room caches names in this.names and only re-reads ids it does not have (gym-room.ts:275-279); the cache is cleared on a load from storage (:337) or by forgetNames (:745). The rename is reachable from Settings (settings/AccountPages.tsx:32, screens/Settings.tsx:70). No rename limit or uniqueness check in that handler either.

## be-data-4 (low, effort S)
**A name change never reaches the live map**

- File: `apps/worker/src/routes/me.ts:157`
- What goes wrong: A climber renames themselves in Settings (saveProfile -> POST /api/me/profile). The route updates players.display_name but does not call forgetEverywhere, unlike the ink save (me.ts:176) and the privacy toggle. GymRoom caches names in memory (gym-room.ts:80; fillNames only reads ids it has not seen), so wall standings, territory sides and socket snapshots keep the old name until the room is evicted, which on a busy evening is hours.
- Suggested fix: After the upsert, call forgetEverywhere(c.env, [u.id]) in a try/catch, as the ink route does.
- Second reader's note: me.ts:144-163 upserts display_name and never calls forgetEverywhere, unlike /ink (me.ts:176) and privacy.ts. GymRoom.fillNames (gym-room.ts:274-284) skips ids already cached and withNames prefers the cache, so the room keeps the old name. The rename is reachable from settings/AccountPages.tsx:32. Severity lowered: 'hours' is a guess. The cache lives only while the room stays in memory; on the next load refreshSavedNames (gym-room.ts:335-340) clears and re-reads. On a small pilot gym the room goes idle often, so it is more likely minutes; D1-backed lists show the new name at once.

## api-contract-10 (low, effort S)
**Dead endpoints, and /api/me pays for a field nobody reads**

- File: `apps/worker/src/routes/me.ts:78`
- What goes wrong: Every /api/me call queries player_grades to fill Me.gradeSeen, which no client reads; its writer POST /api/me/grade/seen (line 108) is never called. Also uncalled: POST /api/reactions (client postReaction in session.ts:116 is an unused export), PUT setter tag-settings (setter/climberView.ts:62), GET setter wall-labels (setter/admin.ts:103), POST setter climbs/:id/style (setter/claims.ts:357), and the GETs for setter staff, colors and days-off (staff.ts:42, colors.ts:19, tasks.ts:156). Ops-only by design: /api/health, /api/admin/sync, media/sweep.
- Suggested fix: Remove them (and the gradeSeen query), or note in STATUS.md that they are parked.
- Second reader's note: apps/worker/src/routes/me.ts:76-81 reads player_grades on every /api/me; gradeSeen appears only in packages/shared/src/api.ts:289 and 'grade/seen' has no caller in apps/web/src. postReaction (session.ts:116) has no importer. The routes exist at the cited lines (me.ts:108, setter/climberView.ts:62, admin.ts:103, claims.ts:357, staff.ts:42, colors.ts:19, tasks.ts:156) and a search of apps/web/src found no caller for tag-settings, wall-labels, climbs/:id/style, or the three GETs (only the POST/PUT/DELETE forms are called). I did not search e2e or tools for callers. Cleanup only; nothing misbehaves.

