# Setter and spray web: final-review fixes

### final-review:fe-setter-21 [important] apps/web/src/setter/GymScreen.tsx
Problem: The belt gate now also waits on `!due.isPending`, and while it waits it falls through to `<OldGymScreen />`. Once the gym read has landed but the due read has not, Silver Street's Map tab draws the whole old map screen (old shell, old map, its reads) and then swaps to the setting day. On main that window only ever showed the old screen's "Loading…", because it ended as soon as gym.data arrived. This is a visible flash on the live landing screen at every cold open (and behind the Settings sheet), and the brief for fe-setter-21 named mounting the old screen before the swap as part of the problem. Read from the code; not seen in a browser.
Fix: On the belt path (BELT && slug === 'sst' && view !== 'list'), return a loading shell while gym or due is pending instead of falling through, e.g. `if (belt && (gym.isPending || due.isPending)) return <SetterShell title=...><Note>Loading…</Note></SetterShell>`; only non-belt cases should reach OldGymScreen.


### final-review:api-contract-5 [important] apps/web/src/setter/day/jobs.ts
Problem: `afterFail` never drops a change on 5xx or 429 and the board says nothing while it retries: `setOffline(true)` is only set for no-connection, and the 3 s poll is off while anything waits. If one change gets a 500 every time (a server bug on that payload), it stays first in line for good. Every later change piles up behind it, shown as done on this phone and never sent; other phones' changes stop arriving; and the queue is restored from localStorage on reload for 12 hours, so reloading does not clear it. Main dropped the change after four tries and showed "That didn't go through. Try again." The brief asked for no try limit, so the retry itself is as specified; the silent, unrecoverable stall is the new risk.
Fix: Keep the unlimited retry for outages but surface it: after a few 5xx tries in a row show a waiting line (as the offline line does) so the setter knows it has not been sent, and give a way out for a change that keeps failing (e.g. after N minutes of 5xx on the same change, drop it through `refused` as before, or let the setter discard it). Add a jobs.test case for it.


### final-review:fe-spray-5 [minor] apps/web/src/spray/SprayComments.tsx
Problem: The comment id is only renewed after a success. If the first Post reached the server but its answer was lost, and the climber edits the text before tapping Post again, the worker finds the same id with a different body and answers 409 `duplicate_id` (worker/src/spray/social.ts replayOf). Every further try reuses the id, so the composer is stuck until the page is left.
Fix: Mint a new id when the text changes after a failed try (keep the id tied to the exact body that was sent), or on a `duplicate_id` answer.


### final-review:fe-spray-1 [minor] apps/web/src/spray/ProblemSetter.tsx
Problem: `replace: true` fixes the new-problem case (wall, problem) but leaves two identical entries next to each other elsewhere: saving an edit gives wall, problem, problem, so the first Back lands on the same problem and looks like it did nothing; deleting a problem or list gives wall, wall (ProblemSheet.tsx:321, ProblemView.tsx:399, SprayListPage.tsx:162/177); retiring a wall gives map, map (SprayWallScreen.tsx). Better than main (dead page or reopened editor) but still one dead Back.
Fix: The brief's alternative for these cases: `router.history.back()` when the app has an earlier entry, else replace with the fallback (the `backTarget` helper in SprayBack.tsx already decides this).


### final-review:fe-setter-1 [minor] apps/web/src/setter/GymScreen.tsx
Problem: Two fixes handle the same case in opposite ways. fe-setter-15 removed do-nothing handlers from wall-page cards (ClimbCard now takes them as optional), but fe-setter-1 added a new do-nothing `open` to the old map's WallCards for a Plastic-run gym, which is still passed to ClimbCard as a live tap area. The audit's second reader says these cards do not draw at Silver Street today, so it is not visible on live.
Fix: Pass `onOpen={g.runByVekt ? () => open(c.id) : undefined}` (and the same for the card's other handlers) as WallScreen now does.


### final-review:native-ready-2 [minor] apps/web/src/setter/live/PushSettings.tsx
Problem: Turning setter push off in the app when no token is stored (push was turned on before this build, or storage was cleared) calls `registerToken()` first. If iOS notification permission has since been revoked or registration times out, it throws, and the setter's row stays on the server, so push still cannot be turned off from that phone. Edge case; the main path (token stored at turn-on) is correct and the worker deletes only this setter's row for that token.
Fix: Out of this track's folders to fix fully (needs a server-side "drop this account's native tokens" option). Record it for the worker track, or catch the registration failure and say plainly that it could not be turned off.
WEB half: catch a failed registration and still ask the server to drop this account's native setter tokens (the worker track adds that option on another branch; code to: the existing off/unsubscribe call with no token plus `all: true`, tolerating an older server).

### D17 (audit finding: api-contract-14: a Plastic send that loses its connection says "Try again")
Lead's call: Say "Check Plastic before sending again" and do not auto-retry.
Why: A blind retry could write to Plastic twice.
Independent reviewer verdict: change. There is no auto-retry to remove: plasticCall is a single fetch, the queries use retry:false, and the server already guards a second press (busy window, find-by-note, live_unfinished). PlasticSendScreen also re-reads the wall's preview after any failure, so the page itself shows what got there. Telling the owner to 'Check Plastic' sends them to another app when the answer is already on this page.
**BUILD THIS (the reviewer's version replaces the lead's call):** A copy change only. For any send failure that isn't a known server code (network TypeError, http_5xx, or a ZodError from parsing PlasticSendResult), show the existing send_stopped line: 'Open this page again to see what got there', or 'The list below was read again; check it before sending again.' Leave 'Try again' for the GET preview.
Build notes (line numbers are from an older tree; locate by symbol): apps/web/src/setter/plastic/apiPlastic.ts refusalText default branch (~line 76): split it so sends use the send_stopped wording. Simplest is a second function, sendFailureText(e), used in PlasticSendScreen.tsx send() catch (~line 64). Unit test: a TypeError and a ZodError both give the 'see what got there' line. No server change.
