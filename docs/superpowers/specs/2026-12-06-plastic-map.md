# Plastic, screen by screen, and a setter's day through it

2026-12-06. The second half of the Plastic audit (`2026-12-06-plastic-audit.md`). The audit lists features. This doc maps **how Plastic is laid out and how a setter moves through it**, so VEKT can rebuild it the owner's way: every useful thing Plastic does, with the shortcomings fixed, in VEKT's style, using VEKT's map and climb pins. The game side (territory, crowns, leagues) is not part of the setter app.

Evidence: screen routes and labels from Plastic's public web-app code (names and labels only, nothing sent to Plastic), VEKT's Silver Street snapshot of 2026-11-22 (`data/snapshots/sst-2026-11-22.json`, read from Plastic by the sync), and the owner's own account of setting at Momentum. Where the setter's day is a guess, it says so: **the owner should correct it** (end of doc).

## 1. What real setting at Silver Street looks like (from the data)

From the 2026-11-22 snapshot of what Plastic held for Silver Street:

| | |
|---|---|
| Walls (zones) | 25 bouldering walls: Zone 1–22, the Arch, Starboard, Portside |
| Live climbs | 319, so about 13 per wall (6 on Zone 6, 26 on the Arch) |
| Colours | 8, used evenly (30–46 climbs each): purple, green, black, orange, red, pink, blue, yellow |
| Grades | V0–V12, peaking at V3–V5 (37–38 each). **45 climbs (14%) had no grade** |
| Rotation | Every live climb was set between 24 Sep and 19 Nov: the whole gym turns over in about **8 weeks** |
| Setting days | About one or two a week. Each sets **7 to 56 climbs**, usually 2–4 zones at once (the 23 Oct day set 56) |
| Walls per day | Most walls are set in one day; 6 walls (Zones 13–18) were set over two days |

What this means for the app:

- **A setting day is a crew resetting several zones at once.** That's 20–50 climbs across 2–4 walls in one shift, with several setters at once. That is the unit to design for, not one setter and one climb.
- **14% ungraded** fits what the owner said: setters skip fields when entering them is slow. The new flow has to make grade, colour and position one quick step.
- **About 13 climbs a wall in 8 colours** makes a reset plan a small grid (colour × grade). It fits on a phone screen.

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
- **VEKT:** the setter app opens on **Today**: the zones being set now and who has what (§3.3). The gym overview becomes a manager screen.

### 3.2 A wall and its set (`/gym/:gym/wall/:wall`, `/…/set/:set`)
- **What's on it:** the wall drawing with climb dots; the climb list with columns for anchor, colour, grade, setter, status and date; sort and filter; "Hide Completed"; "Lead / TR only" for routes; set photo ("Add Photo of the WallSet"); "Print Climb Cards"; strip by colours, tags or anchors; strip or delete selected climbs; "View Pending Set"; "Set Wall Now" / "Publish Set".
- **Hurts:** one wall at a time. To see zones 21 and 22 together you go back and forth (owner). On a phone the drawing and the list fight for space, and placing dots "basically needs a computer" (owner).
- **VEKT:** a wall is a section of one live board. The VEKT map draws the walls; tapping a wall zooms to it on the same screen.

### 3.3 Assignment (`/assignment/:gym`) (Enterprise)
- **What's on it:** "an aggregate view of all sets for a selected date"; a date picker; each set's climbs with their status. The owner says any zone that's edited moves onto this page, and the head setter uses it to hand out boulders and colours, or leaves a blank slate for setters to pick.
- **Hurts:** this is the screen closest to what a crew needs, but it's a paid add-on and a list, not a board. Two setters taking the same V7 at once can wipe one of them (owner).
- **VEKT:** this becomes the heart of the app, **Today**: one board for the day's zones, each planned climb a slot (colour + grade). Setters **claim** a slot, and a second claim is refused. Everyone sees claims, edits and finishes live. The head setter can pre-assign slots or leave them open.

### 3.4 Wall reset (`/…/wall/:wall/reset`)
- **What's on it:** "Full Reset" or "Fill-in Set"; set name, set date, setter notes; "Choose Grade Counts for each Color" (a colour × grade grid); "Use Current Set Counts"; "Reset Colors"; "Projected Stats" (what the gym's spread will look like after); create now or as a pending set.
- **Hurts:** done per wall, so planning a four-zone day is four trips through this form. Projected stats are good.
- **VEKT:** plan the day once. Pick zones, and each gets a colour × grade grid pre-filled from what's coming down (or from targets), with the gym's projected spread shown live. That creates the day's slots on the board.

### 3.5 A climb (the climb editor)
- **What's on it:** colour (and circuit), grade, anchor (routes), setter(s), plus a guest setter name (10 characters max) and a solo/collab choice, status, tags in groups (movement, grip, footwork, style, general, custom), risk / intensity / complexity ("Risky", "Intense", "Complex"), notes, name, points, gem, benchmark, lead, date set, location ("Place climb location", which needs the wall drawn first), photo and video upload, comments and ratings from climbers, "Published to KAYA", "Print Climb Card", strip, delete, "Edit Selected" for several climbs at once.
- **Hurts:** many fields across separate pickers (owner: "picking styles, you go through tab by tab"). Location is a separate step that's hard on a phone.
- **VEKT:** one bottom sheet, thumb-first. The colour and grade are already set by the slot. Tap the wall to drop the dot, tap two or three style chips, then Done. Everything else (notes, photo, RIC scores, name) is folded under "More". Bulk edit stays.

### 3.6 Gym map (`/map/:gym`)
- **What's on it:** walls on sector layers; two modes, routesetting (filter climbs by colour, grade, setter, date, status; strip and reset from the map; print cards; download PDF) and engagement (average rating, consensus grade); display toggles; embed code for the gym website (advanced map is Enterprise); "Download Requires Laptop/Desktop".
- **Hurts:** a second, separate place to do wall work; downloads don't work on a phone.
- **VEKT:** VEKT's map *is* the board, so there's one map, not two. Filters and the spread view sit on top of it.

### 3.7 Map and wall editors (`/map/:gym/edit`, wall settings)
- **What's on it:** sectors (layers) with a 5:3 background image; place walls; per wall: name, group ("Section A"), anchors, trace a photo to draw the wall's foreground and background shapes, mark lanes, pick which set is current, delete a set or wall.
- **Hurts:** set up once by an admin, so it's rare pain. The owner hasn't raised it.
- **VEKT:** VEKT already has the gym's walls, pads and parts. Editing them in-app comes later; the demo uses what's there.

### 3.8 Setters (`/setters/:gym`)
- **What's on it:** a card per setter with most-set colour and grade and their spread, filterable by colour and by tag group (including risk / intensity / complexity).
- **VEKT:** keep it as a manager screen, after the demo.

### 3.9 Reports (`/reports/*`)
- **What's on it:** Basic: total climbs, dates and walls set, gems, averages per set and setter, most-set grade and colour, multi-gym, by date range. Full: active users, ascents, sessions, videos, ascents and loggers by grade, comments with climber grade, height and gender; download as PDF, JPEG or CSV (Enterprise). Automated: monthly emails to gym contacts.
- **VEKT:** keep it all (the owner: "we need the analytics and the bell charts"). It comes after the setter flow, as a desktop-friendly manager area.

### 3.10 Settings
- **Users:** "Manage Setters, Admins, and Users": add by email, tick roles; an admin can't remove their own admin role. The owner says accounts are invite-only and the head setter usually runs this.
- **Colours / circuits:** each colour's name, hex, second colour and grade range.
- **Tags:** built-in groups plus custom tags with icons (Enterprise).
- **Targets:** grade targets for the gym and per wall.
- **Placards:** printed card layout (wide, narrow, small, circles, QR) and what's shown on it (logo, colour, gem, notes, setters, date, tags).
- **KAYA:** what climbers see: hide grades for N days or forever, hide setters, private gym with code, the gym's info menu in the app.
- **Gym:** name, address, timezone, grading system, staleness threshold, feature toggles.
- **VEKT:** the demo needs Users (invite setters) and Colours. The rest follows, in this order: Targets, Tags, Placards, Climber-view settings, Gym.

## 4. A setter's day through Plastic, and through VEKT

**This is drafted from the owner's account and Plastic's screens. The owner should correct it.**

| Step | In Plastic today | In VEKT |
|---|---|---|
| **Before the day** (head setter) | For each zone: open the wall, go to Reset, fill the colour × grade grid, save as pending. Repeat for every zone. | Today → Plan: pick zones 21 and 22; each grid pre-fills from what's coming down; the projected spread shows live; save. Slots appear on the board. |
| **Hand out work** (head setter) | Assignment page (Enterprise), or tell the crew out loud. | On the board, drag setters onto slots, or leave slots open. |
| **Pick a climb** (setter) | Open a zone, find an unclaimed climb, set yourself as setter. Two setters can grab the same V7 and one gets wiped. | Tap an open slot → Claim. It shows your face to everyone at once; a second claim is refused. |
| **See who has what** (everyone) | Flip between zone pages. | One board: every zone, every slot, every setter, live. |
| **After setting a climb** (setter) | Open the climb, set status, open location, place the dot (hard on a phone), pick tags tab by tab, save. | On your slot: tap the wall where it starts, tap style chips, Done. |
| **Strip the old set** (crew) | Strip by colour or tag per wall, or strip climbs one by one. | Strip the whole zone, or by colour, from the board. |
| **Go live** (head setter) | "Set Wall Now" per wall; climbs appear in Kaya. | "Publish" per zone or the whole day; climbs appear on the VEKT map, and VEKT's new-set alerts go out. |
| **Tag cards** (crew) | Print climb cards from each wall. | Print the day's cards in one go, with a VEKT QR code (after the demo). |
| **After** (manager) | Reports, setter cards, comments. | The same, in VEKT, on desktop or phone. |

## 5. What gets rebuilt, in order

What the owner asked for: map everything first, rebuild Plastic the VEKT way, then upgrade.

1. **The setting day (the demo).** Invite-only setter accounts run by a gym admin; Today board across zones; plan a reset as colour × grade slots; claim slots; place the climb with one tap on VEKT's map; quick style tags; publish to the VEKT map; strip. Phone-first, in the iOS shell.
2. **Settings the day needs.** Colours, targets, tags.
3. **Manager views.** Setter cards, basic and full reports, the grade spread (bell) charts, CSV export.
4. **Climber-facing extras.** Printed cards with a VEKT QR code, hide grades for N days, news posts.
5. **Admin set-up.** Wall and map editing in-app, gym settings, multi-gym.

Not rebuilt: Plastic's outdoor/guidebook pages, its billing, challenges (VEKT's game covers this its own way).

## 6. For the owner to check

1. Is §4 right? What's missing from a real setting day: forerunning, the order things happen in, who taps what?
2. Do slots match how the crew thinks: does the head setter plan "3 blue V3s on Zone 21", or "Sam takes blues on 21"?
3. When does a climb go live: once it's set, or when the head setter publishes the whole zone?
4. What does the crew use risk / intensity / complexity, gem, benchmark and points for, if anything?
