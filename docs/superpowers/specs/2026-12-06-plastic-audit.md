# Plastic audit: what setters and gyms use it for, and what VEKT already has

2026-12-06. Stage 1 of the setter backend (VEKT's own replacement for Plastic). This doc is the audit only: no app code.

## How this was gathered, and what it can't tell us

Every row says where its evidence came from:

- **[S] VEKT's sync:** what our worker already reads from Plastic every 90 minutes (`apps/worker/src/plastic/client.ts`). These fields are proven live.
- **[B] Bundle:** names of GraphQL operations, arguments and fields in Plastic's public web-app JavaScript (`set.plastick.rocks/index-11950.js` and its lazy chunks). Reading these names sends nothing to Plastic. Only names are recorded here; no Plastic source is copied into the repo.
- **[U] UI text:** labels and messages in the same bundle (button names, settings headings, "Enterprise Feature" gates).
- **[K] Kaya's gym page:** `kayaclimb.com/forgyms`, read 2026-12-06. Plastic's own site (`plastick.rocks`) answers 403 to everyone and has no public help pages.

Limits:

- **No live check.** Nothing here was compared against live Plastic responses beyond the fields the sync already reads. No logged-in Plastic screen was seen. Introspection is off, so types and enum values not named in the bundle are unknown.
- **The owner uses Plastic every week.** Where this doc says "unknown", the owner probably knows. Those are listed as questions at the end.
- **Out of scope:** Plastic's outdoor and guidebook surface (destinations, locations, trails, POIs, topos, outdoor climbs, `mergeOutdoorClimbs`), and its own billing (`saveGymSubscriptionInfo`, invoices, QuickBooks id). Neither is setter work at a gym.

## What it costs

[K] Kaya's gym page says there is one tier with all features and no setup fees, and gives a first-year price of $1,000 per location after a $200 discount. That puts the list price at about **$1,200 per location per year**; this figure is derived from the discount line, not stated outright. The page offers a free trial of one month in one place and three months in another.

[U] The bundle doesn't match "one tier, all features". Eight gym features are gated as **ENTERPRISE**: Assignments, Future Set Dates, Custom Tags, Challenges, Setting Reports, Engagement Reports, Data Export and Gym Map Advanced. The bundle also queries `allSubscriptionPlans`. Momentum's plan and which of these it has on are unknown (question 1).

## The data model in one picture

From [B], with what VEKT holds today beside it.

| Plastic | What it is | VEKT today |
|---|---|---|
| **Gym** | Name, slug, timezone (`date_tz`), address, photo/banner, climb types (bouldering 1, routes 2) each with a `stale_climb_threshold`, grading system (US, French, UIAA, US indoor; colour circuits, custom circuits, RIC), feature flags, Kaya settings. | `gyms`: slug, name, timezone, lat/lng, open hours, `config_json`, `floor_lines_json`, `pads_json` (traced pad floors). Plastic id and slug live in code (`packages/shared/src/gyms.ts`). No grading-system or feature settings. |
| **Gym map** | Layers ("sectors"), each with a 5:3 background image and the walls placed on it (`posX posY scaleX scaleY rotate`). | Read live [S] and turned into `walls.polyline_json` and climb pins. VEKT's own map (iso walls, pads, `walls.parts_json`, zones, Arch ribs) is already richer than Plastic's. |
| **Wall** | Name, slug, climb type, group name ("Section A"), anchors (start..end, routes), a drawn outline (`canvas_points`, `bg_canvas_points`, lanes, width, height), current set, set counts and dates. | `walls`: name, `source_id`, polyline, label, zone, parts, iso geometry, region, display order. No anchors, group name or staleness. |
| **WallSet** ("set") | One setting of one wall: name, date, notes, photo, its own copy of the wall map, and its climbs. A wall has one current set; old sets stay viewable. | `sets`: one row per setting with `fresh` / `turf` / `archived` status, `source_set_id`, start and end times. No name, notes or photo. |
| **Climb** | Grade, circuit (colour), custom circuit, status, setter ids, tags, risk / intensity / complexity scores, notes, position on the wall (`location`), anchor, gem, lead-only, benchmark, points, name, photo, video, date set, stripped flag. | `climbs`: grade label and number, grade source, hold colour (and second colour), pin x/y, set time, style tags, feature flag, `removed_at`, climber consensus grade and styles. No setter, status, notes, photo, name, risk/intensity/complexity, anchor or benchmark. |
| **Circuit** | A gym's colour: name, colour, second colour, and the grade range it covers (`grade_start_id`..`grade_end_id`). | Only the resulting hex is copied onto each climb. No circuit table. |
| **Grade** | Global list per climb type and grading system, with ordering. | Parsed to `V0`..`V17` labels and numbers. |
| **Tag** | Built-in and custom (Enterprise), each with a type (movement, grip, footwork, style, start, finish, boldness...), colour and icon. | `climbs.style_tags_json` from Plastic tag ids; climbers add their own in `climb_tags` (terrain, hold, movement). |
| **Setter** | A user with the Setter role at the gym: name, nickname, photo, slug. | Nothing. VEKT has climber accounts only. |

## Features, one by one

"Has it?" means whether VEKT has a matching piece today: **Yes**, **Part** or **No**.

### 1. Accounts, roles and permissions

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Sign-up and sign-in | Email + password accounts (`createUser` with names, nickname, terms), password reset, Google sign-in, a refresh-token session. | One Plastic login per person; the same login is their Kaya account. | [B][U][S] | **Part.** VEKT has better-auth with emailed code, magic link, Google and Apple, but no setter accounts. |
| Roles per gym | `userRolesForGym` / `updateUserRoles(gym_id, [{email, roles}])`. Role ids: Admin 1, Setter 2, Viewable 3, Event Coordinator 4, Moderator 5, Contributor 6, plus a Super role for Plastic staff. A person can hold several roles at several gyms. | A head setter or gym admin adds a setter by email and ticks their roles. | [B] | **No.** VEKT only has `OWNER_EMAILS`, a server setting that gates `/api/admin/*` (`requireOwner` in `apps/worker/src/auth.ts`). |
| What each role may do | Unknown. The bundle turns roles into flags (`isAdmin`, `isSetter`...) and climb cards show an "authorized" state, but the rules live on Plastic's server. | | [B] | Question 2. |
| Multi-gym setters | `gymsForSetter(user_id)`, `gymsForUser`, a default gym per user. | A setter who works at several gyms switches between them. | [B][S] | **Part.** VEKT has a gym picker and home gym for climbers. |

### 2. Gyms, areas, walls and sections

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Gym settings | Name, nickname, website, address, timezone, photos, member size, grading system, staleness threshold (weeks), feature toggles, delete gym. | Set once by the admin. | [B][U] | **Part.** `gyms` row, seeded by hand; no editing screen. |
| Walls | `createWall` / `updateWall` / `deleteWall`: name, climb type, group ("Section A"), anchor range, outline. | Admin adds walls as the gym changes. | [B][U] | **Part.** `walls` rows come from Plastic plus VEKT's own geometry imports. |
| Drawing a wall | Wall settings: trace an uploaded photo, draw the foreground and background shapes, mark lanes, crop. | Drawn once so climbs can be placed on it. | [U] | **Part.** VEKT draws walls from Plastic's outlines and its own traced pads/parts; no in-app drawing tool. |
| Gym map | `updateGymMap`: layers ("sectors") with a background image; walls placed and scaled on each layer. An embeddable public map (`GymMapEmbedView`, `checkGymMapEmbedAuth`, "Powered by"). | Admin builds it once; gyms embed it on their website. | [B][U] | **Yes, better.** VEKT's map is the product. No embed. |

### 3. Creating and editing climbs

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Create a climb | `createClimb(wall_set_id, grade_id, circuit_id, circuit_custom_id?, anchor?)`. Only grade and colour are required up front. | Tap the wall, pick grade and colour. Kaya's page says "a few taps" for grade, colour and setter. | [B][K] | **No.** Climbs only arrive from the Plastic sync. |
| Edit a climb | `updateClimb`: grade, colour, status, setters (several), competition categories, tags, risk / intensity / complexity, notes, position (`location`), gem, lead-only, stripped, date set, photo, video, anchor, points, name, benchmark. | Fill in details after setting: who set it, tags, position, photo. | [B] | **No.** |
| Position on the wall | "Select Climb Location": a point on the wall drawing, stored as `location`. Routes use an anchor number. | Tap where the climb starts. | [B][U][S] | **Yes (read).** `climbs.pin_x/pin_y` from Plastic's `location` placed on the gym map (`plastic/place.ts`). VEKT has no way to set it. |
| Bulk edit | `updateMultipleClimbs`, `deleteMultipleClimbs`. | Fix a batch at once. | [B] | **No.** |
| Climb status | Not set (1), three unnamed middle states (2–4), Complete (5), Checked off (6), Cut short (7). Status saves on its own ("Status Saved"); "Hide Completed" filters the wall. | Tracks a climb from planned to set to checked. | [B][U] | **No.** Question 3: what 2–4 are and how the crew uses them. |
| Photos and video | Climb photo and video; a set photo ("Add Photo of the WallSet"). | Photo of the set for records; beta video. | [B][U] | **No** for climbs. A separate session is adding climber beta video. |
| Tags | Built-in tag types (movement, grip, footwork, style, conditions, start, finish, boldness) and custom tags with icons (Enterprise). | Tag style when setting. | [B][U][S] | **Part.** VEKT reads Plastic tag ids into `style_tags_json`; climbers tag in `climb_tags`. |
| Climb placards | Printable climb cards ("Print Climb Cards", PDF) with layout choices (wide, narrow, small, circles, QR code) and toggles for logo, colour, gem, notes, setters, date, tags, border. Each card says to find beta and log it on Kaya. | Printed and hung at the start of each climb. | [B][U] | **No.** A QR card pointing at VEKT is an easy win. |

### 4. Publishing

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Pending set, then publish | A new set can be created ahead of time (`set_immediately: false`, "View Pending Set") and made live with "Set Wall Now" / "Publish Set". Climbers only see the current set. | Plan the wall while the old set is still up, then flip it on setting day. | [B][U] | **Part.** VEKT's `sets` already open a new set when one ends (`sets/fresh.ts`) and bank the old one; there is no draft state. |
| Real-time updates | GraphQL subscriptions: `onClimbAdded`, `onClimbUpdated`, `onClimbDeleted`, `onWallSetUpdated`, `wallSetCreated`, `onGymUpdated`. | Several setters edit the same wall at once. | [B] | **Part.** VEKT has a gym WebSocket room (`gym-room.ts`) for climbers. |
| New-set notifications | Kaya tells climbers when a wall is reset. | | [K] | **Yes.** VEKT's inbox and push already announce new sets. |

### 5. Stripping, retiring and wall resets

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Full reset | `createWallSet(name, wall_id, date, notes, distribution, set_immediately)`. The distribution is a count of climbs per colour ("Choose Grade Counts for each Color", "Use Current Set Counts"); Plastic creates that many blank climbs. Shows projected stats. | Plan the next set of a wall by colour counts. | [B][U] | **Part.** VEKT ends a set and banks it (`endSetAndBank`), then opens a new one, but only when the Plastic sync sees it. |
| Fill-in set | `addToWallSet`: add climbs by colour to the current set. | Top up a wall without a full reset. | [B][U] | **No.** |
| Strip climbs | Strip one or several climbs (`stripped` flag), or strip by colour, by tag or by anchor (`stripByColors`, `stripByTags`, `stripByAnchors`). | Take down all the blues, or every climb on anchors 4–6. | [B][U] | **Part.** VEKT marks `climbs.removed_at` when a climb leaves Plastic; no direct strip. |
| Delete a climb or set | `deleteClimb`, `deleteWallSet`. | Fix mistakes. | [B][U] | **No** (and VEKT never deletes climb rows: ascents and ledgers point at them). |
| Staleness | Each climb type has a staleness threshold in weeks; walls past it show a warning. | Know which walls are due. | [B][U] | **No.** VEKT knows each set's age (`sets.started_at`). |

### 6. Set schedule and planning

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Set dates | `gymSetDates`, `wallsetsForDate`, `wallsForDate`. The "Assignments" view shows every set planned for one date across the gym. | The day's plan on setting day. | [B][U] | **No.** |
| Future set dates | Plan sets on future dates (Enterprise). | Schedule the rotation ahead. | [U] | **No.** |
| Setting rotation targets | Listed on Kaya's page. | Keep walls turning over on time. | [K] | **No.** |

### 7. Setter assignment and workload

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Setters on a climb | `setter_ids` on each climb (several allowed); `settersForWallSet`. | Credit who set what. | [B] | **No.** |
| Assignments | Enterprise. The bundle shows only a set-per-date view and a climb status; how climbs are handed to setters is unclear. | | [U] | Question 4. |
| Setter productivity | Setter reports: total climbs set, dates set, walls set, gems, average climbs per set, per setter, setters per set, most-set grade and colour. Per-setter grade distribution (`distributionForGymSetters`). | Head setter reviews workload. | [B][U][K] | **No.** |

### 8. Grade distribution and other analytics

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Grade targets | Targets per grade for the gym (`updateGradeTargets`) and per wall (`updateGradeTargetsForWalls`), shown against the current distribution. | Keep the spread right when planning a reset. | [B][U] | **No.** |
| Current distribution | Grade and tag distribution for the gym, a set or a setter (`distributionForGymCurrent`, `distributionForWallSet`, `tagDistributionFor...`). | See what's on the walls now. | [B] | **Part.** VEKT has every live climb's grade and could chart it. |
| Engagement reports | Active users, ascents, sessions, videos, viewership, by grade; gender and climber-grade breakdowns; past 12 months. Download as PDF, JPEG or CSV. Enterprise. | Managers report to owners. | [B][U][K] | **Part.** VEKT has its own ascents, visits and sessions, but no gym-side report. |
| Climb-level activity | Per climb, wall or setter: viewers, loggers, ascents, average rating, video count and coverage, comment count, average grade and "stiffness" (how climbers grade it against the setter). | Spot sandbags and duds. | [B] | **Part.** VEKT locks a climber consensus grade per climb (`climbs.consensus_grade`, scouts). |
| Automated reports | Monthly emailed reports to gym contacts, multi-gym. | Hands-off monthly report. | [U] | **No.** |

### 9. Climber feedback and grades

| Feature | What it does | How setters use it | Evidence | VEKT has it? |
|---|---|---|---|---|
| Comments and ratings | `commentsForClimb`: rating, comment, climber's grade, height and gender; download as CSV. Kaya calls it a "digital comment card". | Read feedback on their own climbs. | [B][U][K] | **Part.** VEKT has reactions, session comments and scouting (grade offset + styles), but no setter view. |
| Community grade | Climbers' grades against the setter's ("stiffness"). | | [B][K] | **Yes.** Scouts' median grade locks into `consensus_grade`; the map shows it when the setter left a climb ungraded. |
| Hide grades or setters | Kaya settings: hide grades for 1–365 days or forever, hide setter names, private gym with an access code. | Let climbers try a new set without grades. | [B][U] | **No.** |

### 10. How Plastic feeds Kaya and other apps

| Feature | What it does | Evidence | VEKT has it? |
|---|---|---|---|
| Kaya reads the same database | Plastic and Kaya are one company and one platform: Kaya's gym page sells them together, and the Plastic settings screen for the climber app is literally titled "KAYA Settings". A climb is live in Kaya when its set is current. No export step is visible. | [K][U] | VEKT reads Plastic's GraphQL with the owner's login, every 90 min per gym. |
| Gym info menu in Kaya | Menu items for the gym's page in Kaya (links, text, submenus) and "gym meta" (hours, waiver, classes, membership). | [B][U] | **Part.** `gyms.open_hours_json`. |
| News posts | `createGymNewsPost`: posts shown on the gym's Kaya feed. | [B][K] | **No.** |
| Challenges and leagues | Solo or team challenges, categories, scoring types, attempt deductions, sandbag detection, leaderboards, USAC check, registration (Enterprise). | [B][U][K] | **Part.** VEKT's game (territory, leagues, bounties) covers some of this a different way. |
| Public map embed | An embeddable gym map for the gym's website. | [U] | **No.** |

### 11. Exports

| Feature | What it does | Evidence | VEKT has it? |
|---|---|---|---|
| Data export | CSV / Excel exports of setting data (Enterprise "Data Export"); comments CSV; report PDF and JPEG. | [U][K] | **Part.** VEKT has a climber's own JSON export (`/api/me/export`), nothing for gyms. |

## Weakness: Plastic on a phone

The owner, 2026-12-06: Plastic isn't an app on the App Store, and on a phone it's "this kind of terrible browser thing". Setters use it at the wall, often one-handed.

- **Browser only.** Plastic is a web app at `set.plastick.rocks`. There's no Plastic app in the App Store; Kaya is the climbers' app only. [owner]
- **Built desktop-first, shrunk down.** Kaya's page calls it "mobile-responsive" [K], but the code has three layout widths (phone, tablet from 600 px, desktop from 770 px) and some actions refuse to work on a phone: "Download Requires Desktop View". [U]
- **No app features.** A website can't do what an installed app does: no offline use on a wall with bad signal, no camera shortcut for set photos, no home-screen icon, no push to setters. [owner][U]

What this means for VEKT:

- **Design the setter tool for the phone first.** The 390 px layout is the main design and desktop comes second. Every step of the demo (pick a wall, create a climb, place it, publish, strip) has to work with one thumb.
- **Ship it through the App Store.** VEKT already has a Capacitor iOS shell (PR #25, `docs/superpowers/specs/2026-12-06-ios-app-store-design.md`), so the setter tool reuses that approach. The Stage 2 spec decides whether it ships as its own App Store app or as a setter mode inside the VEKT app, gives a recommendation, and lets the owner pick.

## What VEKT already does that Plastic doesn't

- A real map climbers use: iso walls, traced pads, wall parts, per-climb pins on the floor.
- Climbers' consensus grade and styles, locked per climb, with the setter's grade kept.
- Set lifecycle already wired to the game: ending a set banks territory, a new set opens fresh, inbox and push announce it.
- Sign-in with emailed code, Google and Apple, and an iOS shell.

## Key finding for Stage 2: the sync and VEKT-made climbs

From `apps/worker/src/sync/apply.ts` and `plan.ts`:

- The sync only looks at climbs and walls that have a `source_id` (lines 45–49). A climb made in VEKT (no `source_id`) is **not** marked removed by the next Plastic sync, and doesn't count toward a reset.
- But a Plastic reset of that wall **ends the set** the VEKT climb lives in, so it would be archived with it. And Plastic's climbs keep arriving next to VEKT's on the same wall.
- So Stage 2 needs a **per-gym source switch**: a gym is either Plastic-fed or VEKT-fed. When a gym switches to VEKT, the cron skips it (`syncTurn` already returns early for unseeded gyms; a second early return is the change), and its existing Plastic climbs become the starting data. Nothing else in the sync needs to change.
- Positions are stored in Plastic's gym-map coordinates today. VEKT-made climbs should use the same frame so `livePins` and the map need no change.

## Gaps against the five demo steps

| Demo step | What's missing |
|---|---|
| 1. Setter signs in to their own account; an admin adds setters | A setter account separate from climber accounts, a staff/role table per gym (admin, setter), an "add setter by email" action, and a setter sign-in page. better-auth's emailed code can carry it. |
| 2. Pick a gym and wall | A setter area listing the gyms they have a role at and their walls (the data is there: `gyms`, `walls`). |
| 3. Create a climb with grade, colour, position and setter | Climb columns for setter(s), status and created-by; a gym colour list (circuits); a write route; a wall view to tap a position on. |
| 4. Publish it; it shows on the climber map in place of Plastic | A draft vs live state on the climb (or a pending set), the per-gym source switch above, and the map reading VEKT-fed gyms the same way it reads synced ones. |
| 5. Strip or retire climbs | A strip action that sets `removed_at`, and a full reset that ends the set through `endSetAndBank` so territory banks the same way it does after a Plastic reset. |

All five steps are designed at 390 px first and run inside the Capacitor shell as well as the browser.

None of these block later work on the owner's complaints: the role table, circuits, set states and setter columns are the same pieces planning, targets and reports need.

## The owner's complaints (2026-12-06, first list)

From the owner, a Momentum setter. These are the starting list, not the whole of it ("there are far more"). They get worked through after the demo, and the demo's design must not block any of them.

1. **Tab after tab.** Everything, picking styles included, means going through the UI tab by tab. Clunky, not smooth, not intuitive.
2. **Breaks when several setters work at once.** With a team on it at the same time, things glitch and disappear. If two setters grab the same V7 at once it can delete someone's boulder.
3. **Placing dots needs a computer.** Putting a climb's position on the wall map doesn't work well on iOS.
4. **Zones are split up.** At Silver Street a crew works zones 21 and 22 at the same time, but each zone opens on its own. You flip between them to see who has what. There's no single page for the day.
5. **The crew can't see each other's picks.** A team of up to 15 setters needs to see at a glance which grades, colours and sections of wall each person has taken.
6. **The setter flow is inefficient.** Analytics and the grade bell charts matter and must stay, but the everyday setter flow is the main problem.

What the owner told us about how it works today:

- **Accounts are invite-only.** Setters can't sign up. The gym's admin, usually the head setter, adds people by email and onboards them.
- **Assignments page.** Once a zone or piece of wall is edited, it moves straight onto the assignments page. For the day, the head setter either hands each setter their boulders and colours, or leaves a blank slate so setters pick for themselves.
- **Plan and statuses: unknown.** The owner doesn't know Momentum's plan or what statuses 2–4 are called. They think Momentum and Movement, two of the biggest chains, are among Plastic's largest customers.

What this asks of VEKT's design, from the first demo on:

- **One live board per setting day.** Show every zone being set, who has which climb, grade and colour, on one phone screen.
- **Claim, don't overwrite.** Each climb slot belongs to one setter at a time, and the server refuses a second claim. Two setters can never delete each other's work, and every change reaches the others live.
- **Place a climb with one tap on the phone,** in the same flow as grade, colour and styles. No hopping between tabs.
- **Invite-only setter accounts** run by a gym admin.

## Questions still open

1. Which Plastic plan does Momentum have? Not known to the owner; it only matters for pricing VEKT against it.
2. What can a Setter do in Plastic that a Viewable user can't? VEKT will define its own roles anyway: admin (head setter) and setter.
3. What are statuses 2–4 called? Not known; VEKT will define its own climb states.

## Sources

- Plastic's web app bundle: `https://set.plastick.rocks/index-11950.js` and its chunks (names only).
- Kaya's gym page: <https://kayaclimb.com/forgyms>.
- VEKT: `apps/worker/src/plastic/*`, `apps/worker/src/sync/*`, `apps/worker/src/db/schema.ts`, `apps/worker/src/auth.ts`, `packages/shared/src/gyms.ts`.
