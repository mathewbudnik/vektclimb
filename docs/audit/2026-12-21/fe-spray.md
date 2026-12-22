# Spray-wall flows: audit notes (fe-spray), 2026-12-21

Read-only pass over `apps/web/src/spray/` and the spray routes in `apps/web/src/router.tsx` (lines 315-344).
Nothing was run: no dev server, no tests, no browser. Every finding below is from reading code, so each one is
"not verified in a browser".

The live build is map-first (`useSprayGlass()` true), so the glass branches are what ships. The plain branches
(`Frame`, hairline pills, `Sheet`) only show with `?mapfirst=0`; I read them but did not hunt in them.

## What I read

Read in full: SprayWallScreen, PhotoViewer, gesture, usePhotoUrl, useSpray, api, photo, StaffPhotoPanel, HoldEditor,
holdsBackup, useHolds, ProblemSetter, problemSave, problemBackup, useProblems, problemsApi, SprayBack, problemNav,
logQueue, ProblemView, ProblemSheet, ProblemMenu, ProblemBrowser, useBrowse, browseApi, browseSession, ClimbRow, glass,
SpraySheet, OverflowMenu, SprayListPage, useSprayLists, listsApi, ListOrderEditor, SprayGymPages, PastVersions,
PastPhoto, HoldUsePhoto, useReset, resetApi, sessionReset, SprayWallLinks, WallLists, ProblemListActions,
SprayLogPanel, useSocial, socialApi, socialState, YourLogs, SprayComments, AddSprayWallSheet, FootPresets,
holdDetector (core), holdModel.worker, BrowseFilterSheet (plain branch + shell).

Skimmed or not read: the copy files (copy, browseCopy, holdsCopy, listsCopy, problemsCopy, resetCopy, socialCopy),
the pure reducers (holdEdits, problemPick, problemForm, browseFilter, holdOutline, problemMarks, viewer), the
drawing layers (HoldLayer, ProblemLayer, DimWall), HoldUse (first 30 lines), HoldPicker, HoldFilterPicker (grep
only), FilterRows, glassRows, GlassReport, SprayActivity, CrowdGrade, gymPages, leaderboardApi, and every `*.test.*`
file. I did not read the worker side, `design/sheetKit.tsx` or `gympage/SpraySection.tsx` (other readers' areas).

## Flow map

Entry points (outside this folder): the gym sheet/page (`gympage/GymSheetParts.tsx:163`, `gympage/SpraySection.tsx`)
links to `/spray/$wallId` and to the gym pages `/spray/gym/$slug/{climbs,lists,leaderboard}`. Shared links land on
`/spray/list/$listId` and `/spray/problem/$problemId`.

Every screen has the same state ladder: signed out / profile incomplete -> "Sign in" (to `/onboarding`); offline
with nothing cached -> "You're offline" + Try again; 404 -> "isn't available" + Back to the map (or wall);
loading; error + Try again; loaded. That ladder is complete on every route I read.

1. **Wall** `/spray/$wallId` (SprayWallScreen). Published wall with a photo: `GlassWall` = photo fills the
   screen (PhotoViewer, view mode, touch none), glass Back / Filter / + / More over it, and the climbs in a GlassSheet
   (small/half/full). More (GlassMenu): Mark holds (staff, -> /holds), Wall photo (climber: lowers the sheet;
   staff: photo + hold-use heatmap panel in the sheet), Manage wall (staff: foot rules, new photo upload, publish,
   edit name/angle, retire), Past versions (-> /past). Draft or photo-less wall: plain SprayFrame page with the staff
   panel open. Back: router history, else `/`.
2. **Hold editor** `/spray/$wallId/holds` (HoldEditor). Staff only. View/Edit segmented; tap to place (round
   outline, then the on-device model swaps in the shape), drag body/points, Undo/Redo, Smaller/Bigger/Delete/Done,
   one Save. Unsaved work is written to localStorage after each change and offered back ("Restore / Discard").
   Leave guard (router blocker + beforeunload). Removal check before a save that takes holds off. Conflict:
   "Load their holds / Save mine over theirs".
3. **New problem** `/spray/$wallId/new` and **Edit** `/spray/problem/$problemId/edit` (ProblemSetter). Three
   steps held in component state: Holds (tap holds on the photo, role segmented, number switch) -> Details (name,
   grade, foot rule, style, description) -> Check (photo, summary, I sent it, Save as draft / Publish / Save
   changes). Leave guard. Backup to localStorage only when a save is refused with 401. After a save:
   `go('/spray/problem/<id>')`.
4. **Problem** `/spray/problem/$problemId?list=` (ProblemView + ProblemSheet). Photo framed on the holds above a
   GlassSheet: header (grade chip, name, More, Close), tiles Log a send / Save / Like, stats, rows that push pages
   inside the sheet (Your logs, Comments, Who sent it, Grade, Other problems on this wall, More by setter). More:
   Add to list, Dim the wall, What the marks mean, Edit, Hide, Benchmark, Delete, Report. Prev/Next over the photo
   walk the list it was opened from (replace navigation). While loading, the list card stands in.
5. **Lists** `/spray/list/$listId` and **Saved** `/spray/$wallId/saved` (SprayListPage). Rows to problems; owner
   or staff: Rename, Change order (Move up/down editor), Delete list, Public switch, Remove per row; Share; "Open in
   problems" (sets the wall list filter and goes to the wall); Report for someone else's list.
6. **Past versions** `/spray/$wallId/past` (list of photos) and **Past photo** `/spray/$wallId/past/$photoId`
   (photo, staff heatmap, ProblemBrowser with `remember=false`). The current photo's id redirects (replace) to the
   wall.
7. **Gym pages** `/spray/gym/$slug/climbs?show=liked|sent|saved|mine`, `/lists`, `/leaderboard` (SprayGymPages).
   One section per published wall; climbs sections page separately; Lists reuses WallLists (new list / gym list /
   circuit / order); Leaderboard has This month / All time.

Cross-cutting: photos are fetched as blobs and kept as object URLs (max 3, LRU, revoked on eviction and at
sign-out). Logs go through an IndexedDB queue when the network fails (flushed from `log/useLogQueue.tsx`). React
Query keys all start with `['spray', ...]` and are cleared at sign-out.

## Findings

Severity: critical / high / medium / low. Kind: defect (fixable with no change to look, motion or flow) or
design-choice (owner decides).

### fe-spray-1 (high, defect) Back from a just-saved problem lands on the setter again
`ProblemSetter.tsx:509` calls `go('/spray/problem/<id>')`, and `go` is `router.navigate({ href })` (lines 797, 804):
a push. History after Publish is wall -> new -> problem. The problem page's Close and Back use
`router.history.back()` (SprayBack.tsx:14), so closing the problem you just published opens a blank "Set a problem"
step 1; one more Back reaches the wall. After an edit the history is problem -> edit -> problem, so Close reopens
the edit form with the saved values, and it takes two more Backs to leave. Every setter hits this on every save.
Fix: navigate with `replace: true` after a successful save (both screens), as Prev/Next already do through
`navigateOptions`.

### fe-spray-2 (medium, defect) Delete and retire leave a dead page one Back away
After a delete the screen pushes the wall: `ProblemSheet.tsx:321` and `ProblemView.tsx:399` (`go(wallHref)`),
`SprayListPage.tsx:162` and `:177` (list delete), `SprayWallScreen.tsx:266` and `:299` (`onRetired={() => go('/')}`).
The deleted thing stays in history. Scenario: wall -> problem -> More -> Delete -> lands on the wall -> Back ->
"This problem isn't available. Back to the map". Same for a deleted list ("missing list") and a retired wall.
Fix: replace the entry (or `history.back()` when the previous entry is the wall).

### fe-spray-3 (medium, defect) A new problem is lost if the app is closed mid-way
The hold editor copies unsaved work to localStorage after every change (`HoldEditor.tsx:229`). The problem
setter only writes a backup when a save comes back 401 (`ProblemSetter.tsx:512`). Scenario: a climber picks 12
holds, types a name and description, switches to the camera or another app, iOS drops the web view (or the tab
reloads): the route reopens at step 1 with nothing. `beforeunload` does not fire in a killed web view. Fix: write
the same `problemBackup` on each change while dirty (debounced), clear it on save or on "Leave".

### fe-spray-4 (medium, defect) The wall list forgets where you were after opening a problem
The wall and the problem are separate routes, so the wall screen unmounts. On Back, filters and search come back
(browseSession) and the loaded pages are still cached, but the sheet reopens at the half stop
(`SprayWallScreen.tsx:238`) scrolled to the top; there is no scroll restoration for the sheet's scroller anywhere
in the app (`grep scrollRestoration` finds nothing). Scenario: pull the sheet to full, Show more twice, open row
45, Close -> list is back at row 1, half height. Same on a past photo and on the gym Climbs page. Fix: keep the
detent and scrollTop in the visit record that already holds the filters, and restore them on mount.

### fe-spray-5 (medium, defect) A comment can post twice after a lost answer
`useSocial.ts:149` says the id is made on the phone so a retry can't double, but the composer never passes one
(`SprayComments.tsx:46` `actions.post(body)`), so each press mints a new id. Scenario: Post on weak signal, the
server stores it, the response is lost, the box shows the error with the text kept, the climber taps Post again
-> two identical comments. Fix: hold the id in a ref in `Composer` and renew it only after a success (as
`NewListForm` and `useAddToList` do).

### fe-spray-6 (medium, defect) Zoomed photo on the Check step cannot be panned up or down
`ProblemSetter.tsx:544` sets `touch="pan-y"` for every view-mode photo (step 3, and step 1 of an edit whose holds
are locked) and never switches to `none` once zoomed. With `touch-action: pan-y` a vertical finger drag belongs to
the page scroller: the page scrolls and the viewer gets `pointercancel`, so the photo only pans sideways. The
problem page and the wall photo already handle this (`ProblemView.tsx:111`, `HoldUsePhoto.tsx:119`:
`touch={zoomed ? 'none' : 'pan-y'}`). Fix: track `zoomed` from `onSettle` here too.

### fe-spray-7 (medium, design-choice) The three setter steps are not history entries
The step lives in `useState` (`ProblemSetter.tsx:420`). Android's hardware Back, the iOS edge swipe and the glass
Back button at step 2 or 3 do not go to the previous step: they try to leave the screen and raise "Leave? Your
problem isn't saved". Going back a step only works with the in-page Back pill at the bottom of the form. Options:
push a history entry (or a search param) per step, or make the header Back step back first.

### fe-spray-8 (low, defect) Step change keeps the old scroll position
Same file: `goStep` (line 529) swaps the step's content inside one scroller
(`ProblemSetter.tsx:782`, `overflow-y-auto`) and never resets `scrollTop`. Step 1 is taller than a phone screen
(photo at 55dvh, role control, switch, hold list, Next at the bottom). Tapping Next opens Details already scrolled
down, with Name above the fold; Back from Check does the same. Fix: scroll the container to the top in `goStep`.

### fe-spray-9 (low, defect) The hold finder never frees its bitmap or canvases
`holdDetector.ts:97` decodes the whole wall photo into an `ImageBitmap` (2,048 px side is about 16 MB) and `stop()`
(line 65) terminates the worker but never calls `close()` on it. Each tap also makes a fresh canvas
(`holdDetector.ts:104`) that is never shrunk; `photo.ts:50-52` notes that iOS keeps a canvas's memory until it is
resized. Scenario: staff mark a few hundred holds on an iPhone in one sitting; canvas memory piles up until
`getContext` returns null, the `!` throws, the catch returns null, and from then on every tap silently keeps the
round outline. Fix: reuse one canvas (or set width/height to 0 after `getImageData`) and close the bitmap in `stop`.

### fe-spray-10 (low, defect) Old pill and old sign-in button on glass screens
In the map-first look, `SprayGymPages.tsx:151` draws each wall's "Show more" with the plain hairline `pill`,
while the same button on the wall page is glass (`ProblemBrowser.tsx`, `btn`). The signed-out button is the old
`vekt-cta` on the gym pages (`SprayGymPages.tsx:44`), list pages (`SprayListPage.tsx:326`), Past versions
(`PastVersions.tsx:52`) and Past photo (`PastPhoto.tsx:84`), and glass on the wall, problem, setter and hold
editor screens. Fix: `sprayTextButton(...)` / `GLASS_TAP` in those five places.

### fe-spray-11 (low, defect) 96 px hole in Manage wall
`FootPresets.tsx:48` ends with `pb-24`, written for when it was the last block above the bottom nav. In Manage
wall it now sits above "For staff" (`SprayWallScreen.tsx:265-266`, `:298-299`), so there is a 96 px blank band
between the foot-rule form and the photo tools. Fix: drop the padding (the sheet and page already pad their end).

### fe-spray-12 (low, defect) A problem backup can come back for a different person
`problemBackup.ts:9` keys the 401 backup by `new:<wallId>` or `edit:<problemId>` only, and sign-out
(`sessionReset.ts`) does not clear `vekt.spray.problem.*` or `vekt.spray.holds.*`. Scenario on a shared phone: A's
session expires while publishing, the form is kept; B signs in and taps + on that wall -> "Your unsaved problem is
back, as you left it" with A's holds, name and description. Fix: put the user id in the key (or clear the keys at
sign-out).

### fe-spray-13 (low, defect) Two different things share the query key ['spray','list',x]
`api.ts:8` `sprayListKey(slug)` (a gym's walls) and `listsApi.ts:21` `listKey(listId)` (one list page) build the
same key shape. A hand-typed `/spray/list/<gym slug>` after visiting that gym reads the cached wall list as a list
page and `SprayListPageView` throws on `page.items`. Real ids never collide, so it is only reachable by a typed
URL, but every list write also invalidates every gym's wall list and the other way round. Fix: rename one prefix
(for example `['spray','walls',slug]`).

### fe-spray-14 (low, defect) Past photo shows no list and no message when the wall read fails
`PastPhoto.tsx:59` renders the problem list only when `useSprayWall(...).data` is there, and that query's error
and offline states are not shown. Scenario: photo history loads, the wall call fails -> title and photo, then
nothing, with no Try again. Fix: show the list's error/offline line (or pass the wall id without waiting for the
wall page; ProblemBrowser only needs `wall.id`).

### fe-spray-15 (low, design-choice) The setter and lists do not use a desktop screen
`ProblemSetter.tsx:783` (and the list, past and gym pages) hold their content in a `max-w-xl` (576 px) column on
the full-screen glass layer. On a 1440 px desktop the hold-picking photo is 576 px wide in the middle of an empty
dark screen, while the wall and problem pages put the photo beside a 432 px sheet. Owner's call whether setting on
desktop should get the wall page's two-pane layout.

### fe-spray-16 (low, design-choice) "Leave?" and other questions are inline strips, not the kit's confirm
The leave guard (`ProblemSetter.tsx:570`, `HoldEditor.tsx:438`), Restore/Discard, Load their holds and the removal
check are an inline strip at the top of the page with two equal glass pills. Destructive questions elsewhere in
spray (delete problem, delete list, retire, undo log) use `GlassConfirm` (two tiles, the destructive one red).
"Leave" discards work but looks the same as "Stay". Owner's call whether these should use the same confirm.

## Checked and found fine

- Double submit: problem save (`makeOnce`), hold save (`savingRef`), list create (stable id in a ref), log taps
  (queue keyed by `clientId`), upload (busy stage disables the pickers).
- Upload failure: 60 s timeout, abort on unmount, every `PhotoError` worded; the original file is never sent.
- Gesture machine: two fingers always pinch and cancel a drag; zoom buttons stop `pointerdown`; wheel is gated on
  scrolling pages; the sheet kit ignores vertical drags on `touch-none` content.
- Hold editor: conflict, offline, restore and removal-check paths all have a way out.
- Stale lists: problem and list writes invalidate browse, lists, saved, problem and counts.
- Object URLs: revoked on LRU eviction and at sign-out; eviction skips pending entries.

## Not shipped (listed once)

`/lab/world` and `/lab/halftone-map` are registered in production (`router.tsx:351-352`, lazy chunks, so they do
not weigh on the first load but are reachable by URL). `/mastery-proto`, `/dna-spike` and `/lab/preview/$name` are
DEV only. Nothing under `spray/` imports from `lab/`.

## Dropped

About six smaller items: `window.innerHeight` read once for the photo backdrop height (stale after a rotation
until the next render), busy guards that are state rather than refs on delete/hide, the publish button staying
busy while "I sent it" flushes, the photo cache (3) refetching full-size photos on each visit to a gym with more
than three walls, list-item Remove with no undo, and the publish panel remounting (losing its status line) when a
first photo turns the draft page into the glass wall.
