# Worker: final-review fixes and small decided rules

### final-review:sec-setter-22 [important] apps/worker/src/setter/colors.ts
Problem: Conflict between sec-setter-22 and sec-setter-1. PUT /gyms/:slug/colors/:id now also runs `UPDATE climbs SET hold_color ...` for every live climb linked through setter_climbs.live_climb_id, and the route checks only requireStaff(admin), not run_by_vekt. Silver Street is run by Plastic today and still has its adopted setter rows (brief sec-setter-1, STATUS line 11), so a head setter correcting a hex there changes the climber map until the next Plastic read puts it back. That is the write sec-setter-1 closed on this branch for the three climb-edit routes. No test covers a color edit at a gym not run in VEKT.
Fix: Keep the setter_colors save as it is and gate only the mirror statement: add `AND EXISTS (SELECT 1 FROM setter_gyms WHERE gym_id = ?4 AND run_by_vekt = 1)` to the `UPDATE climbs` in the batch. Add a test in setter-gym.test.ts that a color edit at a gym not run in VEKT leaves climbs.hold_color alone.


### final-review:be-data-6 [minor] apps/worker/src/routes/log.ts
Problem: The replay repair stamps a recovered climb bounty at the send's logged_at even when that league week has closed. be-data-10 on this branch made the hold-release path use `now` in that case so the XP lands in a week that still counts. The two paths now disagree; a replay arriving after the week rolled pays XP into a closed week.
Fix: Use the same rule as claimReleasedBounties: logged_at when it is in the current league week, else now. Or leave it and note the difference in the comment.


### final-review:sec-setter-4 [minor] apps/worker/src/sync/apply.ts
Problem: When an adopt lands between the per-wall check and that wall's batch, the setter_guard CHECK failure is thrown out of applySync. runSync records it as a failed sync run and rethrows, instead of answering the quiet `run in VEKT` outcome. Nothing is written (the batch rolls back) and sync.test.ts expects the throw, so this is noise in sync_runs and the cron log only.
Fix: Catch the CHECK failure around that batch and return false, as adopt.ts does.


### final-review:be-perf-6 [minor] apps/worker/test/plastic-client.test.ts
Problem: The test named 'gives up on a request Plastic never answers' uses a fetch that answers at once and only asserts that an un-aborted AbortSignal was passed. It would still pass if the timeout were an hour.
Fix: Have the fake fetch wait on the signal and reject on abort under fake timers, then assert the call rejects after 15 s (10 s for the refresh).


### final-review:sec-platform-6 [minor] apps/worker/src/auth.ts
Problem: The staging passcode limiter records every try before checking the passcode, so correct sign-ins also use the 10 per IP per 10 minutes. A scripted run that signs several @vekt.test accounts in from one address (E2E against staging, or testers behind one NAT) can be locked out for 10 minutes.
Fix: Record the attempt only when the passcode is wrong, or count separately and clear the address's rows on a correct one. Owner's call if the current behavior is wanted.
Record only wrong tries.

### D2 (audit finding: sec-routes-3: public league board carries account id and grade for hidden names)
Lead's call: Keep the board public; drop the id and grade for rows whose name is hidden.
Why: Same rule the feed already uses.
Independent reviewer verdict: change. 'Same rule the feed uses' means: null the grade, keep the id. Feed persons keep userId for hidden names, and the public /state already publishes holder.userId for hidden names (gym-room.ts:319). Dropping the id here alone doesn't unlink anything. It also breaks the board: LeagueRowSchema needs userId and grade, which old installed apps parse with a closed schema (api-contract-3); Board.tsx keys rows by userId and finds 'me' by it (model.ts:34, Board.tsx:126,134); myRank on the server uses it; and PersonMenu needs it to report or block a hidden name.
**BUILD THIS (the reviewer's version replaces the lead's call):** Keep the board public and the row shape. For hidden rows other than the viewer's own, send the empty badge `{consistent:null, hardest:null}` instead of the grade, and leave userId. If unlinking ids matters later, do it for /state and the league together.
Build notes (line numbers are from an older tree; locate by symbol): apps/worker/src/routes/league.ts ~line 123: build a hidden set from publicNames (names.get(id) missing → hidden), or use heldIds plus show_name. Set `grade: hidden && id !== user?.id ? {consistent:null, hardest:null} : grades.get(id)!`. Don't touch packages/shared LeagueRowSchema. Check that Board.tsx renders an empty badge cleanly. Divisions are paused for climbers (#144), so this is S and low-urgency. Add a worker test: a hidden-name row has a null badge, and the viewer's own hidden row keeps its grade.

### D3 (audit finding: sec-routes-6, sec-spray-feed-6: three throwaway accounts can hide anything)
Lead's call: Staff posts are never auto-hidden. A report counts toward auto-hide only from an account at least 7 days old or with a logged send. Suspended accounts cannot report.
Why: Stops cheap abuse without removing reporting.
Independent reviewer verdict: change. The direction is right, but 'or with a logged send' is a hole. A throwaway account can log a send in seconds, unverified if location is off. Staff-post exemption and refusing suspended reporters are both sound.
**BUILD THIS (the reviewer's version replaces the lead's call):** Exempt gym_post from auto-hide. Refuse reports from suspended accounts (refuseIfSuspended, as comments.ts does). Count a reporter toward HIDE_AT only if the account is at least 7 days old AND has at least one counts_for_territory send, i.e. a location-verified send. Drop the bare 'or a logged send'. Every report is still stored and goes to the owner's review; only the automatic hold is gated.
Build notes (line numbers are from an older tree; locate by symbol): apps/worker/src/routes/reports.ts. Add `await refuseIfSuspended(c, u.id)` after requirePlayer (~line 127). Extend the existing `targetType !== 'climb'` guard (~line 178) to skip gym_post. Change the distinct-reporter count (~170-176) to `count(DISTINCT r.reporter_id) FROM reports r JOIN players p ON p.id = r.reporter_id WHERE ... AND p.created_at <= ?now-7d AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.reporter_id AND a.counts_for_territory = 1)`. Check that players.created_at is ms, as export.ts reads it. No migration. Tests: three fresh accounts don't hide; three aged, verified accounts do; a staff post is never held; a suspended account gets 403. The finding's separate point (blocked users and private sessions for comment and clip targets) is left out here; mention it, don't build it.

### D4 (audit finding: sec-platform-8: emailed-code limit keyed by email only)
Lead's call: Add a per-IP limit beside it.
Why: Stops locking a known person out.
Independent reviewer verdict: change. A per-IP limit next to the per-email one doesn't stop the lockout: the per-email cap still trips after 10 wrong tries from any IP. That is the attack. A strict per-IP cap would also hurt gym Wi-Fi, where many climbers share one NAT IP. It's latent today, since emailed codes are off on live (auth.ts:66). Note too that the App Review login uses a fixed code, so a global cap per email is still needed against guessing.
**BUILD THIS (the reviewer's version replaces the lead's call):** Key the 10-per-10-min sign-in cap on (email, IP). Add a generous per-IP cap (e.g. 50 per 10 min, gym-NAT safe) and a high global per-email cap (e.g. 30 per 10 min) that still guards the fixed review code. Low priority until emailed codes go live.
Build notes (line numbers are from an older tree; locate by symbol): apps/worker/src/auth.ts OTP_LIMITS/OTP_PATHS (~374-379) and otpRateLimit (~386-407). Add kinds 'sign-in-email-ip' (key `${email}|${ip}`, 10), 'sign-in-ip' (key ip, 50) and keep 'sign-in-email' at ~30. The loop already handles several kinds per path. otp_attempts.kind has no CHECK constraint, so no migration. Update the doc comment. Tests: 10 failures from IP A don't block the same email from IP B; the per-IP cap trips across emails.

### D5 (audit finding: sec-routes-18: missing caps (follows, import preview, crew invites))
Lead's call: Add sensible caps.
Why: No visible change.
Independent reviewer verdict: agree. Invisible to users, cheap, and the follow spam (a 'followed you' inbox item per follow) is real. Crews are paused, so crew-invite work should stay minimal.
Build notes (line numbers are from an older tree; locate by symbol): follows.ts:12-19: make the insert `INSERT OR IGNORE ... SELECT ... WHERE (SELECT count(*) FROM follows WHERE follower_id=? AND created_at > now-1h) < 60`, and answer 429 rate_limited when nothing changed and the row doesn't exist. Check onboarding follow suggestions (feed/suggest.ts) can't hit 60. imports.ts:162-176 preview: count previews per hour (reuse an existing attempts table, or a KV counter if there's no table; a new table needs a remote migration and the owner's yes). log.ts:265-269: fold the 30-per-hour count into the insert statement, as reports.ts does. Crew invite: leave it, or at most note 'new invite code' for when crews return. Don't build a member-removal UI now.

### D14 (audit finding: sec-setter-9: who may put climbs live differs by route)
Lead's call: One rule: any setter at that gym, when the gym is run by VEKT.
Why: "Change anyone's climbs."
Independent reviewer verdict: change. 'Any setter' fits 'change anyone's climbs', and jobs and set publish already work that way (sets.ts:172, strip.ts, jobs). The only admin-gated go-live routes left are publishDay.ts:107 (Publish day) and :178 (publish one held-back climb, holder or head setter). D10 removes both. Two head-setter checks should stay because they aren't about putting new work live. Restoring an old set from Reset plan (resetPlan.ts:197 admin_only) brings back climbs another setter stripped. Set delete (admin.ts:453) has a typed confirm. Taking someone's section ('Free it up', claims.ts:182) is about who sets, not going live. Blanket 'one rule' wording would sweep those in.
**BUILD THIS (the reviewer's version replaces the lead's call):** Scope it to new work going live: if Publish day survives D10, change publishDay.ts:107 to requireStaff(c, gym.id) and drop the role check at :178. Otherwise D14 is satisfied by D10. Leave the resetPlan.ts old-set restore, set delete and 'Free it up' as head setter. Write the rule in docs/plan/setting-day.md: 'Anyone on the crew puts new work up; putting an old set back, deleting a set, and taking someone's section are head setter.'
Build notes (line numbers are from an older tree; locate by symbol): If D10 lands first, this is a docs-only line plus a test asserting that a plain setter can POST /sets/:id/publish and /jobs/:id/publish at a VEKT-run gym (already true; pin it). Otherwise, in publishDay.ts:107 swap 'admin' out, and at :178 remove `&& me.role !== 'admin'` and the holder check, so anyone can publish. Update the publishDay route tests that expect 403 admin_only. Check climberView.ts:62 tag settings (any setter) vs PUT climber-view (admin). That's settings, not going live, so leave it and note why.

### D15 (audit finding: sec-setter-16: head setter can rename the gym and change its time zone)
Lead's call: Owner-only.
Why: Time zone moves week boundaries for every climber.
Independent reviewer verdict: change. Right concern: the time zone moves day boundaries for every climber's streaks and the set dates. But PUT /gyms/:slug/admin/settings (admin.ts:428-440) also writes address and stale_weeks, which are a head setter's business. Making the whole route owner-only would lock head setters out of the rotation default. Nothing else writes gyms.name or timezone (grep: only admin.ts:433), so a field-level gate is complete.
**BUILD THIS (the reviewer's version replaces the lead's call):** Gate by field: the server answers 403 'owner_only' when name or timezone differs from the stored value and the caller isn't an owner. Address and staleWeeks stay head-setter. The web shows name and time zone read-only (plain text rows) for non-owners.
Build notes (line numbers are from an older tree; locate by symbol): apps/worker/src/setter/admin.ts:428: read current via readSettings, compare s.name/s.timezone. If either changed and !ownerEmails(c.env).has(email) (or try requireOwner and catch), fail 403 'owner_only'. Add `owner: boolean` to the GET /admin/settings answer: AdminGymSettingsSchema in packages/shared, with readSettings taking the flag. Keep it optional in the schema so older builds parse. Web apps/web/src/setter/admin/GymSettingsScreen.tsx: when !owner render name and timezone as text, not inputs, and drop the zoneMoved warning for them. Tests: head setter can change staleWeeks/address; head setter changing timezone → 403; owner → 200.

For D15 build the SERVER half only (403 owner_only when name or timezone changes and caller is not an owner). For D14: Publish day's web entry is being removed by another track; make the server rule as the reviewer says and keep the route.
