# Fix brief S2-spray-web-2

5 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## motion-3 (medium, effort M)
**Every spray pop-up sheet vanishes with no close animation and its scrim pops on and off**

- File: `apps/web/src/spray/SpraySheet.tsx:67`
- What goes wrong: On a spray wall, open Log, Grade, Filter, Report, a delete question or Add a spray wall, then close it (Close, scrim, Escape, or drag it down to the small height). GlassModal renders GlassSheet and a bg-black/35 scrim with no AnimatePresence, and callers mount it as `{x && <SpraySheet>}`, so it springs up but is removed in one frame on close; dragged down, it disappears part way. Every other sheet slides away on the spring that opened it (DESIGN.md:84).
- Suggested fix: Put AnimatePresence round the modal inside SpraySheet (keep the wrapper mounted and pass an open flag, or a small presence wrapper at the call sites) and fade the scrim with the sheet.
- Second reader's note: spray/SpraySheet.tsx:62-87 renders the scrim div and GlassSheet with no AnimatePresence, and every call site mounts it conditionally with no presence wrapper (SprayLogPanel.tsx:337-345, SprayComments.tsx:260-278 sits after the AnimatePresence that wraps only the menu, YourLogs.tsx:194, ProblemMenu.tsx:65-70, BrowseFilterSheet.tsx:94-115, AddSprayWallSheet.tsx:140, SprayListPage.tsx:296, gympage/GymPage.tsx:118). Outside AnimatePresence usePresence returns present with no safeToRemove, so GlassSheet springs up on mount and is removed in one frame on close; the scrim is a plain div at bg-black/35 with no fade either way. useSprayGlass is on in the live build (mapFirstOn). The spray-wall and problem sheets themselves are not affected.

## fe-spray-4 (medium, effort M)
**Wall list forgets sheet height and scroll after opening a problem**

- File: `apps/web/src/spray/SprayWallScreen.tsx:238`
- What goes wrong: Pull the wall sheet to full, Show more twice, open row 45, Close. The wall screen was unmounted (separate route), so it reopens at the half stop scrolled to row 1; only filters and search are restored (browseSession). No scroll restoration exists for the sheet's scroller. Same on a past photo and the gym Climbs page.
- Suggested fix: Keep detent and the sheet body's scrollTop in the visit record that already stores the filters, and restore both on mount once the cached pages have rendered.
- Second reader's note: SprayWallScreen.tsx:238 starts every mount at useState<Detent>('half'). The visit record in browseSession.ts:6 holds only state, setterName and photoId. The wall and the problem are separate routes (router.tsx:315, :326), so the wall unmounts. No scroll restoration exists anywhere in apps/web/src (no ScrollRestoration, scrollRestoration or useElementScrollRestoration; createRouter at router.tsx:365 sets none). ProblemBrowser's only scroll calls are scrollIntoView on a filter change (:152) and focus on the first new row after Show more (:183-189); neither runs on return. Loaded pages do stay cached, so the rows are there, but the sheet reopens at half and at the top.

## style-13 (low, effort S)
**'Dark ink on white' is written 14 times as text-[#121214]**

- File: `apps/web/src/spray/glass.tsx:119`
- What goes wrong: CHOICE_PICKED = { background: '#F2F2F3', color: '#121214' } and text-[#121214] at design/sheetKit.tsx:325, setter/fields.tsx:177,211, spray/glassRows.tsx:68, map/ClimbRows.tsx:69,175, setter/CalendarScreen.tsx:37, setter/GymFloorMap.tsx:858, setter/board/GradePanel.tsx:150, setter/climb/ColourGradePicker.tsx:31, setter/zone/WallSwipe.tsx:106,111, setter/board/MapBoard.tsx:966. No visible bug today; a token change to --bg or --fg would leave them behind.
- Suggested fix: text-bg / bg-fg.
- Second reader's note: 14 lines of text-[#121214] outside lab confirmed, plus CHOICE_PICKED at spray/glass.tsx:119 and the kit's own check mark at design/sheetKit.tsx:325. The hex equals --bg, so nothing is wrong on screen; the finder says as much. Hygiene only.

## fe-spray-13 (low, effort S)
**Gym wall list and list page share the query key ['spray','list',x]**

- File: `apps/web/src/spray/listsApi.ts:21`
- What goes wrong: api.ts:8 sprayListKey(slug) and listKey(listId) build the same key shape. A typed URL /spray/list/<gym slug> after visiting that gym reads the cached wall list as a list page and SprayListPageView throws on page.items. Real ids never collide, but every list write also refetches every gym's wall list and the reverse.
- Suggested fix: Rename one prefix, for example ['spray','walls',slug] for the gym's walls, and update the two invalidations that name ['spray','list'].
- Second reader's note: api.ts:8 sprayListKey(slug) and listsApi.ts:21 listKey(listId) both build ['spray','list',x]. The cross-refetch is real: useSprayLists.ts:19 and useProblems.ts:17 invalidate ['spray','list'], which also matches every gym's wall list, and useSpray.ts:26 (retire) matches every open list page. That costs extra requests only. The typed-URL crash was not traced and needs a list id equal to a gym slug, so count this for the wasted refetches.

## fe-spray-12 (low, effort S)
**A kept problem draft can come back for a different person**

- File: `apps/web/src/spray/problemBackup.ts:9`
- What goes wrong: The 401 backup is keyed by new:<wallId> or edit:<problemId> only, and sign-out (sessionReset.ts) does not clear vekt.spray.problem.* or vekt.spray.holds.*. On a shared phone, A's session expires while publishing; B signs in, taps + on that wall and gets 'Your unsaved problem is back' with A's holds, name and description.
- Suggested fix: Include the user id in the backup key and ignore other users' entries, or clear these keys in clearSpraySession.
- Second reader's note: problemBackup.ts:9 keys by scope only (new:<wallId> or edit:<problemId>), with no user id. Sign-out goes through clearSpraySession (sessionReset.ts:7-12, called from session.ts:16), and its clearStoredBrowse removes only keys starting with 'vekt.spray.browse.' (browseFilter.ts:9, :74-78). Nothing calls localStorage.clear. ProblemSetter.tsx:416 reads the backup for whoever opens that wall's setter next. It needs a shared phone plus a session that expired mid-save, and only holds, name and description carry over, so low is right. The vekt.spray.holds.* half was not traced.

