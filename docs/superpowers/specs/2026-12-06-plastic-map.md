# Plastic, screen by screen, and a setter's day through it

2026-12-06. The second half of the Plastic audit (`2026-12-06-plastic-audit.md`). The audit lists features. This doc maps **how Plastic is laid out and how a setter moves through it**, so VEKT can rebuild it.

The owner's order (2026-12-06): first a working local copy of Plastic under VEKT's name and style, close to Plastic screen for screen. It is not live and nobody outside sees it. Then the owner picks apart what to keep and what to change. The fixes in this doc are marked **Later** and wait for that pass. The rebuild uses VEKT's own code, names and look; nothing of Plastic's code, text or artwork is copied. The game side (territory, crowns, leagues) is not part of the setter app.

Evidence: screen routes and labels from Plastic's public web-app code (names and labels only, nothing sent to Plastic), VEKT's Silver Street snapshot of 2026-11-22 (`data/snapshots/sst-2026-11-22.json`, read from Plastic by the sync), and the owner's own account of setting at Momentum. Where the setter's day is a guess, it says so: **the owner should correct it** (end of doc).

## 1. What real setting at Silver Street looks like (from the data)

From the 2026-11-22 snapshot of what Plastic held for Silver Street:

| | |
|---|---|
| Walls (zones) | 25 bouldering walls: Zone 1–22, the Arch, Starboard, Portside |
| Live climbs | 319, so about 13 per wall (6 on Zone 6, 26 on the Arch) |
| Colours | 8, used evenly (30–46 climbs each): purple, green, black, orange, red, pink, blue, yellow |
| Grades | V0–V12, peaking at V3–V5 (37–38 each). 45 climbs showed no grade: those were set for a comp (owner) |
| Rotation | Every live climb was set between 24 Sep and 19 Nov: the whole gym turns over in about **8 weeks** |
| Setting days | About one or two a week. Each sets **7 to 56 climbs**, usually 2–4 zones at once (the 23 Oct day set 56) |
| Walls per day | Most walls are set in one day; 6 walls (Zones 13–18) were set over two days |

A typical setting day is a crew resetting 2–4 zones: 20–50 climbs in one shift. The local rebuild is seeded with this snapshot so its screens show Silver Street's real walls, colours and climbs.

## 2. How Plastic is laid out

One sidebar, every screen a separate page. Each address is a full page change.

| Sidebar group | Screens (address) | Who uses it |
|---|---|---|
| **Routesetting** | Gym overview `/gym/:gym`, Walls list, each wall `/gym/:gym/wall/:wall`, a set `/…/set/:set`, a climb `/…/set/:set/climb/:climb`, wall reset `/…/wall/:wall/reset`, wall settings `/…/wall/:wall/settings` | Every setter |
| **Assignment** | `/assignment/:gym`: every set for one date, across walls (Enterprise) | Head setter, crew |
| **Map** | Gym map `/map/:gym` (routesetting and engagement views), map editor `/map/:gym/edit`, public embed `/embed/map/…` | Head setter, admin |
| **Setters** | `/setters/:gym`: a card per setter with their stats | Head setter |
| **Reports** | Basic `/reports/basic`, Full `/reports/full`, Automated `/reports/automated` | Manager |
| **Engagement / News / Challenges** | `/news/:gym`, `/challenges/:gym` and create/edit/view | Manager, events |
| **Settings** | Gym, Users, Colours `/settings/colors`, Circuits, Tags, Targets, Placards, KAYA, Contacts, Billing | Admin |
| **Profile** | `/profile/:user`, settings, link to a Kaya account | Everyone |

There is no "today" screen. A setter on setting day starts at the gym overview, opens one wall, then one set, then one climb.

## 3. Every screen, what's on it, and where it hurts

"Hurts" combines the owner's complaints with what the screen's own layout shows. "VEKT" is the proposed fix, for the owner to react to.

### 3.1 Gym overview (`/gym/:gym`)
- **What's on it:** a list of walls with current set dates; stats (active users, ascents, beta videos, coverage, rating, last 12 months / all time); "Create New Wall"; "Export Setting Data" (CSV of climbs set between two dates); "Print Wall Placards (Basic / Full)"; first-run checklists ("Add Hold Colors", "Add Route Setters", "Walls need to be created").
- **Hurts:** it's the setter's starting point, but it shows the gym's stats, not the day's work. Getting to any climb takes three page loads.
- **Later:** the setter app opens on **Today**: the zones being set now and who has what (§3.3). The gym overview becomes a manager screen.

### 3.2 A wall and its set (`/gym/:gym/wall/:wall`, `/…/set/:set`)
- **What's on it:** the wall drawing with climb dots; the climb list with columns for anchor, colour, grade, setter, status and date; sort and filter; "Hide Completed"; "Lead / TR only" for routes; set photo ("Add Photo of the WallSet"); "Print Climb Cards"; strip by colours, tags or anchors; strip or delete selected climbs; "View Pending Set"; "Set Wall Now" / "Publish Set".
- **Hurts:** one wall at a time. To see zones 21 and 22 together you go back and forth (owner). On a phone the drawing and the list fight for space, and placing dots "basically needs a computer" (owner).
- **Later:** a wall is a section of one live board. The VEKT map draws the walls; tapping a wall zooms to it on the same screen.

### 3.3 Assignment (`/assignment/:gym`) (Enterprise)
- **What's on it:** "an aggregate view of all sets for a selected date"; a date picker; each set's climbs with their status. The owner says any zone that's edited moves onto this page, and the head setter uses it to hand out boulders and colours, or leaves a blank slate for setters to pick.
- **Hurts:** this is the screen closest to what a crew needs, but it's a paid add-on and a list, not a board. Two setters taking the same V7 at once can wipe one of them (owner).
- **Later:** this becomes the heart of the app, **Today**: one board for the day's zones, each planned climb a slot (colour + grade). Setters **claim** a slot, and a second claim is refused. Everyone sees claims, edits and finishes live. The head setter can pre-assign slots or leave them open.

### 3.4 Wall reset (`/…/wall/:wall/reset`)
- **What's on it:** "Full Reset" or "Fill-in Set"; set name, set date, setter notes; "Choose Grade Counts for each Color" (a colour × grade grid); "Use Current Set Counts"; "Reset Colors"; "Projected Stats" (what the gym's spread will look like after); create now or as a pending set.
- **Hurts:** done per wall, so planning a four-zone day is four trips through this form. Projected stats are good.
- **Later:** plan the day once. Pick zones, and each gets a colour × grade grid pre-filled from what's coming down (or from targets), with the gym's projected spread shown live. That creates the day's slots on the board.

### 3.5 A climb (the climb editor)
- **What's on it:** colour (and circuit), grade, anchor (routes), setter(s), plus a guest setter name (10 characters max) and a solo/collab choice, status, tags in groups (movement, grip, footwork, style, general, custom), risk / intensity / complexity ("Risky", "Intense", "Complex"), notes, name, points, gem, benchmark, lead, date set, location ("Place climb location", which needs the wall drawn first), photo and video upload, comments and ratings from climbers, "Published to KAYA", "Print Climb Card", strip, delete, "Edit Selected" for several climbs at once.
- **Hurts:** many fields across separate pickers (owner: "picking styles, you go through tab by tab"). Location is a separate step that's hard on a phone.
- **Later:** one bottom sheet, thumb-first. The colour and grade are already set by the slot. Tap the wall to drop the dot, tap two or three style chips, then Done. Everything else (notes, photo, RIC scores, name) is folded under "More". Bulk edit stays.

### 3.6 Gym map (`/map/:gym`)
- **What's on it:** walls on sector layers; two modes, routesetting (filter climbs by colour, grade, setter, date, status; strip and reset from the map; print cards; download PDF) and engagement (average rating, consensus grade); display toggles; embed code for the gym website (advanced map is Enterprise); "Download Requires Laptop/Desktop".
- **Hurts:** a second, separate place to do wall work; downloads don't work on a phone.
- **Later:** VEKT's map *is* the board, so there's one map, not two. Filters and the spread view sit on top of it.

### 3.7 Map and wall editors (`/map/:gym/edit`, wall settings)
- **What's on it:** sectors (layers) with a 5:3 background image; place walls; per wall: name, group ("Section A"), anchors, trace a photo to draw the wall's foreground and background shapes, mark lanes, pick which set is current, delete a set or wall.
- **Hurts:** set up once by an admin, so it's rare pain. The owner hasn't raised it.
- **Later:** VEKT already has the gym's walls, pads and parts. Editing them in-app comes later; the demo uses what's there.

### 3.8 Setters (`/setters/:gym`)
- **What's on it:** a card per setter with most-set colour and grade and their spread, filterable by colour and by tag group (including risk / intensity / complexity).
- **Later:** keep it as a manager screen, after the demo.

### 3.9 Reports (`/reports/*`)
- **What's on it:** Basic: total climbs, dates and walls set, gems, averages per set and setter, most-set grade and colour, multi-gym, by date range. Full: active users, ascents, sessions, videos, ascents and loggers by grade, comments with climber grade, height and gender; download as PDF, JPEG or CSV (Enterprise). Automated: monthly emails to gym contacts.
- **Later:** keep it all (the owner: "we need the analytics and the bell charts"). It comes after the setter flow, as a desktop-friendly manager area.

### 3.10 Settings
- **Users:** "Manage Setters, Admins, and Users": add by email, tick roles; an admin can't remove their own admin role. The owner says accounts are invite-only and the head setter usually runs this.
- **Colours / circuits:** each colour's name, hex, second colour and grade range.
- **Tags:** built-in groups plus custom tags with icons (Enterprise).
- **Targets:** grade targets for the gym and per wall.
- **Placards:** printed card layout (wide, narrow, small, circles, QR) and what's shown on it (logo, colour, gem, notes, setters, date, tags).
- **KAYA:** what climbers see: hide grades for N days or forever, hide setters, private gym with code, the gym's info menu in the app.
- **Gym:** name, address, timezone, grading system, staleness threshold, feature toggles.
- **Later:** the demo needs Users (invite setters) and Colours. The rest follows, in this order: Targets, Tags, Placards, Climber-view settings, Gym.

## 4. A setter's day in Plastic

Drafted from the owner's account and Plastic's screens. The Later column is ideas for after the rebuild, not part of it.

| Step | In Plastic | Later |
|---|---|---|
| Plan the reset (head setter) | For each zone: open the wall, Reset, fill the colour × grade grid, save as pending. Once per zone. | Plan several zones in one go. |
| Hand out work (head setter) | Assignment page (Enterprise), or out loud. Either assign boulders and colours, or leave them open for setters to pick. | Assign by dragging setters onto climbs. |
| Pick a climb (setter) | Open a zone, find an open climb, put yourself as setter. Two setters taking the same V7 at once can wipe one of them. | The server refuses a second claim. |
| See who has what (crew) | Flip between zone pages. | All of the day's zones on one screen. |
| Enter a set climb (setter) | Open the climb, set status, open location, place the dot (hard on a phone), tags tab by tab, save. | One sheet: dot, tags, done. |
| Strip the old set (crew) | Strip by colour, tag or anchor per wall, or climb by climb. | |
| Go live (head setter) | "Set Wall Now" per wall; the climbs show in Kaya. | |
| Climb cards (crew) | Print climb cards per wall. | VEKT QR code on the card. |
| Reports (manager) | Basic, Full and Automated reports, setter cards, comments. | |

## 5. Rebuild order

Each round is a working local build, checked in the browser at phone width and on desktop. Screens follow Plastic's layout and fields; the look is VEKT's.

1. **Core setting.** Setter accounts by invite from a gym admin (Settings → Users), Colours, the gym overview with its wall list, a wall and its set, the climb editor, placing a climb on VEKT's map, Reset (full and fill-in, colour × grade counts, pending set, Set Wall Now), strip (selected, by colour, tag, anchor), Assignment for a date. Published climbs show on the VEKT climber map for a VEKT-run gym. Seeded from the Silver Street snapshot.
2. **Settings.** Tags, grade targets (gym and per wall), placards and printing climb cards, climber-view settings (hide grades, hide setters), gym settings.
3. **Analysis.** Setters page, Basic and Full reports, grade and tag spreads, CSV export, comments and ratings.
4. **Admin.** Map and wall editors, multi-gym, news posts, automated reports.

Not rebuilt: Plastic's outdoor/guidebook pages, its billing, and challenges.

## 6. Not known yet

- What Plastic calls climb statuses 2–4. The rebuild shows them as "Status 2", "Status 3", "Status 4" until someone looks them up.
- What each Plastic role may do. The rebuild gives Admin everything and Setter everything except Users, Settings and deleting walls.
