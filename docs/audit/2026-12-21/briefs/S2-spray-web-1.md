# Fix brief S2-spray-web-1

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## fe-spray-1 (high, effort S)
**Back from a just-saved problem lands on the setter again**

- File: `apps/web/src/spray/ProblemSetter.tsx:509`
- What goes wrong: After Publish, Save as draft or Save changes the screen pushes /spray/problem/<id> (go = router.navigate({href}), lines 797 and 804). History is wall -> new -> problem, and the problem's Close/Back use router.history.back(). Closing the problem you just published opens a blank 'Set a problem' step 1; after an edit it reopens the edit form and takes two more Backs to leave. Every setter hits it on every save.
- Suggested fix: Navigate with replace: true after a successful save in both ProblemNewScreen and ProblemEditScreen (pass an opts arg through go, as ProblemViewScreen does with navigateOptions).
- Second reader's note: ProblemSetter.tsx:797 and :804 define go as router.navigate({href}) with no replace, and submit() at :509 calls go('/spray/problem/<id>') after a save. savedRef is set first, so the leave guard lets it through. The problem's Back and Close go through useSprayLeave (SprayBack.tsx:11-17), which calls router.history.back() when the app has an earlier entry. So new: wall -> new -> problem, and Back reopens a blank /spray/<wall>/new. Edit is entered with a push (ProblemSheet.tsx:284), so the stack is wall -> problem -> edit -> problem and Back reopens the clean edit form. No redirect or replace exists in router.tsx:315-333.

## fe-spray-3 (medium, effort M)
**A new problem is lost if the app is closed mid-way**

- File: `apps/web/src/spray/ProblemSetter.tsx:512`
- What goes wrong: The setter writes its localStorage backup only when a save returns 401. A climber picks holds, types a name and description, switches apps and iOS drops the web view (or the tab reloads): the route reopens empty at step 1. The hold editor already backs up after every change (HoldEditor.tsx:229).
- Suggested fix: Write problemBackup (debounced) on each change while dirty; clear it on a successful save and when the person chooses Leave. Reuse the existing 'Your unsaved problem is back' line.
- Second reader's note: The only writeBackup call in ProblemSetter.tsx is inside the catch at :512, behind status === 401. The effect at :444-446 only clears a restored backup. useLeaveGuard's enableBeforeUnload (:789) only raises the browser prompt on a reload; it saves nothing and does not fire when iOS drops a backgrounded web view. HoldEditor.tsx:226-230 does write on every change while dirty, so the two screens differ as described.

## fe-spray-2 (medium, effort S)
**Delete and retire leave a dead page one Back away**

- File: `apps/web/src/spray/ProblemSheet.tsx:321`
- What goes wrong: wall -> problem -> More -> Delete pushes the wall (also ProblemView.tsx:399); Back then shows 'This problem isn't available. Back to the map'. Same after deleting a list (SprayListPage.tsx:162, 177: Back shows the missing-list page) and retiring a wall (SprayWallScreen.tsx:266, 299: Back shows 'This spray wall isn't available').
- Suggested fix: Replace the history entry instead of pushing after delete/retire (or history.back() when the app has an earlier entry, else replace with the fallback).
- Second reader's note: All three push. Problem delete: ProblemSheet.tsx:321 and ProblemView.tsx:397-399 call go(wallHref), and go is a plain push (navigateOptions gives replace:false with no opts). List delete: SprayListPage.tsx:162 and :177 with go = router.navigate({href}) at :377/:386. Wall retire: SprayWallScreen.tsx:266 and :299 use onRetired={() => go('/')} with go at :440. The deleted entry stays one Back away, and the read then answers null (api.ts comment: a retired wall and an unknown id answer the same), which renders the 'isn't available' page. Only staff or the owner do this, and nothing is lost, so medium is the ceiling.

## fe-spray-5 (medium, effort S)
**A comment can post twice after a lost answer**

- File: `apps/web/src/spray/SprayComments.tsx:46`
- What goes wrong: Composer calls actions.post(body) with no id, so useSocial.ts:149 mints a new UUID on every press. On weak signal the server stores the comment, the response is lost, the error shows with the text kept, the climber taps Post again -> two identical comments.
- Suggested fix: Hold the comment id in a ref in Composer, pass it to actions.post, and renew it only after a success (as NewListForm and useAddToList do).
- Second reader's note: SprayComments.tsx:46 calls actions.post(body) with no id, and useSocial.ts:149 defaults id to crypto.randomUUID() per call. The catch keeps the text and clears busy, so a second tap sends a new id. The server (apps/worker/src/spray/social.ts:632-652) only replays on the same id. refuseText (:581-585) checks suspension, the word filter and links; actGate (:95-98) is an hourly count. Neither refuses an identical body, so the second post is stored. The comment in useSocial.ts:146 says a retry can't double, which the composer defeats.

## style-7 (medium, effort M)
**Errors are red on the setter side and uncolored on climber and spray**

- File: `apps/web/src/spray/SprayLogPanel.tsx:223`
- What goes wrong: DESIGN: red is for rivals and errors. Setter uses text-ink-vermilion-text on 96 lines. Spray has 58 role=alert paragraphs with no color class (SprayLogPanel.tsx:223, ProblemSheet.tsx:356, SprayListPage.tsx:145...). Climber sheets: settings/rows.tsx:21 (alert is 'font-medium text-fg'), you/ProfilePage.tsx:471 (muted), legal/Legal.tsx:109 (plain). A failed save on a spray list reads like an ordinary note.
- Suggested fix: One shared error-text class (text-ink-vermilion-text) used by setter, spray and the climber sheets.
- Second reader's note: Verified: spray has 63 role="alert" lines outside tests and none carries a red class (e.g. SprayLogPanel.tsx:223, ProblemSheet.tsx:356, SprayListPage.tsx:145 are plain text-[15px]). settings/rows.tsx:21 alert is 'font-medium text-fg', you/ProfilePage.tsx:471 is MUTED grey, legal/Legal.tsx:109 is plain. The setter side uses text-ink-vermilion-text on 98 lines. DESIGN.md Core look: 'Red --red is for rivals and errors.' Note the fix should use --ink-vermilion-text (6.04:1 on the sheet), not --red.

## fe-spray-11 (low, effort S)
**96 px blank band in Manage wall**

- File: `apps/web/src/spray/FootPresets.tsx:48`
- What goes wrong: FootPresets ends with pb-24 from when it was the last block above the bottom nav. In Manage wall it now sits above 'For staff' (SprayWallScreen.tsx:265-266, 298-299), leaving a 96 px gap between the foot-rule form and the photo tools.
- Suggested fix: Remove pb-24 (the sheet and page already pad their end).
- Second reader's note: FootPresets.tsx:48 ends its only section with pb-24. In both wall layouts it is directly followed by StaffPhotoPanel inside the manage block (SprayWallScreen.tsx:265-266 and :298-299). Staff only.

## fe-spray-14 (low, effort S)
**Past photo shows no list and no message when the wall read fails**

- File: `apps/web/src/spray/PastPhoto.tsx:59`
- What goes wrong: The problem list renders only when useSprayWall().data exists and that query's error/offline states are not shown. If the photo history loads but the wall call fails, the page shows the title and photo and then nothing, with no Try again.
- Suggested fix: Render ProblemBrowser with just the wall id (it only needs wall.id), or show an error line with a retry when the wall query fails.
- Second reader's note: In PastPhoto.tsx, Loaded takes useSprayWall(wallId, true).data only (:35) and renders the list as {page && <ProblemBrowser ...>} (:59-61). The query's pending, error and null states are never read, so a failed wall read leaves the title and photo with nothing under them and no retry. The outer view only handles usePhotoHistory's states.

## fe-spray-6 (low, effort S)
**Zoomed photo on the setter's Check step cannot be panned vertically**

- File: `apps/web/src/spray/ProblemSetter.tsx:544`
- What goes wrong: View-mode photos in the setter (step 3, and step 1 of an edit with locked holds) always get touch='pan-y'. Zoom in, drag a finger up or down: the page scrolls and the viewer gets pointercancel, so the photo only pans sideways. ProblemView.tsx:111 and HoldUsePhoto.tsx:119 already switch to 'none' once zoomed.
- Suggested fix: Track zoomed from onSettle and use touch={mode === 'edit' || zoomed ? 'none' : 'pan-y'}.
- Second reader's note: ProblemSetter.tsx:544 sets touch to 'pan-y' for every view-mode photo, and its onSettle (:550) keeps only k and drops zoomed. PhotoViewer.tsx:243 turns that into the touch-pan-y class, so the browser owns vertical drags whatever the zoom. ProblemView.tsx:108 switches to 'none' once zoomed for exactly this reason. That the vertical drag scrolls the page and cancels the pointer follows from touch-action, but seeing it needs a phone. Lowered to low: it only affects the read-only photo on the Check step and on locked-hold edits, and sideways pan and the zoom buttons still work.

## fe-spray-8 (low, effort S)
**Changing step keeps the old scroll position**

- File: `apps/web/src/spray/ProblemSetter.tsx:529`
- What goes wrong: Steps swap inside one scroller (line 782) and goStep never resets scrollTop. Step 1 is taller than a phone; tapping Next at its foot opens Details already scrolled down with the Name field above the fold. Back from Check does the same.
- Suggested fix: Scroll the screen's scroll container to the top in goStep.
- Second reader's note: The steps swap inside one scroller (ProblemSetter.tsx:782, absolute inset-0 overflow-y-auto) and goStep (:529-532) only clears the error and sets the step. The file has no autoFocus, focus(), scrollIntoView or scrollTo that would bring the Name field up. Next sits under a 55dvh photo, the role picker, the switch and the hold picker, so step 1 is scrolled at that point. How far down the next step opens depends on its height, so the exact amount needs a phone.

## fe-spray-10 (low, effort S)
**Old pill and old sign-in button on glass spray screens**

- File: `apps/web/src/spray/SprayGymPages.tsx:151`
- What goes wrong: On the live (map-first) build the gym Climbs page draws 'Show more' with the plain hairline pill while the wall page's is glass. The signed-out button is the old vekt-cta on gym pages (SprayGymPages.tsx:44), list pages (SprayListPage.tsx:326), Past versions (PastVersions.tsx:52) and Past photo (PastPhoto.tsx:84), but glass on the wall, problem, setter and hold editor.
- Suggested fix: Use sprayTextButton(...) / GLASS_TAP in those five places.
- Second reader's note: SprayGymPages.tsx:151 uses the plain pill from design/pill.ts (a hairline border) whether or not glass is on, while ProblemBrowser.tsx:101 uses GLASS_TAP for the same Show more button. The signed-out buttons at SprayGymPages.tsx:44, SprayListPage.tsx:326, PastVersions.tsx:52 and PastPhoto.tsx:84 pass 'vekt-cta' straight to the link, where ProblemSetter.tsx:728 wraps it in sprayTextButton (glass.tsx:55-59). The sign-in buttons are only seen signed out or with an unfinished profile; Show more on the gym Climbs page is seen by everyone.

