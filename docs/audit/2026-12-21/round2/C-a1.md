# Climber web: final-review fixes, stuck gym page, short after-log line

### final-review:fe-climber-4 [important] apps/web/src/screens/Map.tsx
Problem: Cross-fix effect of the queued-sends tick (fe-climber-4) with the log queue's refresh order. A send logged online from the climb sheet's Log tile has no local tick in the map's own controller, so the map mark now depends on queuedSent. Order in log/useLogQueue.tsx: after enqueue, refresh() puts the climb in queuedSent (mark ticks); sync() flushes, fires the SENT_KEY invalidation without awaiting it, then awaits refresh(), which drops the climb from queuedSent (mark unticks); the mark ticks again only when GET /api/me/sent returns. Before this branch the mark changed once (unticked to ticked). Now it goes tick, untick, tick, and on slow gym wifi the untick lasts a full round trip, which reads as a lost send on the map behind a half-height sheet. Derived from the code order; not observed in a browser.
Fix: Keep a climb that leaves the queue counted as sent until the sent list has refetched. Smallest options: (a) in Map.tsx, remember ids that were in queuedSent for this gym and keep them in sentOrQueued until sent.dataUpdatedAt next advances; or (b) in useLogQueue's sync(), update the counts at once but update queuedSent only after the SENT_KEY invalidation promise settles. Do not await the refetch on the path that returns the LOG outcome.


### final-review:fe-climber-21 [minor] apps/web/src/mapfirst/sheets/SettingsSheet.tsx
Problem: App only (bearer token). native/shim.ts:72 clears the stored token after any answered POST /api/auth/sign-out, whatever the status. On a 5xx, post() throws, the new catch shows 'Couldn't sign out. Try again.' and skips refresh(), so the phone has no token while the app still shows the player as signed in until /api/me next refetches (focus or 30 s). In the browser the cookie survives a 5xx, so the message is right there. A network failure is fine on both (the shim throws before clearing).
Fix: In the catch, still await refresh(); if me comes back null, call onSignedOut() instead of showing the failure line.


### final-review:fe-climber-2 [minor] apps/web/src/session.ts
Problem: onPlayer() runs inside the /api/me queryFn, before me.data changes. resetQueries refetches every active, still-enabled query (sent, inbox, profile, reports, crew and so on), so each sign-out, deletion or expiry sends a burst of requests that all answer 401, and those without retry:false retry three more times. No wrong data is shown (the queries are then disabled and are reset again on the next sign-in), but it is wasted traffic on gym signal and noise in the worker log. It also resets on every sign-in from signed out, not only on a change of player.
Fix: On a change to null use removeQueries for inactive queries and reset without refetch (or defer the reset until the me result has landed, e.g. queueMicrotask after return), so nothing refetches while the observers still think someone is signed in.


### final-review:fe-climber-15 [minor] apps/web/src/screens/Onboarding.tsx
Problem: Close with replace turns the history [map, onboarding] into [map, map]: Back no longer returns to onboarding, but the first Back press (Android hardware Back too) now does nothing visible before the second one leaves.
Fix: When there is an entry behind, go back to it (router.history.back()) instead of replacing; keep replace for a direct load.


### final-review:native-ready-23 [minor] apps/web/src/native/social.ts
Problem: The retry also fires when the first POST reached the server and only its answer was lost. The code is then exchanged a second time. The worker handles a failed exchange safely (204, no overwrite of the stored token), but the comment's claim that a reused code is a no-op at Apple is unverified: OAuth servers may revoke tokens issued from a code that is replayed, which would undo what the retry is for.
Fix: Check Apple's behavior on a reused authorization code before relying on this; if it revokes, retry only when fetch itself threw before any answer could have been sent (not on timeouts).
Make it conservative: retry only when fetch itself threw before any answer; never on a timeout.

### final-review:apps/web/src/map/hold/useMapLog.ts [minor] apps/web/src/map/hold/useMapLog.ts
Problem: The doc comment that explains confirm() sits above forgetLocal(), which then has its own second comment; confirm() is left without one.
Fix: Move the three-line comment down to confirm().


### vis-2 (on-screen sweep): the gym page stays on "Loading the gym page" forever when the API is down or the gym read fails.
Find the screen that shows that text; when the gym query is in error, show the kit's error row with "Try again" (the pattern other screens use) instead of the loading line. Test it.

### D27 (audit finding: vis-5: after a quick log the bar grows into a seven-line paragraph)
Lead's call: One line: "Saved. No territory: location not confirmed", with the detail one tap away.
Why: The map should stay clear.
Independent reviewer verdict: change. The short line is right, but it covers only one of six reasons, and 'detail one tap away' has nowhere to go. dockWords (map/hold/LogDock.tsx:46-50) joins bar.line and bar.notice, and notice is the first entry of notices() (map/WallSheet.tsx:389-420). All of those are full sentences: unverified, stale, outside-hours, held, bad-day, new-set. Tapping the dock opens the climb sheet, which does not show the reason. 'Saved.' also repeats the title, which already says 'Sent V2 · +10 XP'.
**BUILD THIS (the reviewer's version replaces the lead's call):** Give each notice a short dock form and use it in dockWords: unverified 'No territory · location not confirmed', stale 'No territory · earlier day', outside-hours 'No territory · gym closed', held 'Territory in 24 h'. Truncate the sub to one line. Drop the 'one tap away' part, since the location fix is a Settings matter and not a dock matter. The dock tap keeps opening the climb.
Build notes (line numbers are from an older tree; locate by symbol): map/WallSheet.tsx notices(): add a `short` field next to `text`. Leave `text` untouched for the old WallSheet. map/hold/useMapLog.ts:136 should pick `short` for the map-first bar. In LogDock dockWords, the saved branch should prefer short and keep the 'needs N sends' trim. Make sure the sub is a single truncating line in dockFaces. Extend LogDock's dockWords tests.

### D28 (audit finding: api-contract-3: an old installed app cannot be told it is too old)
Lead's call: Make the app tolerate values it does not know (treat an unreadable success on logging as saved). An "Update the app" screen can wait.
Why: Removes the real risk without a new screen.
Independent reviewer verdict: change. 'Treat an unreadable success on logging as saved' is a data-loss trap. A 200 that isn't the API's JSON (captive-portal Wi-Fi at the gym, the SPA fallback page) or one that carries rejected: rate_limited would drop queued sends for good. It also only protects builds shipped after the change. Old installs keep the closed parse.
**BUILD THIS (the reviewer's version replaces the lead's call):** In postLog, safeParse with LogResponseSchema. On failure, fall back to a loose schema: accepted[].clientId and rejected[].{clientId, reason: string}, with everything else passthrough. Treat it as saved only if that loose parse succeeds and the response is application/json. Keep rate_limited and unknown reasons queued; drop other rejected ids as now. Add a server-side rule for the long term: never add a value to an existing response enum. Add a new optional field instead.
Build notes (line numbers are from an older tree; locate by symbol): apps/web/src/log/useLogQueue.tsx:29-39 postLog. log/queue.ts:141-153 removes based on accepted, rejected and dropped, so the fallback must produce a FlushResult with only the ids it could read (no xp, takes or walls). The UI must cope: XP shows nothing. A non-JSON or JSON-less 2xx still throws, so the send stays queued. Put the enum rule in a short comment above LogResponseSchema in packages/shared/src/api.ts. Tests: an unknown kind or reason in a 200 is removed from the queue; an HTML 200 stays; a rate_limited rejection stays.

### final-review:api-contract-4 [minor] apps/web/src/log/tryQueue.ts
Problem: Tries carry no client id (the file's own header says a lost answer can count twice). The new 15 s abort turns a slow but successful POST on stalled wifi into a kept row that is replayed, so a try is double counted more often than before. Sends are safe (clientId).
Fix: Accept and record it, or have the worker dedupe a try on (user, climb, at); the worker is outside this track.
WEB half: send a client id with each queued try (crypto.randomUUID at enqueue, kept across retries). Read apps/worker/src for the tries route on this branch and use the field name it accepts; if it accepts none yet, send `clientId`.
