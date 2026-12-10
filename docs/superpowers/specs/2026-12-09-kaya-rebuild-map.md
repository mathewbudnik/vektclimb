# Kaya's gym side, and Stōkt's spray wall, mapped for a rebuild

2026-12-09. Goal: VEKT's climber app does everything Kaya does for a gym, so Momentum can drop Kaya. It also replaces Stōkt for Momentum's spray wall, inside the same app, next to the gym map. The setter side (the Plastic rebuild) is a separate map: `2026-12-09-plastic-rebuild-map.md`.

In scope: the gym map, walls and climbs, logging, ratings and grade votes, comments, social and feed, profile and stats, notifications, beta, and the spray wall. Out of scope: Kaya's guidebooks, outdoor maps, PRO Outdoor and anything else that isn't at the gym.

The territory game is a separate part. Every gym feature below has to work with the game switched off (§7).

## 1. How this was gathered

**Public material only.**
- No Kaya login, no calls to Kaya's servers or app endpoints, nothing downloaded or decompiled.
- The same for Stōkt and the other apps.
- Apple's public lookup and review feeds were used for store data and reviews.
- No Kaya or Stōkt text, code or art is copied here. Everything is in our own words.
- The store screenshots kept under `docs/research/kaya/` are reference only and never go into the app.

**Sources**, with full notes in the shared side-session notes folder under `kaya-research/` (01 to 05):

| Source | What it gave |
|---|---|
| Kaya help center (support.kayaclimb.com, Intercom): all 69 articles listed, every gym-related one read | Logging, editing, lists, challenges, the Smart Logbook, news, the front desk, the publishing rule |
| kayaclimb.com: home, /forgyms, /pricing, /pro, /understanding-gym-reports, /legends-rules, legal pages, the blog (stale since April 2022) | What gyms are sold, what Kaya measures gyms on, and that KAYA Gym is Plastic |
| App Store listing (id 1481413749, 4.29 from 1,351 ratings, v3.54.6) and Google Play (`com.project9a.redpoint`, 3.9 from about 647 reviews) | Release notes back to mid-2025, 17 screenshots, 356 US reviews read through Apple's public feed |
| Press and forums: Climbing Business Journal (2022 comparison, Grip List 2022–2026), Mountain Project threads (2021, 2025) | Setter rankings, prices, climber complaints |
| Stōkt: getstokt.com (features, Pro, add wall, reset, premium setup, LEDs, FAQ), App Store (id 1436843282, 4.83 from 989), a design case study, two YouTube walkthroughs (2019, 2022), adamondra.com, a gym how-to | The spray-wall flows, roles, prices and complaints (§6) |
| Peer apps: Pebble, TopLogger, Vertical-Life, Griptonite, ClimbTime, Crimpd, Lattice, plus a few smaller ones | What others do better (§5) |

**VEKT's side** was read from `origin/main` at `0863f502`: `apps/web/src/router.tsx`, the climber screens, `apps/worker/src/routes/`, the migrations and `packages/shared/src/api.ts`. `STATUS.md` was not used as evidence.

**Limits.**
- **Reddit couldn't be read.** The search tool, the built-in browser and Claude in Chrome all refuse reddit.com. Climber opinion comes from App Store reviews and Mountain Project instead.
- **No independent YouTube walkthrough** of Kaya turned up, only Kaya's own and one sponsored video.
- Kaya's marketing screenshots are often old (one shows a 2021 gym count).
- Anything a public page doesn't say is marked **not public** and listed in §10.

**Verdicts in the tables:**
- **Have**: VEKT does it.
- **Partly**: VEKT has some of it; the row says what's missing.
- **Missing**: VEKT doesn't have it.

## 2. What the research settled

| Question | Answer | Source |
|---|---|---|
| How do climbs reach the Kaya app? | **KAYA Gym is Plastic.** Kaya's terms name the gym platform "Plastick" or "KAYA Gym". A climb appears in the app (map and list) once its Plastic status is Complete, Checked Off or Cut Short. Climbs dated in the future are ignored. | Terms of service; help article "KAYA Gym Climb Publishing FAQ" |
| When does the new-set push go out? | At the next hour, once every climb in a zone dated today has one of those three statuses. As a fallback, a push goes out at 6pm Pacific for any zone with newly published climbs. Kaya caps pushes per climber per day, so not every follower gets every push. | same, and the News Feed article |
| Is there a home gym? | Climbers **follow** gyms; following is what brings new-set pushes and news. The profile also shows a "Home Gym" line. A chain's locations are switched from a dropdown on the map sheet. | help center; Play screenshot `android-06`, `android-08` |
| Is flash a separate choice? | No public sign of a send-type picker. Flash seems to come from the attempt count (1 attempt = flash). | help center glossary, Legends rules |
| Can a climber edit or delete an ascent? | Yes, both, from the session or from Profile → Ascents List. | help center |
| Does Kaya have QR codes on tags? | Its help center never mentions them. Plastic's placards do print a QR that opens the climb in Kaya (Plastic map §5.8). CBJ 2022 also listed QR logging. | Plastic source; CBJ 2022 |
| Is the grade vote blind? | Not public. Climbers on Mountain Project (2021) said votes copy the posted grade because they see it first. Kaya doesn't show a crowd-grade histogram publicly. | MP thread 120779625 |
| What did the 2023 paywall do? | In April to May 2023 Kaya put attempt logging, session view, history and filters behind PRO. About 26 one- and two-star reviews followed by June. They were made free again around November to December 2023. Older help articles still mark filters and custom lists PRO. | App Store reviews; help center |
| What does Kaya think matters for gyms? | Its automated gym report scores: adoption, follower rate, climbers following climbers (target 30%), tag coverage (70%), beta coverage (50%), average stars (4.0), zone photo coverage (80%), challenges run, news posts (1+ a month), front-desk items (4+), and whether a gym display is installed. | /understanding-gym-reports |
| What does a gym pay? | KAYA Gym is one tier, quoted at $1,000 for the first year per location (about $1,200 at list). Momentum's own bill is not public; the owner has heard high hundreds to thousands a month. | /pricing; owner |

## 3. Kaya's gym screens and flows, step by step, against VEKT

### 3.1 Account and onboarding

| Kaya | VEKT |
|---|---|
| Sign up with email and password, Facebook, Google or Apple. Email accounts must verify (since about Oct 2026). Username is picked after sign-up. | **Partly.** Google, Apple and an emailed code exist (`apps/worker/src/auth.ts`), but only Google is live: Apple and emailed codes wait on secrets and email sending. |
| A 6-step setup checklist on Home: height and reach, notifications, follow friends, first climb, first beta video, invite a friend. | **Partly.** Onboarding exists (`/onboarding`) with a home-gym question (`gym/GymFirstRun.tsx`). No checklist, no height or reach. |
| Age: 13+ with parent consent under 18. | VEKT is 18+ by the owner's choice (memory `vekt-audience-18plus`). Keep it. |

### 3.2 Gym, following and the chain

| Kaya | VEKT |
|---|---|
| Follow a gym. Followed gyms show as Locations on Home. A "Home Gym" line on the profile. | **Partly.** A home gym (`POST /api/me/home-gym`) and a picker (`gym/GymPicker.tsx`). No follow-a-gym; new-set pushes go to the home gym only (`push/sweep.ts`). |
| Switch between a chain's locations from a dropdown on the map sheet. | **Have.** The map title opens `GymPicker`. The gym list is code (`packages/shared/src/gyms.ts`); Katy is `playable:false`. |
| A climber can request a missing gym; a non-partner gym only gets a generic grade list. | Not needed: VEKT is Momentum's own app. |

### 3.3 Gym page

Kaya calls a gym a "destination". The page has a hero photo, Follow, member avatars ("+588"), a big View Climbs button, and tabs (`ios-03`):

| Kaya | VEKT |
|---|---|
| **Climbs**: map plus list, Most Ascents first | **Partly**: the map is the home tab, see 3.4 |
| **Video**: every beta video at the gym, newest first. Reels: For You (by grade, follows, similar height, reach and gender), Classics (4+ stars), Popular (most fist bumps, comments, shares) | **Missing** (beta is built but off, §3.13) |
| **Ascents**: a live feed of who is sending what here | **Partly**: the Feed's "This gym" tab (`screens/Feed.tsx`) shows sessions, not single sends |
| **Events**: the gym's challenges | **Missing** (§3.12) |
| **Areas/Walls**: jump to a zone | **Have** (area and wall sheets on the map) |
| **Lists on every gym**: New (set in the last 7 days) and Classics (benchmarks, top rated) | **Partly**: the gym sheet lists the newest sets on the first day of the month only (`map/GymSheet.tsx`). No Classics. |
| **News** menu with a NEW badge. Staff (Admin or Marketing role) post short text in KAYA Gym. Each post goes to followers' tray and always pushes within 24 hours. Posts can't be edited, only deleted and reposted; deleting within an hour stops the push. Kaya advises about 80 characters with an "Hours:", "Event:" or "Update:" prefix. Shipped about Dec 2025. | **Missing** |
| **Digital Front Desk**: staff-edited menu items (Hours & Info, Climbing Classes, Membership, Waiver, plus custom ones), each text or a link, with submenus. No push. Shipped about Dec 2025. | **Missing**. Hours exist only as `gyms.open_hours_json` for check-in rules. |
| Gyms can hide grades on new climbs for N days, per climb type (Plastic's KAYA settings) | **Have**: `setter/climberView.ts` `hiddenGradeSets`, boulders and ropes set separately (migration 0057), applied in `routes/gym.ts` |
| Gyms can hide setter names; setter bios exist in KAYA Gym | **Partly**: hiding exists on the setter side (`setter/climberView.ts`), but the climber payload never carries setter names anyway |
| **Kiosk Mode** (Apr 2026) and an in-gym display | **Not public**. VEKT has a TV screen (`/tv/$slug`), but it shows territory only. |
| **Gym circuits** (Mar 2026) | **Not public**. Probably colour-circuit grading. |

### 3.4 Gym map

From the current Play screenshot (`android-08`) and the older iOS one (`ios-08`):

1. The top half is a flat 2D floor plan: pale wall shapes, with **one dot per climb in its hold colour** along the walls.
2. Tap a dot: it grows into a bigger circle reading the grade ("v4").
3. The bottom sheet holds the gym name with the chain dropdown, then chips: filter, sort, **NEW SETS**, a Boulders/Routes switch, POPULAR, BETA. A count reads "Showing: 32 Boulders".
4. Each row: a photo thumbnail, "Purple v4 · new" (colour and grade are the climb's name), the wall and zone ("Front Left, A3"), stars, a crowd word ("Solid") and an ascent count.
5. Release notes: a redesigned map and list in Jul 2025. One review: route bubbles vanish in map view.

| Kaya | VEKT |
|---|---|
| Floor plan with every climb on it | **Have, and better**: an isometric 3D map of the real walls (`map/GymMap.tsx`, `IsoWall.tsx`, `FloorZones.tsx`), with grade chips at each climb's Plastic spot in the Individual view (`map/ClimbsLeft.tsx`) |
| Tap a climb to open it | **Partly**: tapping a wall opens the wall sheet. There is no page for one climb (§3.6). |
| Boulders/Routes switch | **Missing**. The climber app has no ropes: grades are V-only (`log/TagStep.tsx` `gradeOf`, `log/scout.ts`), and a rope climb published from the setter tool reaches climbers as ungraded (`apps/worker/src/setter/publish.ts` `gameGrade`). |
| NEW SETS, POPULAR and BETA chips | **Missing** (§3.5) |

### 3.5 Climb list, filters and sort

| Kaya | VEKT |
|---|---|
| Filters: grade range slider, the gym's tags, "has beta". Saved per gym until cleared. The help center marks them PRO, the trial article says they're free; reviews show they're free now. | **Missing** on the climber side. The filter work on `claude/setter-map-filter` is setter-only. |
| Sort: Most Ascents by default; other sorts not public | **Partly**: the wall sheet lists a wall's climbs left to right, but groups them by game tier first ("your tier", "Harder", then easier and ungraded) (`map/WallSheet.tsx`) |
| A sent tick, or a circled attempt count, on each row (`ios-01`, `ios-02`) | **Partly**: tries and project show on rows (`projects/TryStrip.tsx`), but a climb sent on an earlier visit isn't marked |
| Swipe left logs an attempt, swipe right logs a send. A counter at top right shows the session's attempts and sends. After a send, a camera icon adds media and a pencil adds details. | **Partly**: a Send/Flash chip per row and one "Log n" button per wall, plus a + Try counter. No session counter on the list. |
| Reviews: ~17 of 132 low-star reviews are about filter and sort bugs | Build filters that persist and are tested |

### 3.6 Climb page

| Kaya shows | VEKT |
|---|---|
| Grade, colour, setter, set date, tags | **Missing as a page.** No climb route in `router.tsx`. The climb payload (`GymClimbSchema`, `packages/shared/src/api.ts`) has grade, colour, position and the scout consensus, but **no setter and no per-climb set date** (the wall's set date stands in). |
| Stars (1–5) | **Missing** everywhere (`apps/worker/src/setter/feedback.ts` says so) |
| Crowd grade ("Solid" on rows; whether it's a word or a level is not public) | **Partly**: a locked scout line on the wall-sheet row ("Climbers say V5 (set V4)", `log/scout.ts`) |
| Comments, which gyms read as a "digital comment card". Reviews: you can only comment while logging a send, so there's no way to give setters feedback without one. | **Missing** on climbs. Comments exist on session pages (`sessions/Comments.tsx`). |
| Beta videos and photos, setters' and climbers' | **Built, off** (§3.13) |
| Who sent it (a "Sent by [name] + 3 others" line on `ios-08`) | **Missing**. `climbs.kaya_ascent_total` is synced but never shown. |
| Bottom buttons: green Log Send, black Log Attempt. A ⋯ adds external (YouTube) media. Top right: timer, Add to Lists, logbook. ⋯ at top: Report Content, report an offensive name. | **Missing** as a page; logging lives in the wall sheet |
| Challenge points on the climb, only in a custom-scored challenge | Missing (§3.12) |

### 3.7 Logging an ascent

**Three ways in:**
1. Swipe on the climb list (fastest).
2. From the climb page: tap Log Send or Log Attempt; a drawer opens.
3. From the feed: + → pick media → tag the climb → turn Send off or enter attempts → caption → post.

**The drawer holds:** attempts (a send defaults to Send on), date (a past date asks to confirm), a difficulty opinion, stars, a comment, and media under More Options → Performance Details → Media.

**Sessions:** everything within 24 hours is one session.

**A climb missing from the set:** the climber can't add it. They log against a generic grade list and ask the gym. Pebble and TopLogger have a "Report missing" button.

| Kaya | VEKT |
|---|---|
| Send and attempts | **Have**: Send/Flash chips, + Try, "Sent on the Nth try" (`projects/*`) |
| Flash from the attempt count | **Have, better**: Flash is its own tap, Repeat is tracked (`isFlash`, `isRepeat` in `LogSendSchema`) |
| Any past date | **Partly**: Today or Yesterday only (`log/checkIn.ts` `LogWhen`) |
| Stars at log time | **Missing** |
| Comment or note | **Missing**: no note field in `LogSendSchema` |
| Difficulty opinion | **Have**: the scout step (`log/TagStep.tsx`), capped at the first 5 senders, relative (Softer, As set, Harder) |
| Media at log time | **Built, off** |
| Works offline | **Have, better**: IndexedDB queues for sends, tries and tags (`log/queue.ts`, `tryQueue.ts`, `tagQueue.ts`). Kaya: ~28 of 132 low-star reviews say every tap waits on the network. |
| Session counter | **Partly**: sessions build themselves (`routes/sessions.ts`), but there's no live counter while logging |
| Report a missing climb | **Missing** |

### 3.8 Editing and deleting

| Kaya | VEKT |
|---|---|
| Edit: Activity → session → ⋯ on the climb → Update. Past ascents: Profile → Ascents List → climb → ⋯ → Edit. (Calendar editing is PRO.) | **Missing**: ascents are append-only. Migration `0002_ledger_guards.sql` has a trigger that aborts any DELETE on `ascents`. Only a try can be undone. |
| Delete: same paths, then confirm | **Missing** for the same reason |

### 3.9 Projects and lists

| Kaya | VEKT |
|---|---|
| A project list, sortable by place. A sent project moves to Sent and keeps its attempt and session counts. | **Have**: Project bookmark and `/projects` |
| Custom lists: name, add from the list or the climb page ("Add to Lists"), private or public, group lists with Viewer or Editor members who must accept, "Export List" plans a future session, share by link or message. Older articles say PRO. | **Missing** |

### 3.10 Logbook, profile and stats

| Kaya | VEKT |
|---|---|
| Profile: photo, username, top boulder and route grades, Home Gym, followers. Tabs Posts / Ascents / Badges / Lists (`android-06`). | **Partly**: You (`screens/Profile.tsx`) has the grade, hardest, sessions and projects. No profile page for **other** climbers; you only see their session pages. |
| Ascents List (every ascent, flat) | **Partly**: history is grouped by session (`SessionsSection`), no flat list |
| Ascent pyramid, sends and flashes stacked (`ios-07`, `android-07`), down to vIntro and vB | **Have**: `profile/progress/ProgressSection.tsx` (pyramid and bests) |
| Activity tab: a calendar of sessions | **Partly**: sessions list, a 12-week chart and a day strip (`sessions/WeekModule.tsx`), no month calendar |
| Badges: achievement, level (Flash, Solid, Limit per grade, reset yearly), benchmark | **Missing** as such. VEKT's unlocks are game items (FA names, set banners). |
| Smart Logbook check-in (sleep, mood, body; climb, train or rest; notes) | **Missing**. Low value for a gym; skip (§9). |
| PRO: session summaries, suggested climbs at your gym, workload, velocity, intensity, tops rate, attempt timer | **Partly**: weekly goal and streak, DNA style profile. No suggestions. |
| Share the logbook with a coach (recipient needs PRO); a Lattice share (Nov 2026) | **Missing**; later, if asked |

### 3.11 Feed and social

| Kaya | VEKT |
|---|---|
| Follow climbers, gyms and places | **Partly**: follow climbers (`routes/follows.ts`). No follow-a-gym. |
| A TikTok-style video feed with fist bumps, comments, share (`ios-05`). Reviews call it noisy. | **Have, quieter**: a Strava-style session feed (`screens/Feed.tsx`) with Following, Crew and Gym tabs, Respect, comments and share |
| Direct messages | **Missing**. Don't build (§9). |
| A push when a friend breaks into a new grade | **Missing** |
| Legends: a Kaya-wide standing board (volume, sends, beta). Public accounts only, opt-out. | **Not needed**: Momentum wants its own gyms. Gym boards come with §3.12. |

### 3.12 Challenges, leagues and comps

Gyms run these in KAYA Gym. Momentum is named as a company that runs its own. A challenge page with a team leaderboard: `ios-04`.

1. Find the challenge (search, link, or the gym's Events tab) → Join. Some need an access code or outside payment.
2. Pick a category and enter your hardest send. Climbers may be placed by grade.
3. Logging scores it automatically. Scorecards and a live leaderboard (which can be hidden) sit on the Events tab.
4. Formats: solo or team; categories; optional attempt deductions; multi-week leagues with scoring intervals and top-N climbs per interval; climbs that expire; a cap per interval.
5. Scoring: absolute (V1 = 100, V2 = 200...), relative to your grade (100 at your max, +10 per grade above, −20 below, optional −1 per attempt), custom points per climb, or volume (1 per climb).
6. A hidden sandbag bump: two sends 3 grades above your registered grade, or one send 4 above, moves you up.
7. Grade, team and refund changes go through the gym's event coordinator.

| Kaya | VEKT |
|---|---|
| Gym-run challenges and leagues | **Missing**. VEKT has its own automatic weekly league (Divisions), bounties and the crown, all part of the game. |

### 3.13 Beta video

| Kaya | VEKT |
|---|---|
| Setters upload beta in KAYA Gym (advised V3–V7); any climber uploads from the climb page or the feed; YouTube links can be added | **Built, off**: `apps/web/src/beta/*`, `routes/beta.ts`, migration 0033. Video only, kinds Send and Try. Gated on the `BETA` R2 binding, which is commented out under the no-paid-services rule. |

### 3.14 Notifications

| Kaya sends | VEKT |
|---|---|
| New set at a followed gym (rule in §2) | **Partly**: a `new_set` inbox item and push to the home gym's climbers, per wall set (`inbox/items.ts`, `push/sweep.ts`). Not tied to "the whole zone is done". |
| Gym news post | **Missing** |
| Beta on your projects | **Missing** (beta is off) |
| A friend breaks into a new grade | **Missing** |
| Challenge and prize notices | **Missing** |
| List and coach-sharing invites | **Missing** |
| A daily push cap per climber | **Partly**: per-kind throttles and quiet hours (`push/NotificationSettings.tsx`) |

VEKT also sends game pushes (wall taken, league week, crew send, bounties). Comments, follows and Respect send nothing today.

**Delivery:** web push (VAPID) and iOS (APNs) exist. **Android native push (FCM) is missing**, and so is the Android app (§3.17).

### 3.15 Privacy, safety and the account

| Kaya | VEKT |
|---|---|
| Report any user content (⋯ → Report Content); an offensive climb name gets masked | **Have**: `safety/PersonMenu.tsx`, `ReportSheet.tsx`, three reports hide an item, an admin queue at `/admin/reports` |
| Blocking: not public | **Have**: `routes/blocks.ts` |
| Community standards: climbing content only | VEKT's terms cover this |
| Word filter: not public | **Partly**: `moderation.ts` `isClean` runs on names, FA names and crew names, **but not on session comments** (`routes/sessionDetail.ts` inserts the body unfiltered) |
| Public or private account | **Partly**: hide-my-name and per-session privacy (`routes/sessionPrivacy.ts`) |
| Delete account: Kaya keeps the data unless you ask support | **Have, better**: delete with a 30-day restore, then a real purge (`purge.ts`) |

### 3.16 Import and export

| Kaya | VEKT |
|---|---|
| Import a CSV in Kaya's template (8a.nu, Sendage, Mountain Project guides) | **Missing**. `/link-kaya` is a placeholder. Whether Kaya lets a climber export their own logbook is **not public**. |
| Climber export: not public | **Have**: JSON (`routes/export.ts`). No CSV. |

### 3.17 Phones

| Kaya | VEKT |
|---|---|
| iPhone and Android (not iPad). Android rates lower (3.9 vs 4.29); the few public Play reviews mention video uploads failing when you leave the app. | **iOS: Have** (Capacitor, `apps/web/ios`, with Apple Health and a Watch app; not yet in TestFlight). **Android: Missing** — no `android/` folder and no `@capacitor/android`. |
| Deep links into the app | **Partly**: pushes open `/?gym=&wall=`. No iOS associated domains, no Android App Links. |

## 4. What climbers say about Kaya (App Store reviews)

From 132 one- to three-star US reviews, Oct 2019 to Nov 2026 (counts are rough):

| Complaint | About |
|---|---|
| Paywall on basics (mostly the 2023 episode) | 39 |
| Confusing, bloated UI | 33 |
| Crashes and bugs | 30 |
| Every tap waits on the network | 28 |
| Filter and sort bugs | 17 |
| Too many steps to log | 10 |
| Gyms that show grades only in the app, not on the wall | 7 |

Smaller: a noisy video feed, notification settings ignored, no comment without a send, no way to flag a missing climb.

What climbers like: the live climbs and grades on a map, new-set pushes, beta on the exact climb, the pyramid and badges, gym challenges, fast swipe logging, "New" and "Expiring soon" tags, and Kaya's support team.

Two bursts of 5-star reviews (Aug 2022, Jun 2023) look solicited, so the praise counts are inflated.

## 5. What other apps do better than Kaya

**The apps:**

| App | What it is | Phones | Who pays |
|---|---|---|---|
| **Pebble** (Pebble Climbing, LLC, Salt Lake City, since 2020) | A US gym app with its own setter back end: a direct Kaya and Plastic competitor. In CBJ's top 5 setter apps every year 2022–2025. 4.46 from 98 on iOS. | iOS (with Apple Watch), Android | Free for climbers; gyms were free with a 15% fee on comps (CBJ 2022) |
| **TopLogger** | Dutch, indoor only, about 200 gyms, strong in the Netherlands, Belgium and the UK | iOS, Android | Gyms, EUR 75 a month; free for climbers, no ads |
| **Vertical-Life** (merged with 8a.nu) | An outdoor guidebook app with gym topos. 2.72 on iOS, often called buggy. | iOS (Android not checked) | Gyms (USD 1,080 a year, 2022) and a climber Premium |
| **Griptonite** | UK climber app, setter tool, comps and gym TV screens. Top-rated setter app in CBJ's 2026 ratings. | iOS, Android | Gyms, USD 85 a month; a climber Pro |
| **ClimbTime** | A US gym community app (partner finder, clubs, events) | iOS (Android not checked) | Not public |
| **Crimpd, Lattice** | Training apps; they don't know the gym's climbs | iOS, Android | Climber subscriptions |

Checked against Kaya's own features first, so only real gaps are listed. Ranked by how much a climber at the gym would notice.

| # | Idea | From | Fit for VEKT |
|---|---|---|---|
| 1 | **"What's left" counts**: done/total on every wall (0/4), a colour circuit's progress ("Blue, 4/17"), "X of Y topped" for the gym | TopLogger, Griptonite, ClimbTime | High. Works with the game off. |
| 2 | **The grade on the map dot** | TopLogger | **Have** (grade chips at Plastic spots) |
| 3 | **Flash, Send and Repeat as separate taps** | TopLogger | **Have** |
| 4 | **Grade before seeing the crowd**, then show the crowd's spread | fixes a known Kaya complaint; TopLogger's histogram; Stōkt's "you vs setter vs crowd" | High |
| 5 | **How long a wall has been up**, shown as a plain fact | TopLogger ("strip in N months") | Medium. Plain dates only, never a countdown (memory `vekt-no-due-wording`). |
| 6 | **A weekly goal sized to your level**, with grace weeks; empty tiles suggest climbs | Pebble's pyramid | **Partly have** (goal ring and streak). Grace weeks and suggestions are new. |
| 7 | **Visible Sent and + fall buttons on each row**, no hidden swipe | Pebble | **Have** |
| 8 | **Free filters, with "unsent" one tap away** | TopLogger, Pebble | High |
| 9 | **Fair boards**: filter by age, gender and ability, your row pinned, a weekly reset | Griptonite | Divisions already does most of this inside the game |
| 10 | **Boards on the reception TV** | Griptonite, TopLogger | Later; VEKT's TV exists |
| 11 | **Tap a tag on the climb to open it** (QR or NFC) | Griptonite, BETA | Needs a climb page, then the setter cards |
| 12 | **Plain progress lines** ("8 more V4s than last month") | Griptonite | Medium |
| 13 | **"Report this route" and "Report missing"** on each climb | TopLogger, Pebble | High: structured feedback for setters |
| 14 | **Left-to-right order on a wall** | Pebble users asked | **Have** |
| 15 | **Area cards**: a mini plan with "40 climbs, 0 sent, set Dec 23" | ClimbTime | Medium |
| 16 | Partner finder | ClimbTime | Later; needs moderation |
| 17 | A guided session timer | Crimpd | Later, only if Momentum adds training |

**Their failures to avoid:**
- TopLogger's late-2024 rewrite: months of slow loads, logouts and lost logs. Ship small.
- Logging that needs signal (Stōkt, Vertical-Life). VEKT's offline queues already handle this.
- Streaks that feel like pressure (a TopLogger complaint). Keep VEKT's goal quiet.
- Upsell push storms (Griptonite) and sign-up friction at the wall.

## 6. Stōkt's spray wall, mapped for a rebuild

Momentum used Stōkt for its spray wall and stopped paying because of the cost. VEKT rebuilds the spray wall inside the same app, as one more place on the gym map. **VEKT has none of this today: every row below is Missing.**

**What Stōkt is.** Stokt LLC, getstokt.com. iOS id 1436843282 (4.83 from 989), Android `com.getstokt.stokt` (3.55 from 432 on a third-party tracker). The leading spray-wall app in Climbing Business Journal's setter poll every year 2022–2025.

### 6.1 Wall setup

**Free self-scan:**
1. A wall owner or gym admin opens Add your wall in the app.
2. They take **one photo**.
3. Stōkt **detects the holds** automatically. Older forum posts describe a wait for processing; a 2026 review praises the new detection.
4. The owner fixes the result in a **desktop web editor**: reshape, split, add or delete holds. Holds are **polygons that follow the hold's shape**, not circles; chips on a volume can be separate holds.
5. The wall goes live.

**Paid Premium Wall Setup:**
1. Pick a size by hold count and pay.
2. Upload photos from a few angles.
3. Stōkt's team stitches them, straightens the image and **maps every hold by hand** over a few days.
4. Live for 12 months, then it auto-renews. A lapsed wall goes offline.
5. Paid add-ons: Symmetrical (every climb gets a mirror) and Adjustable angle (climbs tracked per angle).

| Size | Holds | First year, and **each reset** | Renewal |
|---|---|---|---|
| X-Small | ≤100 | $40 | $34/yr |
| Small | ≤200 | $60 | $50/yr |
| Medium | ≤600 | $100 | $85/yr |
| Large | ≤1,000 | $200 | $170/yr |
| X-Large | ≤1,500 | $300 | $255/yr |

**Resets:**
- A partial reset (rescan or edit) keeps climbs, **except any climb using a removed hold, which is deleted**.
- A full reset deletes every climb.
- Self-scanned walls reset free. **On a Premium wall each reset is a paid order at the full size price.**
- What happens to climbers' logbooks when a climb is deleted is not public.

**Why it likely cost Momentum too much** (a guess; §10 asks): a big commercial spray wall can't be captured in one phone photo, so it needs Premium, and then **every reset is $100–300**. Subscription prices alone are low (Gym $143.99/yr, Gym Plus $359.99/yr).

### 6.2 Setting a problem

1. **Pick the wall**, then tap create.
2. **Tap holds.** The wall dims so picked holds stand out. **Double-tap a hold to make it feet only.** (One reviewer disliked the dimming because unpicked holds get hard to see.)
3. **Start holds** get a short "tail" under the outline: one tail each on two holds, or **two tails on one hold for a matched start**. The exact gesture isn't public.
4. **Select Finishing Hold(s)**, its own screen. Finish holds get a **double outline**; more than one is allowed.
5. **Foot rule**: pick a preset or type one ("Red Feet", "Selected Feet"). It shows as a chip on the problem.
6. **Details**: name (with a random-name button), description, wall angle, a grade carousel (Hueco, Font, Dan-Kyu), style tags (Crimpy, Dyno, Pinchy...), Public or Private, and **"I sent it"**, which logs the setter's own ascent.
7. **Publish**, or keep it private as a draft.
8. **Circuits**: numbered circuits for endurance are a separate kind of setting.

Who can set: **any climber on the wall.** There's no setter role; "unlimited setters" is a plan feature. The setter can always edit the name and grade, but can only delete a problem nobody else has sent. Admins rename, hide spam and fix holds after sends.

### 6.3 Finding and climbing a problem

1. Open the gym (search, or a gym's own how-to: find the gym, then the Climbs tab).
2. **List cards**: setter avatar, name, likes, sends, date, grade, a coloured grade stripe, and a tick if you've sent it.
3. **Filters**: a grade range with a live count, sort, style tags, setter, a hold (problems using it), liked, saved, sent, mine. Reviews: filters reset between sessions, newest-first sorted by creation not publishing. Foot rule is not a filter.
4. **Problem view**: the whole wall photo, dimmed, with the problem's holds outlined. Start tails, double-outlined finish, feet-only holds filled. Fullscreen, and arrows to step to the next or previous problem.
5. **Bottom sheet**: grade (a dropdown that doubles as your grade opinion), angle, send count, and a big tick to log. Below: Sent on date, Add to List, Like, Save, style chips, description, Activity and Comments tabs. A grade history (Oct 2026).
6. **LED walls**: the same view; a light icon lights the holds from anyone's phone, no pairing. Made with Beastmaker, 50–800 LEDs, no public price.

### 6.4 Grading, logging and lists

- Log a send, a flash or an attempt. Activity rows read like "5th Attempt · 30°", "Flashed · 30°", "1st Ascent".
- **Crowd grade**: the setter suggests, senders vote, the grade settles over time.
- Likes and Saves; **no star rating**.
- Comments (in 2023 you couldn't edit or delete your own).
- **No beta video**, the most-requested missing feature in reviews.
- Stats: total sends, hardest send, hardest flash, charts. A feed of sends and new problems.
- **Personal lists**, public or private: free.
- **Pro (the gym pays)**: official gym lists, benchmarks, competitions (categories, rules, a live leaderboard, private problems go public at the start), insights and hold heatmaps (which holds get used), setting accuracy (setter grade against the crowd).
- Mirror button on symmetrical walls; per-angle tracking on adjustable walls (broken per a 2024 review).

### 6.5 What Stōkt users hate

- **Reliability**: won't load, saves fail, an 8-second cold start on Android (3.55 vs 4.83 on iOS).
- **No offline**: when it won't load, the session is ruined.
- Multi-angle walls confusing or broken.
- Filters and sort not working or not remembered.
- No beta video, no split grades.
- **Problems deleted on reset.**
- Paid hand-mapping with slow support.

### 6.6 Other spray-wall apps, and what to borrow

| App | Does better |
|---|---|
| Crux (free for home walls) | Instant detection, works on any section of a gym, stitches several photos, beta video |
| Spray (Granite Apps) | **Keeps old problems on their original photo** after a new photo; "Classics" nominations; detection falls back to a server on weak phones |
| Retro Flash | Symmetric, partly symmetric and adjustable walls; custom grade systems |
| BoulderBot | Fully offline; clearly written start rules |

**Borrow:**
1. Polygon holds on one straightened wall photo. Mark them by hand first; automatic detection later.
2. Hold roles shown by shape, not colour (tails, double outline, fill), so colour-blind climbers can read them.
3. Tap for a hand hold, double-tap for feet, then start and finish steps.
4. A foot-rule chip with presets and free text, **as a filter**.
5. Crowd grade with its history.
6. Old problems survive a reset on the photo they were set on, with a warning listing what a removed hold breaks.
7. Benchmarks, classics, official lists and circuits, free.
8. A hold-use heatmap for setters at reset time.
9. Filters that stay set.
10. Beta video, when R2 is on.

**Don't copy:**
- Paid hand-mapping and paid resets.
- Deleting problems on reset.
- Network-only loading.
- Paywalls on official lists and benchmarks.
- Stōkt's look, names or screenshots.

### 6.7 What the walkthroughs add

Six public walkthroughs, read in full. The two videos are old, so they show how Stōkt used to work. Their transcripts are YouTube's auto-generated captions, read from the public transcript panel.

| # | Source |
|---|---|
| [1] | "Spray Wall App Setup - Stōkt", YouTube, Sep 2022: https://www.youtube.com/watch?v=07WR3zgUa3I |
| [2] | "Climbing with the Stokt app - Vlog #003", YouTube, Sep 2019: https://www.youtube.com/watch?v=cBagN-VASFw |
| [3] | Adam Ondra, spray wall setting step by step: https://www.adamondra.com/spray-wall-setting-step-by-step-by-adam-ondra/ |
| [4] | Adam Ondra, building a spray wall with Euroholds and Stōkt: https://www.adamondra.com/build-your-own-spray-wall-with-euroholds-and-stokt/ |
| [5] | Adam Ondra's Stōkt page: https://www.adamondra.com/stokt/ |
| [6] | Portside Boulders, how members use the spray wall: https://www.portsideboulders.com.au/post/spray-wall |

**Starting the app (2022)** [1]
1. Sign in with Google.
2. Add a profile photo.
3. Pick Font or Hueco grades.
4. Opt in or out of notifications.
5. A test gym with a "try me out" tutorial teaches the app.

**Adding a wall (2022)** [1]
1. Add my wall sat under Settings.
2. The form asked your name, commercial gym or home wall, the wall's name, and a size tier by hold count, then showed a payment screen.
3. A free home wall wasn't self-serve then: a web form and one emailed photo, with no reply days later.

Today it is an in-app self-scan (§6.1). Ondra's page [5] describes the older pricing: a one-time upload fee per wall, live for a year, with stitching included, and partial resets and LEDs as Pro features.

**How a problem was drawn (2022)** [1]
- Start hand holds had a tape-like mark.
- Feet-only holds had a blue outline; today they are solid cyan.
- The finish had a double box.
- A "?" grade allowed ungraded open projects.
- Pinch to zoom.

Ondra [5] confirms the core gestures: tap to select, double-tap for feet only, and single chips on a volume selectable on their own.

**A climber's session (2019)** [2]
1. The list opened newest first. She switched to easiest first and worked up the list.
2. To log: Sent it, then an attempt count or Flash.
3. An "open feet" label on a problem, which she liked.
4. Her complaint: grades swing with reach, since a move a tall climber calls V0 is a dyno for a shorter one.
5. Her gym had about 100 member-set problems in its first month.

**The home screen (2022)** [1]
- Tiles for this month's and all-time leaderboards, liked, sent and saved problems, and my climbs.
- A bottom bar with the gym, find climbers, and your profile.

**Finding the wall as a member** [6]
1. Install the app.
2. Search for the gym.
3. Pick the location.
4. Scroll the Climbs tab.

**Building the wall** [3]
- Angles of 30–35°, with about 45° the practical maximum.
- About 4 m tall, with a slippery kicker.
- Holds: about 50% horizontal, 30% sidepulls, 20% underclings. The top two rows are mostly finishes.
- Footholds in one size and colour, which is what makes a "colour feet" rule work.

[4] is a promo only (30% off Stōkt with Euroholds orders).

**Still not shown in any walkthrough:** hold detection and the editor in action, how start and finish holds are assigned, the details screen, filters, making lists or circuits, and commenting.

**Ideas this adds for VEKT:**
- A demo wall to learn on.
- Allow a "?" grade for open projects.
- One-tap Sent with an attempt count.
- Show the spread of grade votes beside the crowd grade.
- Remember the last sort.
- Never make wall setup an email back-and-forth.

### 6.8 How it fits VEKT

- **Where it lives**: the spray wall is one more place on the gym map. Tapping it opens `/spray/$wallId`, a full-screen wall photo with the problem list in a sheet. It uses VEKT's own look (Remix icons, one indigo accent, hold-colour dots), not Stōkt's.
- **Data** (new tables, proposal):
  - `spray_walls` (gym, name, fixed angle in degrees, symmetric). Two per gym (SST: 40° and 30°; Katy the same).
  - `spray_photos` (wall, version, width, height, storage key)
  - `spray_holds` (photo version, polygon in 0–1 coordinates)
  - `spray_problems` (wall, photo version, name, grade, foot rule, setter, public or draft, created, retired); the angle comes from the wall
  - `spray_problem_holds` (problem, hold, role: start, hand, foot, finish)
  - spray sends, tries, votes, likes and lists reuse the climber-side tables where they fit
- **Photo storage** (proposal, behind a switch): the photo is the one asset that needs storage, and R2 is off.
  - **Workers KV** fits the free plan: 1 GB per account, 25 MiB per value (Cloudflare KV limits page, last updated Oct 30 2026). One straightened JPEG of a spray wall is a few MB.
  - VEKT already has a live KV namespace, `BLOBS` (`apps/worker/wrangler.jsonc`), which holds sync snapshots and recap cards while R2 is off. Spray photos can go there under a `spray/` key prefix, with no new namespace and no new cost. Locally, Wrangler's dev server emulates it.
  - If the owner turns on R2 later, the photos move there.
- **Ascents**: spray sends count in the logbook, sessions, the pyramid and the feed like any other climb. Whether they count in the territory game is the owner's call; by default they don't.

### 6.9 Stōkt parity checklist

Every Stōkt feature in §6.1–6.4, and the item that covers it:

| Stōkt feature | VEKT item |
|---|---|
| Wall photo, polygon holds, editor (fix, split, add, delete) | S1, S2 |
| Set a problem: tap holds, feet-only, start tails and matched starts, finish holds, foot rule, name with random button, description, angle, grade, style tags, public or draft, "I sent it" | S3 |
| Circuits | S7 |
| List cards, filters (grade range with count, sort, tags, setter, hold, liked, saved, sent, mine), problem view with role marks, fullscreen, next and previous | S4 (filters remembered, sort by publish date, foot-rule filter: fixing Stōkt's complaints) |
| Log send, flash, attempt; activity rows; crowd grade vote; likes, saves, comments | S5 (with edit and delete of your own comments) |
| Personal lists, official lists, benchmarks | S7 |
| Comps | S9 |
| Stats, insights, hold heatmap, setting accuracy | S10 |
| Partial and full resets | S6 (old problems kept on their photo version, not deleted) |
| Symmetric mirror | S8 (adjustable angle not needed: Momentum's angles are fixed) |
| Offline | S4 (cached after one load; Stōkt has none) |
| Beta video | K20, when R2 is on (Stōkt has none) |
| Automatic hold detection | Later (LEDs not needed: Momentum has none) |

## 7. The map and You with the territory game switched off

There is **no switch today**. The game runs through the core flows (audit of `0863f502`):
- The map opens on Crew/Individual.
- Divisions is a tab.
- The wall sheet groups climbs by game tier.
- Every log goes through territory, XP and bounties.

**Assumption, stated rather than asked:** the switch lives on `main`, is set **per gym**, and defaults to **on**, so the live app doesn't change. It carries no Momentum branding; the Momentum-branded app stays on `claude/momentum-core-pitch`, which holds mocks and a brief only, no code. A per-climber opt-in, as that brief suggests, can come later.

**What stays (gym core)** and **what hides (game)**:

| Surface | With the game off |
|---|---|
| **Tab bar** | Map, Log, Feed, You. Divisions hides. |
| **Map** | The same isometric map with the real walls. No Crew/Individual switch, no inks, crown line, section badges, bounty markers, map flood, "since your last visit" or live territory socket. Each wall label shows **done/total** for you ("3/8"). The Individual view's grade chips become the default overlay: every current climb at its spot, sent ones ticked. A filter button (grade, colour, unsent, new, tags) sits in the map's control stack. |
| **Wall sheet** | A plain list, left to right, each row with the hold-colour dot, grade, a sent tick or tries, and Log/Flash. No tier groups, race line, duel bar or territory notices. A row opens the climb page. |
| **Gym sheet** | Gym info (hours, front desk, news), New this week, Classics, and "X of Y topped". No holders or bounties. |
| **After logging** | One plain line ("Logged 3 · V5 is a new best"), then the optional rating, grade and note. No XP, capture moment, gauge or mini helix. |
| **Check-in and location** | Not needed: they only gate territory. |
| **You** | Name and photo, grade and hardest, the weekly goal and streak, the pyramid and bests, sessions, projects and lists. No division row, XP, level, title, ink picker or trophies. **The DNA helix stays**: it's a style profile built from your sends and tags, not territory, and the owner approved it for You (memory `vekt-climber-dna`). |
| **Feed** | Sessions, new sets, milestones. No raid cards and no game lines on other cards. |
| **Pushes** | New set, news, comments, Respect, follows. No wall taken, league or bounties. |
| **TV** | Off, or (later) a plain board of the week's sends. |
| **Server** | `POST /api/log` saves the send and skips territory, XP and bounties for that gym. |

### 7.1 The game as its own mini game (owner, 2026-12-09)

The core app is the Kaya/Strava side: map, wall sheet, climb page, logging, feed, You. **Territory, XP, divisions and crowns become one separate mini game you opt into**, not woven through those screens.

- **Core screens stay game-free.** Every new climber item (K3 onward) builds with no game lines at all. K1/K2's `useGameOn()` branches are the seam: when the mini game is built, the game layers move out of Map, WallSheet, the log flow and Profile into the mini game, and the core paths keep only the game-off branch.
- **Entry point:** one tab in the tab bar ("Game", where Divisions sits today, shown only to climbers who opted in), or a single card at the top of You that opens it for those who haven't. The mini game owns its own map view (territory layers, crowns, crew colours), its log payoff (XP, capture, tick moment) and its profile rows (level, division, trophies, ink).
- **Data stays shared.** Sends are logged once in the core app; the mini game reads them. `counts_for_territory`, `reason` and XP rows keep working, so turning the mini game on for a climber needs no data change.
- **Not built now.** Nothing in K3 onward may depend on the game being on, or block moving it out later.

## 8. VEKT now, at a glance

| Area | Verdict |
|---|---|
| Gym map | **Have**, better than Kaya's |
| Gym picker, home gym | **Have** |
| Follow a gym, gym page, news, front desk | **Missing** |
| Climb page | **Missing** |
| Filters and sort | **Missing** |
| Logging: send, flash, tries, projects, offline | **Have** |
| Logging: older dates, note, stars | **Missing** |
| Edit or delete an ascent | **Missing** (blocked by the append-only trigger) |
| Grade votes | **Partly** (first 5 senders, relative, game XP) |
| Stars | **Missing** |
| Comments on climbs | **Missing** (on sessions: **Have**) |
| Feed, follow, Respect, session pages | **Have** |
| Other climbers' profiles | **Missing** |
| Pyramid, bests, goal, streak | **Have** |
| Custom lists | **Missing** |
| Notifications | **Partly** (game-led; no social, news or Android) |
| Gym challenges | **Missing** |
| Beta video | **Built, off** (R2) |
| Report, block, delete | **Have**; word filter **Partly** |
| Export | **Partly** (JSON only) |
| Ropes on the climber side | **Missing** |
| Android app | **Missing** |
| Spray wall | **Missing** |
| Game off switch | **Missing** |

## 9. What not to copy from Kaya

- **Paywalls on gym basics** (logging attempts, history, filters, lists). Momentum's app has no reason for tiers.
- **A video-first social feed.** Reviews call it noisy. Keep VEKT's quiet session feed.
- **Network-first logging.** Keep VEKT's offline queues.
- **Comments only through a send.** Let climbers comment without logging.
- **Bloat**: outdoor, guidebooks, DMs, Legends, a wellness check-in, coach sharing. None of it is gym work.
- **Grade votes after seeing the crowd.** Ask first, then reveal.
- **News posts that can't be edited.** Allow edits; send the push once.
- **A daily push cap that silently drops pushes.** Prefer per-kind switches and quiet hours, which VEKT has.
- **Pre-filling gym info from web searches.** The gym writes its own.
- Kaya's look, names, words and screenshots.

## 10. Still unknown

**Not public:**
- Kaya's climb page layout, and whether the crowd grade sits beside the setter grade.
- Whether a single ascent can be private, and Kaya's full privacy settings.
- What Kiosk Mode and gym circuits do.
- Whether climbers can export their Kaya logbook. This decides whether a Kaya import is possible without touching Kaya.
- Stōkt: how start holds are assigned, LED colours per role, the free plan's setter limit, what happens to logbooks when a reset deletes a problem.

**Owner answers (2026-12-09):**
1. **Spray wall use**: Momentum's climbers used Stōkt to create boulders, grade them, climb them and log sends. **The rebuild has everything Stōkt does** (full parity, §6.9), so the gym can run its spray wall without Stōkt.
2. **Who sets**: follows Stōkt: any climber can set, staff can curate (official lists, benchmarks).
3. **Resets**: follows Stōkt's model, minus its worst part: old problems survive a reset on their photo version (S6) instead of being deleted.
4. **Game on the climber side**: for now the climber app is the Kaya/Strava side only. The game is **off by default** and You shows no XP or level, whichever gym is picked (K1b). XP and the game come back later.
5. **Gym news**: the owner and team post it for now. K14 stays small: automatic news from our own data (new sets, recent events) plus a simple staff post. Manager-coordinated events and front-desk menus come later, once the app has traction.
6. **Android**: installing Android Studio on this Mac is approved (K2a). Stop any emulator after each check.

7. **Spray walls (answered 2026-12-09)**: each gym has **two spray walls**, each at a **fixed angle** that never changes: at Silver Street one is 40° and one is 30°, and Katy is the same. **No LEDs.** The angle is fixed wall metadata, not a per-problem choice. The Stōkt flow to match, in order: take a picture of the wall, publish it, mark the holds, then create, grade, climb and log problems on it (S1 → S2 → S3 → S5).
8. **Google sign-in and push on Android**: the owner sets up the Android OAuth client and the Firebase project by hand. Parked as an owner step with a checklist in `docs/owner-setup/android-sign-in-and-push.md`; K16 waits on it.

## 11. Build order (small PRs, one session each)

Each PR is about half a day to a day. Each is phone-first, checked in the browser at 390 px and on desktop, and updates `STATUS.md`.

From K3 on, each is also checked in the Android emulator.

**Abbreviations:** W = `apps/web/src`, A = `apps/worker/src`, S = `packages/shared/src`.

**Tier 1: climber-only, nothing to wait for**

| # | PR | Main files | Done when | Waits on |
|---|---|---|---|---|
| K1 | **Game switch, data and server.** A per-gym switch: the `GAME_OFF_GYMS` worker var, a comma list of gym slugs (`""` = the game is on everywhere). No migration. `POST /api/log` skips territory, XP and bounties when it's off. Tab bar hides Divisions. You hides the game rows (§7). | `A/game.ts`, `A/routes/log.ts`, `A/routes/gym.ts`, `S/gyms.ts`, `W/design/TabBar.tsx`, `W/screens/Profile.tsx` | With the game off at a local gym, a send logs, shows in sessions and the pyramid, and earns no territory or XP. With it on, nothing changes. | — |
| K2 | **Map and wall sheet with the game off.** Plain walls with done/total, grade chips as the overlay, a plain left-to-right wall list with sent ticks, the plain after-logging line. | `W/map/*`, `W/screens/Map.tsx`, `W/log/*` | §7's Map, Wall sheet and After-logging rows, checked at 390 px | K1 |
| K1b | **Game off by default.** `GAME_OFF_GYMS` accepts `*` (every gym), and the live value becomes `*`. You shows no XP, level, division or trophies at any gym. | `A/game.ts`, `apps/worker/wrangler.jsonc`, `W/screens/Profile.tsx` | Every gym behaves as game-off; listing no gym (`""`) brings the game back | K1, K2 |
| K2a | **Android app.** `@capacitor/android`, the `android/` project, a build that runs in the emulator, Google sign-in on Android. Every PR after it is checked on Android too. | `apps/web/capacitor.config.ts`, `apps/web/package.json`, new `apps/web/android/` | VEKT opens and logs offline in the Android emulator | Android Studio install approved (owner, 2026-12-09). A Play listing later needs the owner's Play account ($25 one-time). |
| K3 | **Climb page** `/climb/$id`. Grade, colour, wall, per-climb set date, tags, crowd grade, sends count and recent public senders, Log Send / + Try / Project, Report this climb. Rows on the wall sheet open it. The setter's name shows unless the gym hides setters. | `W/router.tsx`, new `W/climb/*`, a climb read route, `S/api.ts` | A row on Silver Street opens its page; logging from it works offline | — |
| K4 | **Filters and sort.** Grade range, colour, unsent, new (last 7 days), tags. Remembered per gym. Done/total per wall, and "X of Y topped" in the gym sheet. Works with the game on or off. | `W/map/*`, a new `W/filters/*` | A filter narrows the map chips and the wall list; it survives a reload | — |
| K5 | **Log any date, and a note.** A date picker on the log (any past date in the gym's time zone) and an optional note after logging. | `S/api.ts` (`LogSendSchema`), `A/routes/log.ts`, `W/log/*` | A send logged for last Tuesday lands in last Tuesday's session | — |
| K6 | **Edit and delete your ascents.** A void table instead of DELETE (the append-only trigger stays). Voided sends drop out of sessions, the pyramid, the feed and export. Territory already taken isn't rewound; the plan says how that reads with the game on. | a migration, `A/routes/*`, `W/sessions/*` | Deleting a send removes it from the session page and the pyramid | K5 |
| K7 | **Stars and an open grade vote.** Any sender can rate 1–5 and give a grade (Softer / As set / Harder). The crowd's spread shows only after you've voted. The scout step stays for the game. | a migration, `A/routes/*`, `W/climb/*`, `W/log/TagStep.tsx` | The climb page shows stars and the spread after a vote | K3 |
| K8 | **Comments on climbs.** Post without a send, report, delete your own, the word filter on every comment, including session comments (today's gap). | a migration, `A/routes/*`, `A/moderation.ts`, `W/climb/*` | A comment shows on the climb page; a filtered word is refused on both kinds of comment | K3 |
| K9 | **Social pushes.** Comment, reply, Respect, follow, and a friend reaching a new grade, each with its own switch. | `A/inbox/*`, `A/push/*`, `W/push/NotificationSettings.tsx` | Each kind lands in the inbox and can be turned off | K8 |
| K10 | **Climber profiles** `/climber/$id`: grade, pyramid, recent sessions, follow. A private-account setting. | `W/router.tsx`, new `W/climber/*`, `A/routes/*` | Opening a name in the feed shows their profile; a private one shows only the name | — |
| K11 | **Custom lists.** Name, add from the climb page, private or public, share link. | a migration, `A/routes/*`, `W/lists/*` | A list made on one phone opens from its link on another | K3 |
| K12 | **Ropes on the climber side.** YDS grades in rows, the climb page, votes and a ropes pyramid; a Boulders/Ropes switch on the map for gyms with both. | `S/*`, `W/map/*`, `W/profile/progress/*` | A rope climb published from the setter tool shows as 5.10b to climbers | the Plastic sync reading rope walls, for Katy |
| K13 | **CSV export.** | `A/routes/export.ts`, `W/screens/Settings.tsx` | The CSV opens in a spreadsheet with one row per ascent | — |

**Tier 2: needs authoring screens, an account, or the owner**

| # | PR | Done when | Waits on |
|---|---|---|---|
| K14 | **Gym page, small**: automatic news from our own data (new sets, recent events), a simple staff post (owner and team), New this week, Classics. No front-desk role or menus yet. | A new set and a staff post both show on the gym page | — (owner, 2026-12-09: the team posts for now) |
| K15 | **New-set push on Kaya's rule**: once every climb on a wall dated today is published, at the next hour, with an evening fallback. | Publishing a whole wall in the setter tool sends one push | Setter session confirming the publish signal |
| K16 | **Android Google sign-in, Android push (FCM)** and **App Links / iOS associated domains** | Google sign-in works on Android; a push opens the right wall on both phones | The owner's setup steps in `docs/owner-setup/android-sign-in-and-push.md`, and the Apple account |
| K17 | **Climb QR on tags** opens the climb page | Scanning a printed card opens the climb | K3, and the setter session changing `setter/data/CardsScreen.tsx` |
| K18 | **Gym challenges, part 1**: a challenge with dates, climbs that count, points (absolute, custom or volume), solo entry, a live board | A test challenge scores a logged send | The owner confirming Momentum still runs challenges |
| K19 | **Gym challenges, part 2**: teams, categories, attempt deductions, multi-week intervals, the TV board | — | K18 |
| K20 | **Beta video on** | Beta shows on the climb page and the spray wall | R2 (owner) |

**Spray wall (S1–S7)**

| # | PR | Done when | Waits on |
|---|---|---|---|
| S1 | **Spray wall data and photo.** The tables in §6.8, two spray walls per gym each with its fixed angle, take or upload a photo and publish it (stored in the existing `BLOBS` KV namespace), and each spray wall as a place on the gym map. | Both Silver Street spray walls (40°, 30°) with their photos open from the map, locally | — |
| S2 | **Hold editor** for staff: draw, move, reshape and delete hold outlines on the photo, with pinch zoom on a phone | 50 holds marked on a phone without a desktop | S1 |
| S3 | **Set a problem**: tap holds, double-tap for feet, start (with matched starts), finish, foot rule, name, grade, tags, draft or public, "I sent it" (the angle shows from the wall) | A problem saved on a phone shows its roles drawn correctly | S2 |
| S4 | **Browse and view**: list and filters (grade, foot rule, setter, unsent, liked, newest), the problem view with role marks, next and previous, cached for offline | Problems browse in airplane mode after one load | S3 |
| S5 | **Log, vote, like, comment** on spray problems, counting in sessions, the pyramid and the feed | A spray send shows in that day's session | S4, K7, K8 |
| S6 | **Reset that keeps old problems** on their photo version, with a warning listing what a removed hold breaks, and a hold-use heatmap for staff | After a new photo, old problems still open on the old one | S5 |
| S7 | **Official lists, benchmarks, circuits, saves and personal lists** | A crew benchmark list shows first on the wall | S5 |
| S8 | **Mirror** on symmetric walls (adjustable angles dropped: both walls are fixed, owner 2026-12-09) | A mirrored problem logs apart from its original | S5; only if a wall is symmetric |
| S9 | **Spray comps**: categories, rules, a live board, private problems going public at the start | A test comp scores a logged send | S5 |
| S10 | **Stats and insights**: hardest send and flash, charts, setting accuracy (setter grade against the crowd), hold heatmap for staff | The heatmap shows the most-used holds | S5 |
| Later | Automatic hold detection (no LEDs at Momentum) | — | Owner |

**Additions from the gap check (2026-12-10; `docs/research/kaya/gap-check-2026-12-10.md`, public sources only).** Owner direction: parity first, so these join the order.

| # | PR | Done when | Waits on |
|---|---|---|---|
| K21 | **Follow any gym.** Follow a gym from its page; new-set and news pushes come from every followed gym, not only the home gym. Can fold into K15. | Following Memorial sends its new-set push to a climber whose home gym is Silver Street | K15 |
| K22 | **First-run checklist and body size.** A short Home checklist (turn on notifications, follow a friend, log a first climb, invite a friend with a link); optional height and reach on the profile. | A new account sees the checklist and ticks it off as it goes | — |
| K23 | **Report a missing climb.** A button on the wall sheet and climb page that tells the gym a climb isn't in the app (arrives where setter feedback does). | The report reaches the setter's queue | K3 |
| K24 | **CSV import of a past logbook.** One documented template (date, grade, optional stars, blanks allowed). | A sample CSV adds its rows to sessions and the pyramid | K6 |
| K25 | **Attempt timer** on the climb page. Optional; last in the climber tier. | A rest timer runs and survives a screen lock | K3 |
| S11 | **Spray-wall leaderboards:** this month and all time, climbers and setters, on the wall's page. | The leaderboard counts a test send | S5 |

Folds into existing items (no new number):
- **K10:** follow a setter's or climber's profile. **K18:** a scorecard line saying why a send isn't counting; a leaderboard that can be hidden until the end; restricted sign-up. **K19:** auto-placement into a category and the sandbag check. **K18 and S9:** a winner notice and a comp-start push.
- **S3:** ungraded "?" problems; staff-managed foot-rule presets with free text still allowed; setter rules (a setter can always rename or regrade, can delete only if nobody has sent it, and a deleted account leaves the problem anonymous). **S4:** the foot-rule filter uses the presets; a try-me example problem on a new wall. **S5:** a problem's grade history. **S10:** week, month and all-time spray stats for climbers; staff monthly activity (active climbers, problems made, sends, grade breakdown).

**Order notes:**
- K1 and K2 come first: everything after them has to look right with the game off.
- K3 unlocks most of the rest (stars, comments, lists, QR).
- K2a (Android) comes right after the game switch, so every later PR is checked on both phones. It touches only the native shell.
- The spray wall is full Stōkt parity (owner, 2026-12-09): S1–S10 together cover every row of §6.9. S1 touches only new files plus one map entry point.

**Not rebuilding, and why:**
- Outdoor guidebooks, GPS maps, PRO Outdoor: not gym work.
- Direct messages: moderation cost, and nobody at the gym asked for them.
- Legends (a Kaya-wide board): Momentum wants its own gyms.
- The Smart Logbook check-in and PRO analytics (workload, velocity, intensity): low value at a gym; the weekly goal covers the habit.
- Coach sharing and the Lattice integration: later, only if Momentum's coaches ask.
- Badges with levels that reset yearly: the pyramid and bests already show progress; the game has its own unlocks.
- Brand challenges and prizes: Kaya's business, not Momentum's.

## Appendix: research files

- Store screenshots and what each shows: `docs/research/kaya/store-screenshots/README.md` (cited here: `ios-01`, `ios-02`, `ios-03`, `ios-04`, `ios-05`, `ios-07`, `ios-08`, `android-06`, `android-07`, `android-08`).
- Peer apps: `docs/research/kaya/peer-apps/README.md`.
- Stōkt: `docs/research/kaya/stokt/README.md`.
- Full research notes (01 Kaya help center and site, 02 stores and reviews, 03 peer apps, 04 Stōkt, 05 Stōkt walkthroughs): the shared side-session notes folder, `kaya-research/`.
