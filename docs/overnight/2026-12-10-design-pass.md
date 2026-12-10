# Design pass, overnight log (2026-12-10)

Branch `claude/design-pass-636b32`, local only, not pushed. Rules from the parent session: build the foundation without waiting for a yes, owner vetoes in the morning. Plan a day / auto pool and the climber filters / climb page are left until last.

## Calls made
- Went ahead on the foundation mockups without the owner's yes (parent session's instruction, owner asleep). Mockups in `docs/design/foundation-mockups/`, screenshots copied to `docs/audits/design-pass/`.

## Check in the morning
- **Geo with routes: Geo 20 is flagged `kind='rope'` in the seeded setter data** (Zone 20). Staging and my local copy list it under "Walls (Routes)". Not fixed, not a design file. Reset it in the staging DB or re-seed. Details in the audit.
- Light mode now uses a grey page (#F3F3F6) with white raised cards; the Strava-pass white page is gone. Veto point.
- Feed tab icon is still the house icon (remixIcons.tsx is also edited on the kaya branch).
- Sheet/drawer exits and back-direction page slide: sheet exit done for the setter Sheet only; climber sheets not yet.
- TabBar.tsx will conflict with claude/kaya-climber-map-532c02; resolve by keeping its tabs filtering and my PILL/TAB classes.
- 22 files on the kaya / setter-auto-pool branches were left out of the font-size codemod.
- Setter climb cards: status pill is now green when Complete, grey otherwise (indigo reserved for primary action).
- **Antigravity (`agy`) review did not run.** Auto mode denied it (it sends the diff and screenshots to an external Google service, asked for by another session, not the owner). Not retried. If you want it, approve it in this session. The chunk-1 diff is saved at /private/tmp/claude-501/s/922723104230/scratchpad/chunk1.diff.
- Fable branch review: fixed Sheet stuck after a declined close, timer cleanup, page-in key now the resolved path, setter shell no longer re-animates its own nav, Map no longer marked current on other setter tabs, tab pill visible on the raised bar, sidebar highlight visible, light done-green darkened to pass AA. **Not fixed:** in light mode overlay equals raised (both white), so hover fills on rows inside sheets and the drawer are invisible. Pick a hover colour for sheets. Setter screens have no page slide-in (kept off to stop the nav blinking).
- **Ruling (from the coordinating session, owner asleep):** in light mode, hovered/pressed/current rows inside sheets and the drawer use the page grey (`--bg`, #F3F3F6). No new colour. Dark unchanged.
- Re-checked at 390 px (local, light mode): active pill and single current tab (Assignment), drawer hover grey, scrim close plays exit and sheet unmounts, scrim+Escape together closes once, Complete green and the grey "Not set" pill. **Not exercised in a browser:** the declined-close (dirty Finish-climb) case; fixed in code only. Shots 9-11 in docs/audits/design-pass/.
- **Queue state:** foundation, setter shell/cards and climber tab bar are done and checked. Climber Profile (Strava-style bands separated by the raised colour) reads fine on the new tokens at 390 px dark, no markup change needed. Profile.tsx, Stack.tsx and ~77 other files are on the kaya / setter-auto-pool branches, so their font-size move and any restyle should happen after those merge. Remaining after that: Feed tab icon, climber sheet exit animations, confirm/save motion helper, shared button/chip/row components, Plan a day, climber filters and climb page.

## Restyle after merge (files on busy branches)
Busy = changed on claude/setter-auto-pool, claude/kaya-climber-map-532c02 or claude/setter-gym-menu. Not restyled or moved to the type scale; do after those merge:
- apps/web/src/climb/ClimbScreen.tsx
- apps/web/src/climb/useClimbPage.ts
- apps/web/src/design/TabBar.tsx
- apps/web/src/design/icons.tsx
- apps/web/src/design/remixIcons.tsx
- apps/web/src/feed/cards/SessionCard.tsx
- apps/web/src/filters/FilterSheet.tsx
- apps/web/src/filters/climbFilter.ts
- apps/web/src/filters/useClimbFilter.ts
- apps/web/src/gym/GameGate.tsx
- apps/web/src/gym/fetchGym.ts
- apps/web/src/gym/useGameOn.ts
- apps/web/src/gym/useGymPayload.ts
- apps/web/src/live/useGymLive.ts
- apps/web/src/log/CheckInStatus.tsx
- apps/web/src/log/TagOnly.tsx
- apps/web/src/log/TagStep.tsx
- apps/web/src/main.tsx
- apps/web/src/map/GymMap.tsx
- apps/web/src/map/GymSheet.tsx
- apps/web/src/map/WallSheet.tsx
- apps/web/src/map/leftClimbs.ts
- apps/web/src/map/wallParam.ts
- apps/web/src/native/backButton.ts
- apps/web/src/native/push.ts
- apps/web/src/native/shim.ts
- apps/web/src/push/api.ts
- apps/web/src/push/usePush.ts
- apps/web/src/router.tsx
- apps/web/src/safety/PersonMenu.tsx
- apps/web/src/safety/ReportSheet.tsx
- apps/web/src/safety/api.ts
- apps/web/src/safety/useNameFor.ts
- apps/web/src/screens/AdminReports.tsx
- apps/web/src/screens/Map.tsx
- apps/web/src/screens/Onboarding.tsx
- apps/web/src/screens/Profile.tsx
- apps/web/src/screens/Stack.tsx
- apps/web/src/sessions/SessionPage.tsx
- apps/web/src/sessions/SessionsSection.tsx
- apps/web/src/setter/BoardScreen.tsx
- apps/web/src/setter/GymCurve.tsx
- apps/web/src/setter/ManageScreen.tsx
- apps/web/src/setter/PlanScreen.tsx
- apps/web/src/setter/TargetsScreen.tsx
- apps/web/src/setter/apiData.ts
- apps/web/src/setter/autoPlan.ts
- apps/web/src/setter/board/WallBoard.tsx
- apps/web/src/setter/board/board.ts
- apps/web/src/setter/data/GymMenuScreen.tsx
- apps/web/src/setter/plan/AutoCard.tsx
- apps/web/src/setter/routes.tsx
- apps/web/src/setter/targets.ts

## Calls this round
- Free-file font-size codemod ran on files not on any busy branch; leftover text-[Npx] are deliberate display numerals (19–104 px, 7/9 px).
- Setter content cards (zone setters, gym nav list and today card, reports cards, wall cards, setter cards, task form, fix list link, tag list) went from hairline border to the raised surface, radius 2xl. Tables and inputs keep their borders.
- Feed tab icon and climber sheet exit stay on the list: remixIcons.tsx, TabBar.tsx and router.tsx are on the kaya branch, and the climber sheets (WallSheet) too.
- Slide-in checked in the browser (new element per route, animation runs, ends fully visible). Desktop gym page checked. The declined-close (dirty Finish-climb) case is still code-only: no DOM test library in the repo (jsdom/testing-library not installed), so I could not add a test and did not add a dependency.
- Fable review of this chunk not run (class-only changes, tests and typecheck green).
