# For the owner to decide (Ralph loop)

The Ralph loop parks a story here when it needs a look or product call that nothing written settles, needs a file another session owns, or failed its check twice. Each entry: what, why it stopped, a still, the options, and a recommendation. Answer in a batch; each answer becomes a story again.

Gap ids (SOC-01, YOU-18, ...) point into `docs/ralph/audit.json`, the read-only audit of 2026-12-14 the stories came from. Its stills are in `docs/ralph/shots/audit-*/` in the loop's worktree.

## Calls made for this loop

Made once, before the loop started, under the owner's notes that Claude makes craft, product and store calls with a plain reason and the owner vetoes (2026-11-23, widened 2026-12-12), and that unattended runs decide and log (2026-11-23). **Check** marks the ones worth a look first. Stories cite them as `decide.md C<n>`. The look calls (C1 to C6, C12, C14, C15) sit behind `?mapfirst=1`. C7 to C11, C13 and C16 change behaviour, copy or tap targets and apply in both looks.

- **C1, Check. Off the map, the climber accent is the gym-level turquoise.** Every climber screen that is not about one wall (Feed, a session, the inbox, another climber, the You pages, the gym page, spray walls, the front door) uses `accentFor('turquoise','medium')` (#79C1B4) with dark text on fills. Switches and marks use the deeper `accentFor('turquoise','top')` (#579388), so a white knob keeps 3.5:1. Why: DESIGN.md retires indigo on the climber side and says the accent follows the wall; off a wall, the You view already uses this turquoise. Spray walls have no zone colour to follow, so they get the gym turquoise too (audit GYM-05, option a). Setter pages and the TV keep indigo.
- **C2. Your own colour stays indigo.** Your avatar and your wall drawings on feed cards keep indigo while everything else turns turquoise (SOC-05). Why: the map-first Settings already tells climbers "You always see yourself in indigo" (you/MapFirstAccount.tsx), so the map and the feed agree. Whether your own colour should follow the accent instead is in "For the owner".
- **C3. With the switch on, the climber accent wins over the beta accent setting, and Settings hides that picker** (XC-18, YOU-10). The setting and its code stay. Why: the accent now follows the wall; two accent systems on one screen fight.
- **C4. Weight 800 goes on page titles, a climber's name and big numbers** (stats, the pyramid, the week module, a list's title). Card titles and section headings stay 600 so the numbers lead, as on Strava (SOC-11, GYM-14). Frame bar titles are the other session's file (FRD-22).
- **C5. Glass goes on one-off and floating controls:** back, close, share, ⋯, Try again, Show older, Sign in, New list, Follow on a profile. The primary action of a form or sheet stays one filled accent pill. Repeated controls on every card and row (Respect, Comment, Share, Follow on cards, Congratulate) stay plain and get the grow press (SOC-12 option a, GYM-15 option b). Why: glass on every row of a long list is heavy to look at and to scroll; Strava's action row is plain.
- **C6. In the spray filter, Style tags, Sort and Your climbing stay as chips; only Foot rule becomes a summary row with a check list** (XC-15, GYM-09, GYM-08). Why: the no-pill-walls note (2026-12-13) keeps tags, and three or four choices are not a wall.
- **C7. The tick moment still says "First ascent"** (XC-08). Parking covers naming a first ascent, not the fact of one.
- **C8. While divisions are parked, the week-end push switch reads "Week ends: bounties", and the crewmate-send switch is hidden** (XC-04, YOU-12).
- **C9, Check. An account with an unfinished profile can delete itself** (YOU-18, option b). Why: App Store guideline 5.1.1(v) asks for in-app deletion of any account the app creates, and having to finish a profile first is an obstacle a reviewer can flag.
- **C10. Another climber's page gets the same ⋯ (Report climber, Block) as their sessions** (SOC-29, option a). Why: App Store guideline 1.2 asks for a way to block abusive users where their content shows.
- **C11. The Sessions list prints its privacy note once, under the heading, and keeps a switch on each row** (YOU-28, option a).
- **C12. With the switch on, empty Following drops the purple halftone photo band** (SOC-14). Why: DESIGN.md 2026-12-14, no halftone band; the climber pages are plain.
- **C13, Check. "I have an account" opens sign-in first; the gym is asked after sign-in only when the account has none** (FRD-02, option a). Why: the label promises sign-in.
- **C14. When Google and the email code are both on, Google is the one filled primary and the email code a glass secondary** (FRD-09). Why: one filled action per step.
- **C15. On the welcome poster, "I have an account" becomes a glass capsule and "Get started" keeps its bright fill with the grow press** (FRD-01). The poster's colours and photo stay as they are (see FRD-03 below).
- **C16. Each week bar's tap target becomes its whole column** (YOU-22).

## For the owner

- **FRD-03. The welcome poster is printed in indigo.** Options: (a) keep the indigo poster you liked; (b) a turquoise wash to match the gym accent; (c) a neutral grey wash. Recommendation: (a) until the brand art pass, since the poster is the one screen you liked as it is. Stills: `docs/ralph/shots/audit-front-door/welcome-*`.
- **FRD-06. How-to panels 1 and 2 still teach the old map** ("tap each climb you sent: once for a send, twice for a flash"), while the map-first map logs by holding a climb. They need your words once the map's gestures settle. Panel 3 is reworded by story R04 (no divisions or crews).
- **Respect or fist bumps.** On 2026-12-14 you described the feed reaction as "fist bumps"; the button, the social line and the inbox all say Respect. Keep Respect, or rename it everywhere?
- **Your own colour (SOC-05).** Indigo now, matching the map's "You always see yourself in indigo". The other way: your own marks take the climber accent, since DESIGN.md keeps the accent for what is yours. Either way the map and the feed should agree.
- **More glass than C5?** If you want glass on every card control as well (SOC-12 option c), say so and it becomes a story.

## For the other session (its files)

Found by the audit in files this loop must not edit. Each is small; listed so nothing is lost.

- **Step 9 (climb page and climb sheet):** a public rating summary `{ average, count }` for every viewer, needed for "4.2 (18)" before sending (XC-01: worker ratings.ts and routes/climb.ts, packages/shared api.ts); the head-line rating (XC-02); the ⋯ More menu (XC-09); the wall accent on the climb page and the Log send sheet (XC-17); uppercase eyebrows and an 11 px label (XC-20); the 40 px tries buttons (XC-27).
- **The shared Sheet** (`safety/PersonMenu.tsx`, also used by the map's WallSheet and GymSheet): its scrim is a near-white wash on the dark app, a one-line fix to `bg-black/40` at PersonMenu.tsx:189 (GYM-02, SOC-30); no grabber, no subtitle, one height (XC-12, XC-13, YOU-08, GYM-04, SOC-31); the person and comment ⋯ open a sheet of text rows instead of the menu layout (XC-11, SOC-34). The weekly goal sheet waits for the same shell (YOU-26).
- **Parked features in your screens:** You still has Crew, Divisions and Trophies rows (you/YouView.tsx); the map's WallSheet FA naming rows and the crew map view should read the same parked list (`isParked` from `@vekt/shared/parked`, added by story R01). Titles are out for now too (scope cut). Once R01 lands, You's Crew row opens Following, so `e2e/you-sheet.spec.ts` 'each row opens what it names' fails at its crew entry (:84-87); R04 does the same to the Divisions row (/stack goes to the map). Dropping those rows and their spec entries fixes both.
- **You view:** big numbers at 600 rather than 800; the signed-out Sign in is the indigo `.vekt-cta`; `PROGRESS_ACCENT` doesn't set `--accent-mark`, so the Progress switches stay lit indigo (YOU-23: one line in YouView or progress.css); the Frame title stays "You" on ?page=progress.
- **router.tsx:** a cold load of /profile logs React's "use() to suspend ... did not call use()" error; a route loader that preloads the chosen screen fixes it (YOU-25, FRD-18). The queue banner (queued, refused or held sends) is missing on the map-first home (FRD-23).
- **Shared styles:** an app-wide climber attribute and an 800 weight token in tokens.css (XC-16, FRD-19, XC-21) would replace this loop's per-screen `climberScope()` and `.vekt-t800` at step 13; a light haptic on every climber control (XC-25, design/haptics.ts); Frame bar titles at 800 (FRD-22).
- **Tab bar** (retired at step 13): 11 px labels and an indigo active tab.
- **Map:** a map petal send never reaches the push-permission ask (PushAskSheet mounts only after a tick moment's Continue); `apps/web/src/map/wallTops.ts.bak` is a tracked stray file from 403de5c5.
- **Spray hold detection session:** the photo viewer's round buttons are opaque discs, not glass (GYM-11, spray/PhotoViewer.tsx).
- **STATUS.md** doesn't record the 2026-12-14 scope cut yet.

## Parked by the loop
