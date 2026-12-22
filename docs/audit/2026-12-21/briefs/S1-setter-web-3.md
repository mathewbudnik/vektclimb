# Fix brief S1-setter-web-3

9 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## native-ready-2 (high, effort S)
**A setter cannot turn setter push off in the iPhone app**

- File: `apps/web/src/setter/live/PushSettings.tsx:96`
- What goes wrong: In the app `here` is 'native', so Turn off posts `{}`. apps/worker/src/setter/notices.ts:100-106 deletes only when the body has an endpoint or a token, so no row is deleted, devices stays above zero, line 75 keeps the button reading 'Turn off on this device', and notices keep arriving. The client never keeps the APNs token it registered (lines 37-48). Not verified on a phone; needs APNs secrets on the server to show.
- Suggested fix: Keep the registered token on the device (as native/push.ts does) and send `{ token }` on turn-off; also remove the two listeners after registration.
- Second reader's note: PushSettings.tsx:92 sets here='native' after turn-on and line 96 posts {} when here is 'native' (and also {} when the sheet is reopened, because here starts null on native and is never restored, line 67). notices.ts:100-106 deletes only when endpoint or token is present, so the row stays, settingsOf returns devices>0, and line 75 keeps on=true on native. The token from turnOnNative (lines 37-47) is never stored, and its two listeners are never removed. Delivery itself needs APNs secrets, but the stuck button and the undeletable row follow from the code alone.

## fe-setter-9 (medium, effort S)
**The setting day throws changes away when the sign-in has run out**

- File: `apps/web/src/setter/day/jobs.ts:151`
- What goes wrong: Bites once a gym is VEKT-run. Only no-connection and 5xx are retried. A 401 or 429 falls to :159, which drops the change (and, for a new strip, everything built on it) with 'That didn't go through. Try again.' A setter whose session expired strips eight climbs and sets three grades; each tap undoes itself with the same line and nothing sends them to sign in. live/offlineQueue.ts:101 treats the same answers as keep waiting.
- Suggested fix: On 401 keep the queue and re-read KEYS.me so the shell shows sign-in; on 429 wait and retry.
- Second reader's note: In useJobs.run only isNoConnection and 5xx (up to 4 tries) are retried (day/jobs.ts:151). `call` throws SetterError(401) or (429) (api.ts:62), which falls to :156-160: the change is dropped, plus everything built on a refused 'new', and DayBoard.refused shows 'That didn't go through. Try again.' (DayBoard.tsx:141). Nothing re-reads KEYS.me, so the shell's redirect to sign-in (SetterShell.tsx:284) does not fire until something else refetches /me. live/offlineQueue.ts:101 treats the same statuses as keep-waiting. Session length was not checked, so how often a setter hits an expired sign-in mid-day is unknown; the handling gap is real.

## api-contract-5 (medium, effort S)
**Setter day queue drops a waiting change after about 10 s of server errors, or on an ended sign-in**

- File: `apps/web/src/setter/day/jobs.ts:151`
- What goes wrong: A setter has six boulder edits waiting and the worker answers 500 for 10 seconds (deploy or D1 blip): after four tries 2.5 s apart the first change is dropped with everything built on it (line 159), the phone's saved copy is rewritten without it, and the board says 'That didn't go through. Try again.' A 401 (signed out in another tab, session revoked) drops each change at once. The sibling setter queue keeps waiting on 5xx and 401 (live/offlineQueue.ts:101).
- Suggested fix: Keep the change on 5xx with back-off and no try limit; on 401 stop the loop, keep the list and resume after sign-in.
- Second reader's note: setter/day/jobs.ts:151: a 5xx is retried only while ++tries < 4, with 2.5 s between tries, so the fourth 5xx in a row (about 7.5 s after the first) drops the change at line 159, rewrites the phone's saved copy (drop -> keep, lines 121-124) and calls onRefused. A 401 is a SetterError below 500, so it is dropped on the first try, and each later change in the queue goes the same way. Correction: the 'everything built on it' drop only applies when the failed change is a 'new'; other queued changes each burn their own four tries. The sibling queue keeps 5xx, 429 and 401 waiting (setter/live/offlineQueue.ts:101).

## fe-setter-8 (medium, effort S)
**Two queued saves on one climb can report a false 'Someone changed it'**

- File: `apps/web/src/setter/live/offlineQueue.ts:123`
- What goes wrong: Bites once a gym is VEKT-run. replay keeps the version an earlier save left only in memory (:111, :119). Offline, a setter presses Done on a climb and then changes its status. Signal comes back briefly: the first is sent, the loop breaks on the second (:123), or the tab closes. On the next replay the second still carries the old version, is refused 409, the already-landed check (:128-137) does not match, and the bar says 'Couldn't send: Status: Complete on green V3. Someone changed it.' Nobody did.
- Suggested fix: After each sent save, write the new version into the later waiting saves for that climb in the store, not only in the map.
- Second reader's note: replay keeps the new version only in the in-memory `versions` map (offlineQueue.ts:111, :119). The stored body is rewritten with it only on the isPassing branch (:124-126); on no-connection the loop breaks (:123) and the later save keeps the version it was queued with (withWaiting leaves the version as read, :160). On the next replay the map is empty, the save goes out with the old version, the server answers 409 stale (climbs.ts:281), the already-landed check (:129-137) fails because the climb does not yet read as this save, and the item is marked failed. The trigger (signal dropping between two sends for one climb, or the tab closing) is ordinary at a wall with patchy signal, and the result is a lost save with a wrong reason.

## api-contract-6 (low, effort S)
**A day change that succeeded but whose answer cannot be parsed is reported as refused**

- File: `apps/web/src/setter/day/jobs.ts:136`
- What goes wrong: JobsReadSchema.parse(await send(...)) sits inside the try. On version skew or an unexpected value the server has applied the change, the ZodError is not a SetterError, so the change is dropped and onRefused fires with an empty code: the setter is told the press did not take when it did.
- Suggested fix: Parse outside the send's try, or on a parse failure refetch and drop the change without calling onRefused.
- Second reader's note: setter/day/jobs.ts:136 parses the answer inside the try. isNoConnection (setter/live/offlineQueue.ts:80) is true only for a TypeError or navigator.onLine false, so a ZodError goes to the drop branch: console.error, drop, refetch, onRefused with code '' (lines 157-162), which DayBoard.tsx:141 shows as 'That didn't go through. Try again.' although the server applied it. call() returning null for a 2xx with no JSON body (setter/api.ts:65-67) hits the same path. On the web the schema and server ship together, so this needs version skew (the native app) or an unexpected stored value.

## style-18 (low, effort M)
**14 px text is off the type scale, mostly on the setter side**

- File: `apps/web/src/setter/fields.tsx:34`
- What goes wrong: text-[14px] is used 83 times (setter 45, including every setter chip at fields.tsx:34 and the day board notes; log 8; map 6). The scale is 12 caption, 13 label, 15 rows, 16 body, 17. Also text-[12.5px] 10 times in map/, text-[10px] 7 and text-[11px] 7 in setter. Only 107 uses of the .type-* classes against 2,500+ raw text-[Npx].
- Suggested fix: Move 14 px to 13 or 15 by role; adopt .type-label/.type-caption where they fit.
- Second reader's note: Direction is right, counts are off. Outside lab and tests I count text-[14px] on 108 lines (claimed 83), text-[12.5px] 10, text-[10px] 8, text-[11px] 23 (claimed 7), .type-* classes 119 (claimed 107), and raw text-[Npx] on about 1,935 lines (claimed 2,500+). setter/fields.tsx:34 (every setter chip) is 14 px, which is not on the written scale (12/13/15/16/17). No user-visible failure; low.

## fe-setter-7 (low, effort S)
**Offline saves have no owner and survive sign-out**

- File: `apps/web/src/setter/live/offlineQueue.ts:11`
- What goes wrong: Bites once a gym is VEKT-run. QueuedSave stores no user, sign-out (SetterShell.tsx:74-82) does not clear the queue, and a 401 keeps a save waiting (:101). On a shared gym phone setter A marks three climbs Done with no signal and signs out; setter B signs in and the saves go out in B's session. A head setter's session lands them (the holder is told B changed their climb); a setter's session gets 'Couldn't send' rows for climbs B never touched. The setting day's own queue does check who made it (day/jobs.ts:102).
- Suggested fix: Store the setter's email with each save and replay only that setter's.
- Second reader's note: QueuedSave (offlineQueue.ts:11-26) has no user field, the store is one IndexedDB database per browser (:43), useSignOut (SetterShell.tsx:74-82) only invalidates queries, and isPassing (:101) keeps a save waiting through a 401, so a save queued by one setter is replayed in the next sign-in. The setting day's queue does check the owner (day/jobs.ts:102). Server side, a save on a current set lands for any staff member (climbs.ts:216), and on a claimed pending climb a non-admin gets 403 and a 'Couldn't send' row. Severity lowered: it needs a shared phone, no signal, and a sign-out before the signal returns, and what lands is still the change the first setter made.

## fe-setter-20 (low, effort S)
**A queued tag tap the server skipped counts as sent**

- File: `apps/web/src/setter/live/offlineQueue.ts:118`
- What goes wrong: Any 200 deletes the queued save. POST /climbs/tag answers 200 with the climb in skipped (not yours, or changed meanwhile). Online, tag mode shows a line for that (zone/tagMode.ts:99); on replay nothing is said and the tag is not there.
- Suggested fix: On replay of a /climbs/tag save, treat a skipped id as failed and show it in the bar.
- Second reader's note: Tag taps go through sendOrQueue (zone/tagMode.ts:71-72), so they can be queued. On replay any resolved call deletes the item and counts it sent (offlineQueue.ts:117-120); POST /climbs/tag answers 200 with the climb under skipped for not_found, not_yours or stale (climbs.ts:138-146, :186-188). Online the same answer shows a notice (tagMode.ts:99). So a skipped queued tag vanishes silently.

## hygiene-15 (low, effort S)
**Constants and helpers duplicated between web and worker**

- File: `apps/web/src/setter/plastic/PlasticSendScreen.tsx:19`
- What goes wrong: Kept in step by hand: Plastic send limits NEW_SET_MAX 36 and LIVE_MAX 10 (web here, server at apps/worker/src/plastic/write.ts:102,108); HIDDEN_NAME and HIDDEN_CREW (web safety/useNameFor.ts:10-11, worker names.ts:5-6); WALL_HEIGHT 40 in three web files and worker routes/gym.ts:21; MAX_COUNT_IDS (web beta/useBeta.ts:14, worker routes/beta.ts:16); identical joinNames (web setter/wallList.ts:51, worker push/compose.ts:20); shiftDay, monthOf and seven copies of round1. Change the server's limit and the screen still words the old number; the server still refuses correctly.
- Suggested fix: Move the shared values and the three or four pure helpers into packages/shared and import them on both sides.
- Second reader's note: Spot-checked: LIVE_MAX 10 / NEW_SET_MAX 36 in PlasticSendScreen.tsx:19-20 and worker plastic/write.ts:102,108; HIDDEN_NAME / HIDDEN_CREW in web safety/useNameFor.ts:10-11 and worker names.ts:5-6; MAX_COUNT_IDS = 100 in web beta/useBeta.ts:14 and worker routes/beta.ts:16. Values match today and the server enforces its own, so the only failure is stale wording after a future change. Did not check WALL_HEIGHT, joinNames, shiftDay, monthOf or round1.

