# Plastic, mapped from its own code: what a faithful rebuild needs

2026-12-09. Goal: a faithful rebuild of Plastic in VEKT's setter tool (`apps/web/src/setter`, `apps/worker/src/setter`). The owner then adds Momentum's own workflows on top.

This doc builds on the four Plastic notes already in this folder and doesn't repeat them:

- `2026-12-06-plastic-audit.md`: features and the data model, from operation names
- `2026-12-06-plastic-map.md`: screens and a setter's day
- `2026-12-07-plastic-age-colours.md`
- `2026-12-08-plastic-baseline-design.md`: what the baseline copied from the screens

The owner confirmed those notes, the crew-workflow memory and the 2026-12-09 crew notes are all of their workflow notes.

What's new here: those notes worked from names in the minified bundle and from looking at screens. This one works from Plastic's own source files. That settles most of their open questions. It also shows exactly how saving, publishing and dot placement work, and why setters lose each other's work.

## 1. How this was gathered

**Plastic's web app publishes its source maps.**

- `set.plastick.rocks/index-11950.js.map` and one map per lazy chunk are public; the server answers 200 to anyone.
- On 2026-12-09 the main bundle, its 155 lazy chunks and their 156 maps were downloaded to the session scratchpad.
- That yielded 563 first-party source files from **build 11950**, the same build that was live in the browser that day.

**Read only.** Nothing was sent to Plastic except page and script loads and the read queries its own pages make.

**No Plastic code is in this repo.**

- This doc records routes, file names, operation, argument and field names, and constant values.
- Behaviour is described in our own words.
- The recovered files stay in the scratchpad.
- Evidence is cited as Plastic's original path, for example `container/Wall/WallResetView.jsx`.

**Tools used:**

1. **REA static analysis.** REA's `analyze_javascript_application` ran on the 6 entry chunks (evidence `ev_89f133b3…`). It parsed them all but found no routes in the minified code ("coverage partial"). The source maps replace it as evidence. REA's `analyze_web_bundle` needs a CDP browser target and was not run.
2. **A GraphQL catalogue built from the recovered `graphql/` folder.**
   - 191 operations: queries, mutations and the 6 subscriptions, each with its arguments.
   - 42 fragments.
3. **Four readers, each covering one area of the source:**
   - the zone page and climb dialog, statuses, roles and concurrency
   - map, wall and dot drawing
   - reset, publish and Assignment
   - settings and reports
4. **A live check in the owner's signed-in Chrome, read only.** I opened Gym, a zone page and each of its tabs (Map, Wall, Gym, Setters, Tags, Photo), then Assignment and Map.
   - Opening a zone page sends about 17 GraphQL requests. Their bodies weren't visible; the code chunks it loaded (`getWallBySlug`, `getWallSet`, `getWallSetsForWall`, `getDistributionForWallset`, `getPlacardSettings`, `getGrades`) show they are reads.
   - I stayed on Silver Street on purpose. Opening another gym's page silently saves it as the user's default gym (`updateUserDefaultGym`, see §9).
   - No HAR was saved, no REA browser capture was run, and no token was read or recorded.
   - The four readers' full notes, with line numbers, are in the shared side-session notes folder under `plastic-rebuild-map-findings/`.
5. **VEKT's side** was read from `origin/main` at `e9fcc87f`: routes, worker handlers and migrations. `STATUS.md` was not used as evidence.

**Limits.**

- Server behaviour is not in the client. Examples: what a reset does to the old set's climbs, how Assignment matches sets to dates, whether the server refuses writes from view-only users, and the CSV columns.
- Data the server sends is not in the client either: status names, role names, the built-in tag list and grade names.
- These are marked **server** below.

**Verdicts in the tables:**

- **Match**: VEKT does what Plastic does.
- **Missing**: VEKT doesn't have it.
- **Differs**: VEKT has it but behaves differently. Where the owner chose the difference, the row says so.
- **Wrong**: VEKT's version contradicts Plastic with no decision behind it.

## 2. Open questions from earlier notes, now answered

| Question (where it was asked) | Answer from source | Evidence |
|---|---|---|
| What are statuses 2–4? (audit Q3, map §6) | The client never uses them. It hard-codes only 1 Not set, 5 Complete, 6 Checked off and 7 Cut short. Names, colours and descriptions arrive from the server (`allClimbStatuses { id name css_class description }`), so 2–4 may not exist at all. Live cards show "Checked Off". | `common/Definitions.js`, `graphql/query/climbStatus/` |
| What can each role do? (audit Q2) | Roles are Super −1, Admin 1, Setter 2, Viewable 3, Event Coordinator 4, Moderator 5, Contributor 6. In the client, **Setter and Viewable gate nothing**: a view-only user sees every edit, add, strip and reset button. Admin gates Settings, Reports, the wall-settings cog and Publish. Super (Plastic staff) gates wall drawing, the map editor and the feature switches. | `common/UserRole.js`, `component/App/Sidebar.jsx`, `container/Wall/SingleWallContainer.jsx` |
| What does "Set Wall Now" do? (map §3.2) | It isn't publish. It's the link shown on a wall with no set, and it opens the reset page. The publish button is **Publish Set**. | `SingleWallContainer.jsx` |
| How does publish work? | No set is stored as "pending". A set is "not live" whenever the wall points at a different set. Publish Set copies the wall and calls `updateWall` with that set's id. The wall settings page can do the same through Change Set → Save. | `SingleWallContainer.jsx` (`onPublishWallSet`), `container/Wall/WallSettingsView.jsx` |
| Zone page tabs not seen (baseline "Not seen") | **Map**: the wall drawing with dots. **Wall**: this set's grade × colour chart against wall targets. **Gym**: the whole gym's chart. **RIC** (if turned on). **Setters**: one card per setter with their climbs on this set. **Tags**: tag charts with tag-group pickers. **Photo**: the set photo. The chosen tab is remembered. | `SingleWallContainer.jsx`, live check |
| What is on the climb card ⋮? (baseline) | Three items: Print Climb Card; Delete, which is permanent; and Strip, which keeps the climb for stats. | `component/Climb/modals/SettingsModal/` |
| The filter panel (baseline) | On the wall it filters by Grade, Colour, Setter and Status. Rope walls add Lead and Anchor. The gym map's filter is much larger; see §5. | `component/Wall/WallSetFilterModal.jsx` |
| Does Plastic have a 3D view? | **None found in build 11950.** No 3D or WebGL library appears in any of the 3,514 source paths across all 156 maps. Everything is flat SVG. | source-map path list |
| What happens after OK on +? | `createClimb` runs with colour, grade and, on rope walls, anchor. The climb shows at once as Not set, with no setter and no position. | `SingleWallContainer.jsx` |
| Hidden grades (`v?`, `vIntro`, `vB`) | **Server.** The setter screens never ask for hidden grades. The live picker showed v?, vIntro, vB and v0–v13. | `graphql/query/grade/`, baseline screenshots |

## 3. Screens and routes

Every route in `container/App/Routes.jsx`. The router checks no roles; each page checks for itself.

| Route | Screen | Who sees it (client check) | VEKT |
|---|---|---|---|
| `/`, `/home`, `/gym/:gym/:climb_type?` | Gym overview | everyone; Download and Settings for admins | **Match** (Gym `?view=list`, `overview/GymOverview.tsx`) |
| `/map/:gym` | Gym map, routesetting view | everyone | **Differs**, by the owner's choice: a 3D map with tap-to-select (`GymScreen.tsx`, `GymFloorMap.tsx`) |
| `/map/:gym/edit` | Map editor | Super (button); the route itself has no check | **Part**: an admin can move, turn or redraw the line of a wall added in VEKT (`/setter/$gym/walls/$wall/line`). No sectors, photos or scaling; seeded walls stay read-only |
| `/embed/map/:id/:referrer` | Public embed | the gym's website | **Missing** (out of scope for the setter tool) |
| `/gym/:gym/wall/:wall[/set/:set[/climb/:climb]]` | Zone page; a climb URL opens its dialog | everyone | **Match** (`WallScreen.tsx`, `ClimbScreen.tsx`). VEKT has no `/set/` or `/climb/` deep link inside the zone page; it uses `?set=` and a separate climb page. |
| `/gym/:gym/wall/:wall/reset/:from_map?` | Reset (Full or Fill-in) | **everyone** | **Match** (`ResetScreen.tsx`) |
| `/gym/:gym/wall/:wall/settings` | Wall settings | admin via the cog; no page check | **Differs**: `admin/WallsAdminScreen.tsx` has rename, order, retire and add, but no set switching and no drawing |
| `/assignment/:gym` | Assignment | everyone | **Match** (`AssignmentScreen.tsx`) |
| `/setters/:gym` | Setters overview | everyone | **Wrong**: VEKT's sidebar "Setters" opens user management (`/users`). The per-setter cards live in Reports → Setters. |
| `/settings/gym\|colors\|circuits\|tags\|targets\|users\|placard\|kaya\|contacts/:gym` | Settings pages | admin | Gym, Colours, Targets, Users, Cards and Climber view are **Match** or **Differs** (§8); Circuits, Tags and Contacts are **Missing** |
| `/reports/basic\|full\|automated` | Reports | admin | **Differs** (§8) |
| `/news/:gym` | News posts | admin, event coordinator | **Missing** (out of scope) |
| `/profile/:user[/settings]` | Profile | everyone | **Missing** (VEKT has a profile menu only) |
| `/login`, `/register/:email?`, `/reset-password/:link?` | Accounts | n/a | **Differs**: VEKT signs in with an emailed code, so it has no passwords |
| `/challenges/*`, `/destination/*`, `/settings/billing`, `/new-gym`, a hidden UUID route | Challenges, guidebook, billing, gym creation, Plastic's staff gym list | — | Out of scope |

`container/GymMap/GymMapView.jsx` (the "Engagement" map) is loaded by the code but no route uses it. Ignore it.

## 4. Data model

From the fragments in `graphql/fragment/`. Shapes only.

**Climb** (`ClimbFields`)

- Grade and colour:
  - `grade_id`
  - `circuit_id`: the hold colour
  - `circuit_custom_id`
- Type and state:
  - `climb_status_id`
  - `climb_type_id`
- Ratings: `risk`, `intensity`, `complexity`, **each 1–5**
- Text and flags:
  - `notes`: up to 184 characters
  - `name`: up to 120 characters
  - `gem`
  - `lead`
  - `is_benchmark`
- Position:
  - `location`: "x,y", see §6
  - `anchor`
- Lifecycle:
  - `stripped`
  - `date_set`
- Media: `photo_url`, `thumbnail_url`, `video_url`, `video_thumbnail_url`
- People and categories:
  - `setter_ids`: a list, which can include `guest_<name>`
  - `competition_category_ids`
  - `tag_ids`
- Links: `wall_set_id`, `wall_id`
- `points`
- **No version or updated-at field.**

**WallSet**

- Details:
  - `name`
  - `date_created`
  - `notes`: up to 512 characters
  - `photo_url`
- Links:
  - `wall_id`
  - `competition_id`, `competition_round_id`
- Content:
  - `wall_map`: its own copy of the drawing
  - `climbs`
- No status field.

**Wall**

- Basics:
  - `name`, `slug`, `climb_type_id`
  - `group_name`: "Section A"
- Current set:
  - `wall_set_id`: this *is* the live set
  - `current_set_count`, `current_set_date`
  - `oldest_climb_date`, `newest_climb_date`
- Drawing (`wall_map`):
  - `canvas_points`
  - `bg_canvas_points`
  - `lanes`
  - `width`, `height`
- Anchors: `anchor_start`, `anchor_end`, `anchors`

**Gym**

- Settings per climb type (`climb_types[]`):
  - `stale_climb_threshold`, in weeks
  - `grade_type_id`
- Systems, as lists of climb types: colour circuits, custom circuits, RIC, French, UIAA, US-indoor
- KAYA settings:
  - `rp_hide_grade_days`, plus a rope copy
  - `rp_hide_setters`
  - `rp_private`
  - `rp_access_code`
- Eight `is_*_enabled` Enterprise switches
- `date_tz`, address and billing fields

**Circuit** (a hold colour)

- `name`, `color`, `color_secondary`
- `grade_start_id` / `grade_end_id`: used only when colour circuits are turned on

**CircuitCustom** has the same shape. It's a second grouping, not tied to hold colour.

**Tag**

- `name`, `color`
- `icon`: one of 24 Font Awesome names
- `tag_type_id`:
  - Custom 1, Movement 2, Grip 3, Footwork 4, General 5, Style 6
  - Conditions 7, Start 8, Finish 9 and Boldness 10 are unused at gyms

**Grade targets**

- Gym: `{grade_id, target}`
- Per wall: `{wall_id, targets[]}`

**PlacardSettings**

- `layout_type_id`, one of six layouts
- Seven show/hide flags, plus a `tags_enabled` that nothing uses

**Other**

- `GymMap.layers[]`: 1000 × 600, with `photo_url` and `walls[] {posX posY scaleX scaleY rotate}`
- `Contact` and `ReportConfig`, used by automated reports

**Live updates** are 6 subscriptions over a WebSocket:

- `climbAdded`, `climbUpdated` and `climbDeleted` for a set
- `wallSetUpdated` and `wallSetCreated`
- `gymUpdated`, used by the map

## 5. Feature by feature

### 5.1 Zone (wall) page (`SingleWallContainer.jsx`)

| Plastic | Evidence | VEKT |
|---|---|---|
| Title: the set name small, the wall name large. Icons: select, +, the settings cog (admin), reset (everyone), ⋮ | `SingleWallContainer.jsx` | **Differs**: the same icons, with reset moved into ⋮ (owner, 2026-12-08). No cog. |
| ⋮ on boulders: Print Climb Cards, Strip by Colors, Strip by Tags. Ropes add Strip by Anchors. The strip actions cover **the whole set**, never just a selection. | same | **Match** (`zone/zoneList.ts`). VEKT adds Reset, Fill-in, Planned set, Edit set and Delete set. |
| A progress bar along the top: climbs at status 5 or higher, out of all climbs | `component/Wall/SetProgressBar.jsx` | **Match** (`zone/ZoneParts.tsx` `ProgressBar`, PR 6) |
| Admin banners: "this set isn't live" with Publish Set, or "a newer set is waiting" with View Pending Set | `getLiveSetAlert` | **Differs**: Publish and "Publish the N finished" sit in the set picker |
| Tabs: Map, Wall, Gym, RIC, Setters, Tags, Photo | live check, source | **Missing**: VEKT's zone page is one long scroll, with no Wall, Gym, Setters or Tags charts |
| Set notes save themselves 10 s after typing stops or when the box loses focus | `component/Common/Form/TextAreaInput.jsx` | **Match** in content: VEKT has set notes (`setter_sets.notes`, edited through Edit set and `PUT /sets/:id`). How it saves was not compared. |
| Filter (Grade, Colour, Setter, Status; ropes add Lead and Anchor). Sort (Grade, Colour, Setter, Status, Date, Location across, Location up-down; ropes add Anchor and Lead) with Asc/Desc. Hide Completed (status ≥ 5). Climb count. Remembered per climb type, so the same filter carries to every wall. | `WallSetFilterModal.jsx`, `SingleWallContainer.jsx` | **Differs**: VEKT filters by grade, status, colour, setter and tag (grade and status added in PR 6; no Lead or Anchor for ropes), and sorts left to right, by grade, colour, status or date |
| Select mode: N selected, Select All, Deselect, ×, Edit Selected. Bulk delete, strip, print, plus a bulk edit that **replaces** the setter or tag list on every selected climb | `component/Common/List/MultiSelectOptions.jsx`, `ClimbModal` | **Match** (Tag, Strip, Delete, Edit). VEKT's bulk edit is atomic. VEKT adds **tag mode** (PR 4): pick one tag, then tap every climb that has it; each tap saves. |
| Climb card: | `component/Climb/ClimbCard.jsx` | **Differs**: VEKT's `ClimbCard.tsx` follows the layout but has no "Published to KAYA" footer and no RIC button |
| • a colour bar; set date with an age colour; grade | | |
| • small labels: anchor, Benchmark, points, RIC word, Lead, gem | | |
| • round buttons for tag, photo, location and RIC | | |
| • setter avatars (2, then "+N"); a status chip; ⋮ | | |
| • "Published to KAYA" when status is 5–7 | | |
| After a status change: an unplaced climb opens straight to **Location**. A finished climb with no tags opens to **Tags**. | `SingleWallContainer.jsx` | **Match** (PR 6, `zone/afterStatus.ts`): the climb page opens with that row open, also when the change was queued offline |

### 5.2 Climb dialog (`component/Climb/modals/ClimbModal/index.jsx`)

Rows in order:

1. Header: Date set, status chip, ⋮ (Print, Delete, Strip)
2. Colour / Circuit / Grade
3. Anchor (ropes)
4. Setter, with a guest setter (up to 10 characters)
5. Notes
6. Location
7. Media: image, video
8. Tags, grouped Custom, General, Movement, Grip, Footwork, Style
9. RIC, three 1–5 rows
10. Competition categories
11. Points
12. Benchmark ☐
13. Gem ☐
14. Name
15. Lead ☐ (ropes)
16. Comments & ratings: average stars, consensus grade, "soft / solid / hard", ascents, videos, and a paged table of each climber's comment, rating, grade, height and gender, with CSV download

| Plastic | VEKT |
|---|---|
| The rows above | **Match** for rows 1–7 and 11–14 (`climb/ClimbRows.tsx`); RIC is placed last by the owner's choice |
| RIC scored **1–5**, shown only when the gym turns RIC on | **Differs**: VEKT stores 0–3 (`ClimbEditSchema`). RIC looks switched off at Silver Street: the live zone page had no RIC tab and the cards had no RIC button. So this only matters if a gym uses RIC. |
| Tags: built-in groups plus the gym's own tags with icons | **Match** (PR 4): the gym's tags in Plastic's groups with their icons. VEKT's 18 skills are the built-ins. A key the gym doesn't have (a Plastic number, a removed tag) still shows on the climb and can be taken off |
| Comments & ratings row | **Part**: a read-only row on the climb page (PR 8) with counts only: sends, tries, consensus grade and the easier / as set / harder votes. No stars or comments, which VEKT doesn't collect |
| Competition categories | **Missing** (fine; no comps yet) |
| Solo / Collab setter picker (opened from the avatar on the card): Solo saves on tap, Collab saves on OK | **Match** (PR 6): the card's avatar opens the climb page at the Setter row, with a Solo / Collab switch. VEKT keeps its Save button (§6) |
| **No Save button. Every control saves itself:** | **Differs**: VEKT saves through a version-checked `PUT /climbs/:id`, which returns 409 when the climb is stale |
| • status, colour, grade, location, the checkboxes and date save on tap | |
| • name saves on **every keystroke** | |
| • setters and tags save after 0.5 s; anchor and points after 0.3 s; notes after 10 s | |
| • every save sends **the whole climb**, as it was when the dialog opened | |

### 5.3 Statuses

Plastic has seven statuses (zone page Filter → Status, checked read only at SST on 2026-12-09):

- **1 Not Set**
- **2 On the Wall**
- **3 Work in Progress**
- **4 Almost Complete**
- **5 Complete**
- **6 Checked Off**
- **7 Cut Short**

Anything at 5 or higher counts as done: it fills the progress bar, Hide Completed hides it, the card shows "Published to KAYA", and the map's "completed" filter includes it.

**VEKT: Differs, by the owner's choice.**

- VEKT stores 1–7 but offers only Not set and Complete, plus a Publish day button (round 4).
- Plastic's status filter does list 2–4 by name, so VEKT's "Status 2/3/4" labels for legacy values should use Plastic's names. It's a small gap: every Zone 7 card seen at SST on 2026-12-09 read Checked Off.

### 5.4 Reset, fill-in, publish and strip (`container/Wall/WallResetView.jsx`)

| Plastic | VEKT |
|---|---|
| **Full Reset** form: Name ("Dec 9 Set"), Set Date, an optional competition, **Set Immediately** (on by default), Setter Notes | **Match** (`ResetScreen.tsx`): new set, set now or keep pending |
| **Fill-in** form: Set Date, plus the set to add to (any of the last 10) | **Differs**: VEKT fills the pending or current set only |
| Counts grid: tap a colour swatch to get one − / + counter per grade for that colour. Plastic doesn't show a full grid. Use Current Set Counts, Clear All, Reset Colors (moves every count onto one colour such as "Unassigned"). | **Differs**: VEKT shows a full colour × grade grid (`CountGrid.tsx`). Clear all, Use current set counts and Reset colours **Match** (reset parity, 2026-12-09). VEKT has no "selected colour", so Reset colours has its own colour picker; it starts on "Unassigned" when the gym has it, else the first colour, as Plastic does. Unpainted climbs can't be planned, so Use current set counts leaves them out. |
| **Projected Stats**, worked out in the browser: | **Match** (`resetStats.ts`, checked against Plastic's Zone 6 on 2026-12-09: wall 6, gym 297; empty grid 291; Reset Colors then +1 V3 gives wall 7, gym 298). Targets **differ**: VEKT's are weights, so a grade's target is its share of the projected total (`expected`), and the verdict uses Plastic's thresholds on that. |
| • the wall's chart with wall targets | |
| • Show Previous Set, at 30 % | |
| • the gym's chart with this wall's old set taken out (full reset) or kept in (fill-in) | |
| • target verdicts: on target 0.85–1.15; warning past that; off target at ≤ 0.70 or ≥ 1.30 | |
| A future Set Date needs `is_set_date_enabled` | VEKT has no such switch: **Match** in spirit (the date is free) |
| Mutations: `createWallSet(name, wall_id, date, set_immediately, notes, distribution[{circuit, grades[{grade, count}]}], use_circuit_custom)` and `addToWallSet(wall_set_id, date, distribution)` | VEKT: `POST /walls/:id/sets`, `POST /sets/:id/fill` |
| **Publish Set** = `updateWall(wall_set_id)`. Several pending sets can exist. An old set opened by URL can also be published, which rolls the wall back. | **Differs**: one pending set per wall (a unique index). Publishing an old set isn't possible. VEKT's way is safer; keep it. |
| Strip one climb or a selection sets `stripped: true`, and the climb drops off the set view. Delete is separate and permanent. | **Match** (`strip.ts`; delete is soft, `deleted_at`) |
| Strip by colours, tags or anchors | **Match**: anchors on rope walls only, which is where Plastic shows them too |
| Set history: Wall Settings → Change Set / View a Set / Delete a Set; history paged 5 at a time | **Differs**: VEKT has a set picker and admin Delete set. It can't change which set is live. |
| Set photo (Photo tab, Save) | **Match** (`media/SetPhotos.tsx`, needs R2) |

### 5.5 Assignment (`container/Wall/MultiWallView.jsx`)

How Plastic's Assignment page works:

- A title of "Today ▾" opens a date list (`gymSetDates`, 5 at a time).
- Picking a date loads `wallsForDate` and `wallsetsForDate`.
- **One tab per wall** that has a set on that date. Each tab is the ordinary zone page, with Reset hidden.
- **Nothing assigns setters.** A setter takes a climb by adding themselves on that climb.
- The Enterprise lock adds an upsell panel on top of the page but still shows the page.
- How the server picks dates and sets: **server**.

**VEKT: Match** (`AssignmentScreen.tsx`). VEKT also has more than Plastic here: a day board with stretch claims, Plan a day and Publish day.

### 5.6 Map, walls and dots

Full detail is in the note sent to the `setter-dots-card` session (`side-session-notes/…/plastic-dots-from-source.md`).

| Plastic | Evidence | VEKT |
|---|---|---|
| A wall is drawn in a fixed **500 × 300** frame: | `container/Wall/WallSettingsView.jsx`, `component/Common/Canvas/util.js` | **Differs**: walls are 3D from `walls.polyline_json`, parts and iso geometry (owner) |
| • `canvas_points` = the outline; `bg_canvas_points` = the zone behind it ("x,y x,y …", closed by repeating the first point) | | |
| • `lanes` = "x1,y1,x2,y2" segments | | |
| • each set keeps its own copy | | |
| A climb's `location` is "x,y" in that frame. It's saved unrounded and cut to whole numbers when read. No location means no dot. OK without a tap saves "0,0" (a bug). | `util.js`, `LocationModal` | **Differs**: `pin_x` / `pin_y` are floor points in gym-plan coordinates. The sync already turns Plastic's `location` into these (`plastic/place.ts`). |
| A dot is a 19 px circle in the colour, with the second colour as its ring and the grade inside ("5." dropped). Text is white on dark colours (luma ≤ 179). Selected: a pink ring. While placing a climb, the others fade to 30 %. | `component/Wall/WallMapMarker.jsx`, `index-11950.css` | **Differs** on the wall page: dots float above the wall, left to right (`GradeDots.tsx`, owner 2026-12-08). **In flight** on the gym map: branch `claude/setter-map-dots-at-spots` (session `setter-dots-card`, 2 commits, unpushed) moves map marks to each climb's own spot, as Plastic does, and makes them squircle pills. |
| Dots go exactly where the setter taps. No snapping, no handling of overlaps. Anchors aren't tied to a position. | `ClickBox.jsx`, `WallMap.jsx` | **Differs**: VEKT places a dot on the wall face or the floor, auto-places climbs held in a stretch, and spreads unplaced climbs at publish |
| Gym map: | `component/GymMap/GymMap.jsx`, `MapTransformer.jsx` | **Match** for labels and age (`GymFloorMap.tsx`); **Differs** in being 3D |
| • layers ("sectors") of 1000 × 600 with an optional photo | | |
| • each wall placed with translate, rotate and scale | | |
| • labels: name, oldest–newest climb date, and an age badge (amber from 0.8 of the threshold, red from the threshold) | | |
| • wall shapes are **never** coloured by age | | |
| Tapping a wall on the map **adds it to the filter**, and the cards narrow to it. On a phone (< 770 px), dots show only at 2× zoom or more. | `container/GymMap/GymMapView2.jsx` | **Differs**: first tap picks a wall, second tap opens it (baseline) |
| Map ⋮: Print Climb Cards, Strip by Anchors/Colors/Tags (one call per set), Embed Map, Download Map (PDF, desktop only), Download Comments & Ratings (CSV) | same | **Part** (PR 9): Strip by colours and by tags across the walls the filter covers, the ones tinted on the map (every wall while it's off). **Missing**: print from the map, strip by anchors, the map PDF and the comments CSV |
| Map filter: | `component/GymMap/GymMapFilterModal.jsx` | **Part** (PR 9, `zone/zoneList.ts`): grade range (boulder and rope apart), date set, age per climb (labels not swapped), walls, setters, tags (must have all), benchmark, gem. Narrows the tinted walls, the dots and the cards; stays on per gym until cleared. **Missing**: colours, custom circuits, RIC, rating, ascents, comments, beta videos, grade accuracy, setter media, points, anchors, lead |
| • grade range, colours, custom circuits, date set | | |
| • staleness ("EXPIRED" and "EXPIRES SOON" are swapped in Plastic's code) | | |
| • walls, setters, tags (must have all), RIC ranges | | |
| • rating, ascents, comments, beta videos, grade accuracy | | |
| • setter media, benchmark, gem, points; anchors and lead | | |
| Map editor: add sectors with a photo, place walls, drag, scale with 8 handles, rotate (Shift snaps to 45°). Plastic staff only. | `container/GymMap/GymMapEditView.jsx` | **Part**: move and turn a VEKT-made wall’s line (`admin/WallLineScreen.tsx`); no sectors, photos, scaling or dragging |
| Drawing a wall: two polygons (background, then foreground), Shift for straight lines, clicks within 5 px close the shape, Undo, a photo to trace (not saved), Mark Lanes. **Plastic staff only**; gym staff are told to contact support. | `component/Wall/WallMapModal.jsx`, `Canvas/PolylineCanvas.jsx` | **Part**: an admin can add a wall by tapping its line (`admin/NewWallScreen.tsx`). An admin can also move, turn or redraw the line of a wall added in VEKT (`admin/WallLineScreen.tsx`); seeded walls’ shapes are not editable. |
| No 3D | source-map path list | VEKT has more here |

### 5.7 Roles, users and accounts

| Plastic | VEKT |
|---|---|
| 7 roles (§2). The client gates only Admin and Super. Setter and Viewable see the same edit controls. | **Differs**: admin and setter, both enforced by the server (`A/access.ts`). There's no view-only role; add one only if the owner wants it. |
| Users page: | **Match** (`UsersScreen.tsx`): add by email, change role, remove; you can't remove yourself. VEKT sends no invite email (sign-in by code lets a listed email in). |
| • rows of email, name and one toggle per role | |
| • Add User by search or a typed email | |
| • **one Save replaces the whole list** (`updateUserRoles`), so two admins saving at once overwrite each other | |
| • an unknown email gets an invite and signs up at `/register/:email` | |
| • you can't remove your own admin role (checked in the browser only) | |
| Sign-in by email and password through REST (`/api/user/login`). A refresh token in localStorage; an access token in memory, refreshed every 30 min and on focus. | **Differs**: emailed code |
| Default gym is saved on every visit to another gym | **Differs**: VEKT keeps no default gym, so switching saves nothing. Keep it that way. |
| Eight Enterprise switches, flipped by Plastic staff only | Not needed: VEKT has no paid tiers |

### 5.8 Settings, reports and printing

| Plastic | Evidence | VEKT |
|---|---|---|
| **Colours**: | `container/Settings/CircuitSettingsView.jsx` | **Match** (`ColorsScreen.tsx`), plus families and clash pairs |
| • per climb type: swatch with a second colour, name | | |
| • a grade range when circuits are turned on | | |
| • sorted by grade range, with no manual order | | |
| • preset palette, including "Unassigned" | | |
| • one Save replaces the whole list | | |
| **Custom circuits** (a second grouping, not hold colour) | `CircuitCustomSettingsView.jsx` | **Missing**. Momentum doesn't appear to use them (only colour circuits showed live). Confirm with the owner. |
| **Tags**: the gym's own tags, each with a name, colour and one of 24 icons; one Save replaces the list | `container/Settings/TagSettings.jsx` | **Match** (PR 4, `TagsScreen.tsx`): add, edit, remove per row, not one Save for the list. Removing a gym tag retires it. Built-ins keep their name and group. Only the 18 skills reach climbers |
| **Targets**: | `container/Settings/GradeTargetSettingsView.jsx` | **Match** for the screens (`TargetsScreen.tsx`). The warning and alert thresholds were not compared. |
| • gym chart with a Grade \| Target table | | |
| • a Walls dropdown for each wall's targets | | |
| • warning past ±15 %, alert past ±30 % | | |
| **Placards**: | `container/Settings/PlacardSettingsView.jsx`, `common/Pdf.js` | **Differs** (`data/CardsScreen.tsx`): VEKT has its own layouts, A4 or Letter, with a QR code to VEKT |
| • 6 layouts: QR Code, Wide, Slim, Small, Circle, Circle Small | | |
| • 7 toggles: logo, colour, gem, notes, setters, date, border | | |
| • built as a PDF in the browser, tiled on A4 | | |
| • the QR opens the climb in KAYA | | |
| • wall placards: one page per wall, with a QR to the wall | | |
| **KAYA settings**: | `container/Settings/RedpointSettingsView.jsx` | **Match** for hiding grades and setters (`data/ClimberViewSettings.tsx`), with Boulders and Ropes set separately (migration 0057). VEKT keeps its own encoding (0 shows, −1 hides always) and caps at 60 days, not 365. **Missing**: the gym info menu. |
| • hide grades per climb type: −1 always shows, 0 hides forever, N hides for N days (1–365) | | |
| • hide setters | | |
| • private gym with a code (staff only) | | |
| • the gym info menu (Hours & Info, Waiver, Classes, Membership, Custom; each a link, text or submenu) | | |
| **Gym settings**: | `container/Settings/GymSettingsView.jsx` | **Part** (`admin/GymSettingsScreen.tsx`): name, timezone, address and rotation. No grading-system or RIC switch, since VEKT is fixed to V and YDS. |
| • name, website, address, timezone, photos | | |
| • per climb type: turn on, colour circuits, custom circuits, RIC, grading system | | |
| • staleness threshold in weeks | | |
| **Setters page**: one card per setter with photo, climbs, RIC mini chart, most-set grade and colour, a grade × colour chart, gems per colour, and rating (admin or self) | `container/Setters/SettersView.jsx` | **Wrong place**: the stats exist in Reports → Setters, but the sidebar's Setters opens user management |
| **Basic report**, by date range, one gym or several: | `container/Report/ReportView.jsx` | **Part** (Reports → Setters, Spread): no start-vs-end comparison and no PDF |
| • climbs set, walls set, setters per set, climbs per setter | | |
| • most-set grade and colour | | |
| • start vs end charts | | |
| • per-setter table: climbs, gems, set days, climbs per set | | |
| • PDF built in the browser | | |
| **Engagement report** (12 months): | `container/Report/FullReportView.jsx` | **Part** (Engagement, Feedback tabs). No gender charts, which VEKT shouldn't add without a reason. |
| • active users, ascents, sessions, videos | | |
| • gender by grade | | |
| • a comments table | | |
| **Automated reports**: monthly or quarterly email to Contacts, past runs kept | `AutomatedReportsView.jsx` | **Part (sending off)**. Configs, contacts per config, a stored run per finished period and "Make it now" are built under Settings, Automated reports. Nothing is emailed: that needs an email provider, on hold under the no-paid-services rule. |
| **Export Setting Data**: | `container/Gym/GymView.jsx` | **Match** (`export/setting.csv`) |
| • CSV of the current set or a date range, one gym or several | | |
| • REST `/api/gym/export`; columns: **server** | | |
| **Gym overview**: | same | **Match** for the sections (`overview/GymOverview.tsx`). Sort order differs slightly. Plastic sorts the wall cards oldest set first (checked at SST, 2026-12-09). VEKT sorts by age against each wall's rotation, so the two orders match when every wall has the same rotation. |
| • stats and tags tabs | | |
| • the KAYA strip | | |
| • RIC section | | |
| • wall cards sorted **oldest first** | | |
| • setter cards | | |
| • first-run steps: contacts → colours → setters → walls | | |
| **News posts**, **Contacts** | `container/GymNewsPost/`, `ContactsSettingsView.jsx` | News posts **Missing** (out of scope for setting). Contacts **Part (sending off)**: the list is built, nothing is sent to it. |

## 6. Why setters lose work in Plastic (the owner's complaint, explained)

This is worked out from the client code. It wasn't reproduced live, because that would mean writing to Plastic.

1. **Every edit resends the whole climb, as it was when the dialog opened.**
   - Live updates from other setters refresh the card list, but never an open dialog.
   - So setter A toggling Gem writes back A's old copy of B's setter, status, position and tags.
2. **The "two setters grab the same V7" case.**
   - A reset makes empty placeholder climbs from the counts.
   - A and B open the same V7. A claims it, sets status, places it and adds tags. B then claims it from his stale dialog.
   - Result: one V7 record credited only to B, with A's work wiped, and the second V7 still empty. It looks as if a boulder was deleted.
3. **The API can't catch a stale save.** It has no version or timestamp field.
4. **Select mode deletes more than you think.**
   - With select mode on, ⋮ → Delete on one card deletes **every ticked climb**.
   - Climbs hidden by a filter or Hide Completed stay ticked.
5. **Save timers outlive the dialog.**
   - A setter or tag change made just before closing can be lost.
   - Or it can land on the next climb opened.
6. **Typed notes get wiped.** Any live update from someone else on the wall resets notes typed in the last 10 s.
7. **Name saves on every keystroke,** each time as a full-climb write.

**VEKT already avoids 1–3:**

- version-checked climb saves (409 when stale)
- stretch and climb claims, kept unique by database keys
- an atomic bulk edit

Whether VEKT's select mode can act on climbs hidden by a filter (item 4) was not checked.

Keep all of these through the rebuild. "Faithful" means the screens and flows, not these bugs.

- **A gap still open:** VEKT polls every 4–10 s instead of pushing updates. An open climb page can go stale and then hit 409. Make sure a 409 shows the setter the fresh climb with their change re-applied, not just an error.

## 7. What VEKT gets wrong or is missing, ranked

1. **Move a climb to another wall** (crew notes 2026-12-09, item 1).
   - Plastic can't do this either: `updateClimb` takes no `wall_id`.
   - VEKT's `ClimbEditSchema` has no `wallId` either.
   - This is the crew's biggest ask, and the first thing to add beyond Plastic.
2. **Zone page tabs.** Wall, Gym, Setters, Tags and Photo are how setters check the spread while they set. VEKT has the data but not the tabs.
3. **Setters page in the wrong place.** In Plastic, the sidebar's Setters opens setter stats. On `main`, VEKT's opens user management. A fix is already built on branch `claude/setter-setters-page-e1fa8e` (3 commits, unpushed; note `plastic-baseline-setters-page.md`). It waits on the owner's review, not on new work.
4. **Tags.** Done in PR 4 (gym tags and tag mode).
   - The gap it closed: VEKT had no gym tags, no tag groups and no icons.
   - The live gym has about 30 custom tags (Crimps, Slopers, Two-handed Start, League Boulder, Zero-G 2025 …) next to Plastic's Movement, Grip and Footwork groups.
   - VEKT's fixed 18 skills couldn't hold "League Boulder" or "Zero-G 2025". Each gym now has its own tags in Plastic's groups, with a colour and icon, next to the 18 built-ins.
5. **Comments & ratings on a climb.** Done in PR 8 as a read-only row of counts: sends, tries, consensus grade and the easier / as set / harder grade votes. VEKT has no stars or per-climb comments to show.
6. **Smaller gaps:**
   - the progress bar
   - the auto-prompts after a status change
   - "Use Current Set Counts" / "Reset Colors" on reset
   - the larger map filter
   - strip from the map
   - Solo / Collab setters
   - status and grade filters on the zone page
   - rope-specific hide-grade days
   - the KAYA gym menu
7. **Admin-only gaps:**
   - Wall-shape editing and the map editor are missing. Plastic staff do these, not gym staff.
   - Automated email reports are missing and blocked on email sending.
8. **RIC scale** (only if a gym turns RIC on). VEKT uses 0–3; Plastic uses 1–5. **Dropped (2026-12-09):** RIC is off at SST: no RIC tab on the zone page and no RIC section in the map filter. The owner confirmed Momentum doesn't use RIC at any gym (2026-12-09).

## 8. Build order (small PRs, one session each)

Each PR is about half a day, phone-first, and checked in the browser at 390 px and on desktop.

| # | PR | Files (VEKT) | Done when |
|---|---|---|---|
| 1 | **Move a climb to another wall.** A Wall row in the climb dialog moves a climb within today's sets. | `S/setter.ts` (`wallId` on the edit), `A/climbs.ts`, `W/climb/ClimbRows.tsx` | A climb on Hummingbird 13 moves to 12 and keeps its setter, status and tags. Its pin is cleared for re-placing. Version-checked. |
| 2 | **Zone page tabs**: Map · Wall · Gym · Setters · Tags · Photo, the chosen tab remembered. | `W/WallScreen.tsx`, a new `W/zone/ZoneTabs.tsx`, reusing `SpreadChart`, `overview/*`, `media/SetPhotos` | Each tab shows what §5.1 lists, from existing reads |
| 3 | **Setters page**: already built on `claude/setter-setters-page-e1fa8e`. Review it and open its PR, adding the stats it lacks if wanted (gems per colour, rating). | that branch | The owner approves the branch |
| 4 | **Gym tags**: | a migration (`setter_tags`), `A/` tags routes, `W/TagsScreen.tsx`, `ClimbRows` | A gym can add "League Boulder" and pick it on a climb |
| | • a tags table with type groups (General, Movement, Grip, Footwork, Style, Custom), colour and icon | | |
| | • the dialog's Tags row is grouped | | |
| | • VEKT's 18 skills become the built-in set | | |
| 5 | ~~**RIC 1–5**~~ **Dropped 2026-12-09:** RIC is off at SST (§7 item 8). The owner confirmed Momentum doesn't use RIC at any gym. | | |
| 6 | **Zone page polish**: progress bar; status and grade filters; Location/Tags prompts after a status change; Solo/Collab setter picker | `W/WallScreen.tsx`, `zone/*`, `ClimbRows` | Matches §5.1 rows marked Missing |
| 7 | **Reset parity** (done 2026-12-09, branch `claude/setter-reset-parity-b099fd`): "Use Current Set Counts", "Reset Colors", projected wall and gym charts with targets and Show Previous Set | `W/ResetScreen.tsx`, `CountGrid.tsx` | Same numbers as Plastic's Projected Stats for the same counts |
| 8 | **Comments & ratings row** (read only), from VEKT's ascents, scouts and reactions: stars only if VEKT adds ratings; consensus grade and soft/solid/hard now | `ClimbRows`, `A/feedback.ts` | The row shows on a climb with ascents |
| 9 | **Map filter and map ⋮**: grade range, date set, age, walls, setters, tags, gem, benchmark; strip by colour or tag across the walls in the filter | `W/GymScreen.tsx`, `zone/zoneList.ts` | Filters narrow the cards and dots |
| 10 | **Climber view parity**: separate hide-grade days for boulders and ropes | `A/climberView.ts`, a migration | Matches §5.8 |
| 11 | **Change the live set** from wall settings (roll back to an older set), admin only, with a confirm | `A/sets.ts`, `W/admin/*` | An admin can put the previous set back up |
| Later | Wall-shape editor, map editor, automated reports (needs email), the KAYA gym menu, contacts, news posts | | Owner decides |

Order notes:

- **In flight, don't collide:** `setter-dots-card` (`claude/setter-map-dots-at-spots`) touches `GymFloorMap.tsx`, `WallView3D.tsx` and `GradeDots.tsx`. PRs 2, 6 and 9 touch `WallScreen.tsx` and `GymScreen.tsx`, so start them after that branch lands. The zone-page, climb-dialog and map-page baseline branches have no commits beyond `main`.

- 1 comes first because the crew asked for it and nobody else is touching that code.
- 2 and 3 are the biggest "this doesn't feel like Plastic" gaps.
- 4 and 5 change stored data, so they should land before setters build up history in VEKT.

## 9. Things not to copy from Plastic

- **Whole-object saves with no version check**, and dialogs that never refresh (§6).
- **Saving the default gym on every gym visit.**
  - It's a write the user never asked for, and it fires repeatedly.
  - Any live comparison done in a VEKT session must also stay on the default gym.
- **Save-replaces-the-whole-list** on users, colours, tags and targets.
  - Two admins saving at once overwrite each other.
  - VEKT's per-row routes are better.
- **Location OK with no tap saves "0,0".**
- **The map filter's "EXPIRED" and "EXPIRES SOON" labels are swapped.**
- **Select mode acts on hidden climbs.**

## 10. Still unknown (server side)

Settled by looking at Plastic read only (SST, the default gym, 2026-12-09):

- **Status names:** all seven are in §5.3.
- **Built-in tags:** four groups.
  - Grip: Crimp, Pocket, Jug, Sloper, Pinch, Volume, No Grips, Jam.
  - Footwork: Edge, Smear, Heel, Toe Down, Cam, Bicycle, No Feet, Kneebar, Toe Hook.
  - Movement: Lift, Yard, Compress, Layback, Offwidth, Mantel, Stem, Press, Jump, Coordination, Run, Lockoff, Rock Over.
  - Style: Tension, Power, Techy, Enduro, Morpho.
  - SST also has 25 custom tags of its own.
- **`gymSetDates`:** lists the dates walls were set, newest first, 5 at a time with Load More. A day with no set shows "No Sets Available".

Still unknown:

- What a full reset or a publish does to the old set's climbs: are they marked stripped, or do they just stop counting? Can't be seen without a write.
- How `wallsForDate` and `wallsetsForDate` pick walls.
- Whether the server refuses edits from view-only users, and the role display names. The owner's account isn't an admin at SST, so there's no Settings or Users page to read, and a refusal would need a write.
- The CSV columns. Seeing them needs a download.
- What the automated report emails contain.
- Memorial and Katy. Opening another gym saves it as the default gym, which is a write.

None of these block the build order above. Where a PR needs one, it should look in the live app (read only, default gym only) or ask the owner.

## Appendix A. GraphQL operations in scope (build 11950)

From Plastic's `graphql/` folder: 191 operations, 122 of them in scope. Each line gives the name, its arguments, and the fragment it returns. Left out: challenges, competitions, outdoor and guidebook, billing, and destination roles. VEKT must never send a mutation to Plastic; these are recorded only to rebuild the same actions in VEKT.

### Queries
- `circuitsForCompetition` ($competition_id: ID!) → CircuitFields
- `circuitsForGym` ($gym_id: ID!, $climb_type_id: ID) → CircuitFields
- `circuitsForWallSet` ($wall_set_id: ID!) → CircuitFields
- `circuitCustomsForGym` ($gym_id: ID!, $climb_type_id: ID) → CircuitCustomFields
- `circuitCustomsForWallSet` ($wall_set_id: ID!) → CircuitCustomFields
- `commentsForClimb` ($climb_id: ID!, $offset: Int!, $count: Int!)
- `commentsForGyms` ($gym_ids: [ID]!, $offset: Int!, $count: Int!)
- `allClimbStatuses` ()
- `allClimbTypes` ()
- `contactsForGym` ($gym_id: ID!, $offset: Int!, $count: Int!) → ContactFields
- `engagementStatsDistributionForGymAscents` ($gym_ids: [ID]!) → EngagementStatsDistributionFields
- `engagementStatsDistributionForGymLoggers` ($gym_ids: [ID]!) → EngagementStatsDistributionFields
- `engagementStatsDistributionForGymSessions` ($gym_ids: [ID]!) → EngagementStatsDistributionFields
- `engagementStatsDistributionForGymVideos` ($gym_ids: [ID]!) → EngagementStatsDistributionFields
- `engagementStatsDistributionForGymViewership` ($gym_ids: [ID]!) → EngagementStatsDistributionFields
- `allGenders` ()
- `genderStatsDistributionForGymAscentUsers` ($gym_ids: [ID]!, $climb_type_id: ID!) → GenderStatsDistributionFields
- `genderStatsDistributionForGymAscents` ($gym_ids: [ID]!, $climb_type_id: ID!) → GenderStatsDistributionFields
- `allGrades` ($climb_type_id: ID, $grade_type_id: ID, $embed_auth: String, $show_hidden_grades: Boolean)
- `gradeTargets` ($gym_id: ID!) → GradeTargetFields
- `wallGradeTargets` ($wall_id: ID!) → GradeTargetFields
- `wallGradeTargetsForGym` ($gym_id: ID!) → GradeTargetFields
- `gym` ($id: ID, $embed_auth: String) → GymFields
- `gymBySlug` ($slug: String!) → GymFields
- `gymSetDates` ($id: ID!, $offset: Int!, $count: Int!)
- `gymsForChallenge` ($challenge_id: ID!)
- `gymsForSetter` ($user_id: ID!)
- `gymsForUser` ()
- `placardSettings` ($gym_id: ID!) → PlacardSettingsFields
- `checkGymMapEmbedAuth` ($gym_id: ID!, $referrer: String!)
- `gymMap` ($gym_id: ID, $embed_auth: String) → GymMapFields
- `gymMetaCategories` ()
- `gymMetaItems` ($gym_id: ID!)
- `gymMetaTypes` ()
- `gymNewsPosts` ($gym_id: ID!, $offset: Int, $count: Int) → GymNewsPostFields
- `userActivityForClimbsGymCurrent` ($gym_id: ID!, $climb_type_id: ID) → GymUserActivityFields
- `userActivityForGym` ($gym_id: ID!, $climb_type_id: ID, $date_start: DateTime, $date_end: DateTime) → GymUserActivityFields
- `userActivityForSettersGym` ($ids: [ID], $gym_id: ID!, $climb_type_id: ID) → GymUserActivityFields
- `userActivityForSettersGymCurrent` ($gym_id: ID!, $climb_type_id: ID) → GymUserActivityFields
- `userActivityForWalls` ($gym_id: ID!, $climb_type_id: ID) → GymUserActivityFields
- `circuitsLink` ()
- `ricLink` ()
- `terms` ()
- `singleReport` ($gym_id: ID!, $climb_type_id: ID!, $start_date: DateTime!, $end_date: DateTime!) → SingleReportFields
- `reportConfigsForUser` ($gym_id: ID!, $offset: Int!, $count: Int!) → ReportConfigFields
- `runsForReportConfig` ($id: ID!, $offset: Int!, $count: Int!) → ReportRunFields
- `allRoles` ()
- `userRole` ($gym_id: ID!)
- `userRolesForGym` ($gym_id: ID!)
- `isSuper` ()
- `settersForGym` ($gym_id: ID!) → SetterFields
- `settersForWallSet` ($wall_set_id: ID!) → SetterFields
- `distributionForGymSetters` ($gym_id: ID!, $climb_type_id: ID!) → SetterStatsFields
- `distributionForGymSettersCurrent` ($gym_id: ID!, $climb_type_id: ID!) → SetterStatsFields
- `distributionForWallSetSetters` ($wall_set_id: ID!) → SetterStatsFields
- `distributionForGymCurrent` ($gym_id: ID!, $climb_type_id: ID!, $filter_lead: Int) → StatsDistributionFields
- `distributionForGymCurrent` ($gym_id: ID!, $climb_type_id: ID!, $hide_color_ids: [ID]) → StatsDistributionFields
- `distributionForGymUser` ($gym_id: ID!, $climb_type_id: ID!, $user_id: ID!) → StatsDistributionFields
- `distributionForWallSet` ($wall_set_id: ID!, $filter_lead: Int) → StatsDistributionFields
- `allTags` () → TagFields
- `tags` ($gym_id: ID!, $include_global: Boolean) → TagFields
- `tagDistributionForGymCurrent` ($gym_id: ID!, $climb_type_id: ID!) → TagStatsDistributionFields
- `tagDistributionForWallSet` ($wall_set_id: ID!) → TagStatsDistributionFields
- `user` () → UserFields
- `userBySlug` ($slug: String!) → UserFields
- `userSearch` ($term: String!)
- `userStats` ($user_id: ID!)
- `wallBySlug` ($gym_id: ID!, $slug: String!) → WallFields
- `wallsForDate` ($gym_id: ID!, $date: DateTime!) → WallFields
- `wallsForGym` ($gym_id: ID, $embed_auth: String) → WallFields
- `wallsForGym` ($gym_id: ID, $embed_auth: String) → WallFullFields
- `wallGroupNameSearch` ($gym_id: ID!, $term: String, $climb_type_id: ID!)
- `wallset` ($id: ID!) → WallSetFields
- `wallsetsForDate` ($gym_id: ID!, $date: DateTime!) → WallSetFields
- `wallsetsForWall` ($wall_id: ID!, $offset: Int!, $count: Int!) → WallSetFields
### Mutations
- `updateCircuitsForGym` ($gym_id: ID!, $circuits: [CircuitInput]!) → CircuitFields
- `updateCircuitCustomsForGym` ($gym_id: ID!, $circuit_customs: [CircuitCustomInput]!) → CircuitCustomFields
- `createClimb` ($wall_set_id: ID!, $grade_id: ID!, $circuit_id: ID!, $circuit_custom_id: ID, $anchor: Int) → ClimbFields
- `deleteClimb` ($id: ID!) → ClimbFields
- `deleteMultipleClimbs` ($ids: [ID]!) → ClimbFields
- `updateClimb` ($id: ID!, $grade_id: ID!, $circuit_id: ID!, $circuit_custom_id: ID, $climb_status_id: ID!, $setter_ids: [ID]!, $competition_category_ids: [ID]!, $tag_ids: [ID]!, $risk: Int!, $intensity: Int!, $complexity: Int!, $notes: String, $location: String, $gem: Boolean, $lead: Boolean, $stripped: Boolean, $date_set: DateTime, $photo_url: String, $video_url: String, $anchor: Int, $points: Int, $name: String, $is_benchmark: Boolean) → ClimbFields
- `updateMultipleClimbs` ($ids: [ID]!, $grade_id: ID, $circuit_id: ID, $circuit_custom_id: ID, $climb_status_id: ID, $setter_ids: [ID], $competition_category_ids: [ID], $tag_ids: [ID], $risk: Int, $intensity: Int, $complexity: Int, $gem: Boolean, $lead: Boolean, $stripped: Boolean, $date_set: DateTime, $anchor: Int, $points: Int, $is_benchmark: Boolean) → ClimbFields
- `createContact` ($fname: String!, $lname: String!, $email: String!, $role: String!, $gym_ids: [ID]!) → ContactFields
- `deleteContact` ($id: ID!) → ContactFields
- `updateContact` ($id: ID!, $role: String!, $gym_ids: [ID]!) → ContactFields
- `updateGradeTargets` ($gym_id: ID!, $grade_targets: [GradeTargetInput]!)
- `updateGradeTargetsForWalls` ($gym_id: ID!, $wall_grade_targets: [WallGradeTargetsInput]!) → GradeTargetFields
- `createGym` ($name: String!, $website: String!, $nickname: String, $subscription_plan_id: ID, $climb_type_ids: [ID]!, $circuit_climb_type_ids: [ID]!, $circuit_custom_climb_type_ids: [ID]!, $ric_climb_type_ids: [ID]!, $french_climb_type_ids: [ID]!, $uiaa_climb_type_ids: [ID]!, $us_indoor_climb_type_ids: [ID]!, $terms_accepted: Boolean!, $terms_kv_id: ID!, $date_tz: String, $address: String, $city: String, $postal_code: String, $region: String, $country: String, $is_official: Boolean, $member_size: Int) → GymFields
- `deleteGym` ($id: ID!) → GymFields
- `editGym` ($id: ID!, $name: String!, $website: String!, $nickname: String, $photo_url: String, $climb_types: [GymClimbTypeInput]!, $date_tz: String, $address: String, $city: String, $postal_code: String, $region: String, $country: String, $banner_photo_url: String, $is_official: Boolean, $report_embed_url: String, $is_assignments_enabled: Boolean, $is_set_date_enabled: Boolean, $is_custom_tags_enabled: Boolean, $is_gym_map_enabled: Boolean, $is_challenges_enabled: Boolean, $is_setting_reports_enabled: Boolean, $is_engagement_reports_enabled: Boolean, $is_data_export_enabled: Boolean, $member_size: Int,) → GymFields
- `updatePlacardSettings` ($gym_id: ID!, $layout_type_id: ID, $logo_enabled: Boolean, $color_enabled: Boolean, $gem_enabled: Boolean, $notes_enabled: Boolean, $setters_enabled: Boolean, $date_enabled: Boolean, $tags_enabled: Boolean, $border_enabled: Boolean) → PlacardSettingsFields
- `updateRedpointSettings` ($gym_id: ID!, $rp_private: Boolean!, $rp_access_code: String, $rp_hide_grade_days: Int, $rp_hide_grade_days_routes: Int, $rp_hide_setters: Boolean) → GymFields
- `updateGymMap` ($gym_id: ID!, $layers: [GymMapLayerInput]!) → GymMapFields
- `updateGymMetaItems` ($gym_id: ID!, $newItems: [GymMetaItemInput], $deletedItems: [ID])
- `createGymNewsPost` ($gym_ids: [ID]!, $text: String!) → GymNewsPostFields
- `deleteGymNewsPost` ($id: ID!) → GymNewsPostFields
- `createReportConfig` ($name: String!, $gym_ids: [ID]!, $report_type_id: ID!, $contact_ids: [ID]!) → ReportConfigFields
- `deleteReportConfig` ($id: ID!) → ReportConfigFields
- `updateReportConfig` ($id: ID!, $name: String!, $gym_ids: [ID]!, $cadence_id: ID!, $contact_ids: [ID]!) → ReportConfigFields
- `updateUserRoles` ($gym_id: ID!, $user_roles: [UserRoleInput])
- `updateTags` ($gym_id: ID!, $tags: [TagInput]!) → TagFields
- `createUser` ($email: String!, $password: String!, $fname: String!, $lname: String!, $nickname: String, $terms_accepted: Boolean!, $terms_kv_id: ID!) → UserFields
- `deleteUser` ($id: ID!) → UserFields
- `updateUser` ($email: String!, $password: String, $newPassword: String, $fname: String!, $lname: String!, $nickname: String, $photo_url: String, $bio: String) → UserFields
- `updateUserDefaultGym` ($gym_slug: String!)
- `createWall` ($gym_id: ID!, $name: String!, $climb_type_id: ID!, $canvas_points: String, $lanes: String, $height: Int, $width: Int, $anchor_start: Int, $anchor_end: Int) → WallFields
- `deleteWall` ($id: ID!) → WallFields
- `updateWall` ($id: ID!, $name: String!, $wall_set_id: ID, $canvas_points: String, $bg_canvas_points: String, $lanes: String, $height: Int, $width: Int, $anchor_start: Int, $anchor_end: Int, $group_name: String) → WallFields
- `addToWallSet` ($wall_set_id: ID!, $date: DateTime, $distribution: [WallSetResetCircuit]!, $use_circuit_custom: Boolean) → WallSetFields
- `createWallSet` ($name: String!, $wall_id: ID!, $competition_id: ID, $competition_round_id: ID, $set_immediately: Boolean!, $date: DateTime, $notes: String, $distribution: [WallSetResetCircuit]!, $use_circuit_custom: Boolean) → WallSetFields
- `deleteWallSet` ($id: ID!) → WallSetFields
- `stripByAnchors` ($wall_set_id: ID!, $anchors: [Int]) → WallSetFields
- `stripByColors` ($wall_set_id: ID!, $circuit_ids: [ID]) → WallSetFields
- `stripByTags` ($wall_set_id: ID!, $tag_ids: [ID]) → WallSetFields
- `updateWallSetNotes` ($id: ID!, $notes: String)
- `updateWallSetPhoto` ($id: ID!, $photo_url: String)
### Subscriptions
- `climbAdded` ($wall_set_id: ID!) → ClimbFields
- `climbDeleted` ($wall_set_id: ID!) → ClimbFields
- `climbUpdated` ($wall_set_id: ID!) → ClimbFields
- `gymUpdated` ($gym_id: ID!) → ClimbFields
- `wallSetCreated` ($wall_id: ID!) → WallSetFields
- `wallSetUpdated` ($wall_set_id: ID!) → WallSetFields

## Appendix B. Fragment fields

Fragments that §4 does not already list in full.

- **CircuitFields** on Circuit: id name color color_secondary grades { id name grade_type_id } grade_start_id grade_end_id climb_type_id gym_id competition_id
- **CircuitCustomFields** on CircuitCustom: id name color color_secondary grades { id name grade_type_id } grade_start_id grade_end_id climb_type_id gym_id
- **ClimbFields** on Climb: id grade_id circuit_id circuit_custom_id climb_status_id climb_type_id risk intensity complexity notes location gem lead anchor stripped photo_url thumbnail_url video_url video_thumbnail_url date_set setter_ids competition_category_ids tag_ids wall_set_id wall_id points name is_benchmark optimistic @client
- **ClimbBasicFields** on Climb: id name grade_id climb_type_id risk intensity complexity notes location gem lead anchor stripped photo_url thumbnail_url video_url video_thumbnail_url date_set points
- **ContactFields** on Contact: id fname lname email role gym_ids
- **EngagementStatsDistributionFields** on EngagementStatsDistribution: gym_id gym_name total_count data { count date }
- **GenderStatsDistributionFields** on GenderStatsDistribution: data { name total_count male_count female_count nonbinary_count undisclosed_count }
- **GradeTargetFields** on GradeTarget: id grade_id target
- **GymFields** on Gym: id name website nickname slug photo_url thumbnail_url subscription_plan { id name } created_by date_created climb_types { id name grade_type_id stale_climb_threshold } circuit_climb_type_ids circuit_custom_climb_type_ids ric_climb_type_ids french_climb_type_ids uiaa_climb_type_ids us_indoor_climb_type_ids user_payment_id next_billing_date last_bill_paid trial_end subscription_status rp_enabled rp_private rp_access_code rp_hide_grade_days rp_hide_grade_days_routes rp_hide_setters billing_status trial_end_date delinquent_date date_tz rp_challenges_enabled address city postal_code region country banner_photo_url is_official report_embed_url ascent_count is_assignments_enabled is_set_date_enabled is_custom_tags_enabled is_gym_map_enabled is_challenges_enabled is_setting_reports_enabled is_engagement_reports_enabled is_data_export_enabled qbo_customer_id member_size
- **GymMapFields** on GymMap: id layers { id climb_type_id name height width walls { id wall_id posX posY scaleX scaleY rotate gym_map_layer_id } photo_url }
- **GymUserActivityFields** on GymUserActivity: id entity_primary_id viewer_count logger_count ascent_count avg_rating video_count video_coverage comment_count avg_grade_ordering avg_grade_stiffness
- **PlacardSettingsFields** on PlacardSettings: id gym_id layout_type_id logo_enabled color_enabled gem_enabled notes_enabled setters_enabled date_enabled tags_enabled border_enabled
- **ReportConfigFields** on ReportConfig: id name gym_ids report_type_id contacts { ...ContactFields }
- **ReportRunFields** on ReportRun: id html date_created
- **SetterFields** on Setter: id fname lname nickname photo_url thumbnail_url slug
- **SetterStatsFields** on SetterStats: id setter { ...SetterFields } stats { ...StatsDistributionFields }
- **SingleReportFields** on SingleReport: id gym_id climb_type_id start_date end_date start_stats { ...StatsDistributionFields } end_stats { ...StatsDistributionFields } total_climbs total_walls_set avg_setters_per_set avg_climbs_per_setter most_set_grade_id most_set_color_id, setters { id gym_id setter_id climb_type_id name start_date end_date total_climbs total_walls_set total_dates_set total_gems avg_climbs_per_set most_set_grade_id most_set_color_id }
- **StatsDistributionFields** on StatsDistribution: id climb_count grades { id grade_id grade_name colors { id color_id color color_secondary color_name climb_count } circuit_customs { id color_id color color_secondary color_name climb_count } climb_count target risk intensity complexity risky_count intense_count complex_count varied_count ordering gems } colors { id color_id color color_secondary color_name climb_count risk intensity complexity risky_count intense_count complex_count varied_count gems } circuit_customs { id color_id color color_secondary color_name climb_count risk intensity complexity risky_count intense_count complex_count varied_count gems } risk intensity complexity risky_count intense_count complex_count varied_count gems
- **TagFields** on Tag: id name color icon tag_type_id
- **TagStatsDistributionFields** on TagStatsDistribution: id grades { id grade_id grade_name tags { id tag_id tag_name tag_color tag_icon climb_count } climb_count } colors { id color_id color color_secondary color_name tags { id tag_id tag_name tag_color tag_icon climb_count } climb_count } climb_count
- **WallFields** on Wall: id name gym_id climb_type_id wall_set_id slug current_set_count current_set_date newest_climb_date oldest_climb_date wall_map { id canvas_points bg_canvas_points lanes height width } anchor_start anchor_end anchors group_name
- **WallFullFields** on Wall: ...WallFields wall_set { ...WallSetFields }
- **WallSetFields** on WallSet: id name wall_id competition_id competition_round_id date_created notes photo_url thumbnail_url wall_map { id canvas_points bg_canvas_points lanes height width } climbs { ...ClimbFields }
