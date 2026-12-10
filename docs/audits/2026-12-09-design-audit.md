# Design audit, 2026-12-09

Checked by using https://vektclimb-staging.dailylab.workers.dev as Casey (climber) and Sam (setter admin), at 375 px wide in the built-in browser, plus a small desktop window. Numbers come from the live page (computed styles) and from counting the code on `origin/main` at `e938d660`. Screenshots are in [`2026-12-09-design-audit/`](2026-12-09-design-audit/). Build problems (data, bugs, missing features) are in the separate build audit and are not repeated here.

## What the owner felt, and the cause

| Owner said | What is actually there |
|---|---|
| "Everything is the exact same colour" | The page is `#121214` and the cards, headers, sheets and the nav bar are all `#121214` too, split only by 1 px hairlines. The one tint (`--tile #1C1C1F`) is 5% lighter. Indigo is the only colour, and it is used for the active tab, the main button, selected chips, links, toggles, the progress bar and the Complete chip, so it stops meaning anything. |
| "Fonts very slightly different between screens" | One family (Chivo) everywhere, but 14 font sizes in use, and the same role gets different sizes. See "Type" below. Chivo also loads from Google Fonts with `display=swap`, so the first paint of every cold load is the system font. |
| "Nothing feels satisfying to tap" | `.vekt-press` (scale to 0.96) exists but is on 156 elements; the setter has 268 `<button>`s and 14 press classes. Setter cards, menu rows, zone tabs, chips and the header icons do nothing when pressed. |
| "No smooth animations" | The climber wall sheet springs open. Nothing else does: the setter `Sheet` has no animation, the setter menu drawer has none, route changes are instant, status changes and saves have no confirmation motion. |
| "Stuck on some screens" | See "Dead ends". |
| "Nav bar looks extremely weird" | See "Nav bar". |

## Nav bar

`design/TabBar.tsx`, shown on climber screens only.

- With a wall sheet open, the bar drops Log (the sheet owns the bottom) and shows Map, Feed, You with a hole where Log was and the labels at different spacing. It reads as a bug. [climber-wall-sheet-390.jpg]
- Four tabs with the game off (Map, Log, Feed, You). Feed uses a house icon, which people read as "Home". The Map icon is a folded map; Log is a circle with a plus, which looks like "add" not "log a send".
- Labels are 11 px, the smallest text in the app. Active is purple with a filled icon: the only difference is colour, with no indicator shape, so on near-black it is easy to miss.
- No press state on the icons beyond the 0.96 scale; the active-tab change is instant.
- The setter has no tab bar at all: a hamburger opens a 280 px drawer with 20+ wall names. There is no way to go from the setter to the climber app or back except typing a URL. [setter-menu-390.jpg]
- Desktop: a left rail with the same four items; the setter has its own different sidebar.

## Type

Counted from `text-[Npx]` in the web source (580 uses of 15 px, 239 of 13 px, 131 of 17 px, 80 of 14 px, 38 of 16 px, 37 of 12 px, 36 of 22 px, 26 of 20 px, 20 of 11 px, 8 of 12.5 px, 5 of 10 px, 4 each of 24 and 18 px, 3 of 32 px). DESIGN.md names four sizes (17, 22, 15, 13); the code has fourteen.

Same role, different size, seen on screen:

| Role | Where | Sizes |
|---|---|---|
| Screen title | Climber top bar, climb page, setter top bar | 17 px (ok), but "Silver Street" picker 17 px/600 and the setter menu title 17 px, and the setter climb page title at 17 px |
| Big number | You: Grade V2, Hardest V9, Sends 4 | 22 px with line height 33 px in one block, 27.5 px in the next |
| Climb grade | Climber rows 17 px; setter climb cards 20 px; setter list 20 px | 17 vs 20 |
| Body | 15 px with line height 21 px in some places, 22.5 px in others | 2 line heights |
| Meta | 12 px on the weekday row, 13 px elsewhere, 11 px on chart axes | 3 |
| Setter header row | "Nov 5 Set" 13 px, "4 weeks up" 12 px, tabs 15 px/600, "Filter not set" 14 px/600, "Sort by" 14 px/400 | 4 sizes in one 150 px band |

Weight: 92 of 154 text nodes on the wall sheet are 600, so nothing reads as the heading. The three weights are used as 600 for everything that is not body.

## Colour

- Surfaces: page, header, nav, sheet and card are the same colour. Cards are outlined in the setter, ruled in the climber app. There is no raised, no sunken, no overlay level.
- Accent: indigo `#6F00FF` fill (`#7C1FFF` dark), on screens measured: climber map nav + Today chip + Log 1 button + Done button; climb page Log send button + Sent tick; setter zone: progress bar, Complete chips on every card, active tab underline, location pins, Save, Plan a day, + Add. More than six uses per screen.
- Second colours appear only as status: orange "4 weeks up", red "9 warnings", hold-colour dots. These work and are the best-looking part of the setter.
- Dark only was reviewed. Light mode exists (`--bg #FFFFFF`) and was not walked.

## Press, hover, focus

- `vekt-press` / `vekt-chip` / `vekt-cta` appear on 74 files. In `setter/` there are 14 uses across 268 `<button>` elements.
- Without press feedback: setter zone tabs, wall cards' ⋮ menus, the header icons (checklist, tag, +, refresh, ⋮), drawer rows, Assignment date picker, Plan a day chips, the climber list rows' chevron, the walls list rows, the filter chips on the setter map.
- The climber Log / Sent / Flash chips and the main buttons do respond (scale 0.96). That is the right feel; it just doesn't reach most of the app.
- Tap targets: 171 setter elements use `min-h`/`h-8`/`size-8` smaller sizes; several header icons are 36 px.

## Motion

Defined: a spring (`--spring`, 290 ms), press 60 ms, fade 200 ms, game keyframes for Divisions and the tick moment. Used: wall sheet (spring), tick moment, DNA helix.

Missing:
- Setter `Sheet` (bottom sheets for tags, entry, location) appears instantly; the backdrop does too.
- Setter drawer appears instantly.
- Route changes (map → climb page, zone → climb, plan → board): hard cut.
- A save, a status change (Not set → Complete), tag toggles in tag mode, a Plan a day save: no confirmation motion, only the data changing.
- Log send on the climb page: the button dims to a darker purple and "Sent" appears above it, shifting everything down by about 60 px.
- Reduced motion is honoured in `tokens.css` (3 blocks) but the Motion library's `MotionConfig` is the only guard for the JS animations.

## Per screen

### Climber

| Screen | Findings |
|---|---|
| Map [climber-map-390.jpg] | Top bar is a plain title with a dropdown arrow: it does not look tappable. The first 4 s show a blank near-black page while the map loads (no skeleton, no spinner). The two round buttons (layers, fit) are the only visible controls; "Tap where you climbed" hint pill has an × with a small target. Console: two 403s on load (the staging handover traces one to `/api/reports/mine` for an account with no climber profile; I did not trace the second). |
| Walls list [climber-walls-list-390.jpg] | Plain rows, no counts or colour; same page colour as the map behind it; the only way to find a wall other than tapping the 3D map. List has `Geo 19 … Geo 22`, which is where the "geo with routes" came from (see below). |
| Wall sheet [climber-wall-sheet-390.jpg] | Best screen. Problems: nav loses Log (above); the sheet and map share one colour so the sheet edge is invisible; the "Log" chip becomes "Flash / Sent" and the row grows, so rows below jump. |
| After send, "What did it use?" [climber-after-log-tag-form-390.jpg] | A form appears in place of the list with no transition, and a full-width Done button that is not needed after Skip. "+ Terrain" is underlined text, "More" is underlined bold, "Skip" is underlined bold: three link styles. |
| Climb page [climber-climb-page-390.jpg] | Empty below the buttons (about 60% of the screen is blank). "Report this climb" is a grey underlined link with no spacing. After Log send, content pushes down 60 px, then the tag form covers the page. No photo, no beta, no comments. |
| Log tab | Doesn't open a screen: goes to the map with a hint pill. People who tap Log expecting a list see the map reload. |
| Feed [climber-feed-390.jpg] | Cards are fine. "You don't follow anyone yet" sits above your own session as if it were a heading. Three tabs with underline in white while the nav uses purple for active. |
| You [climber-you-390.jpg] | Strongest screen after the map: but sections have no separators except an 8 px band; "Set a goal" and "Tap a week" are 15 px and 13 px links with no tap shape. |
| Filters | Not reachable on this build (no filter control on the climber map or wall sheet; `claude/kaya-climber-map-532c02` owns it). |

### Setter

| Screen | Findings |
|---|---|
| Map [setter-map-390.jpg] | Top row is a hamburger, title "Map", bell. Under it a second bar: filter, Plan a day (filled pill), ⋮. The map takes only 35% of the height; the rest is empty near-black. Wall labels are white-on-dark bold at 13 px with no halo, and overlap (Geo 19 over Comp Wall 18). + / − buttons are the only zoom control. |
| Drawer [setter-menu-390.jpg] | 20+ rows of equal weight; "Profile ▾" is a heading and a dropdown at once. Active row (Map) is a barely lighter fill. |
| Zone page [setter-zone-390.jpg] | Four stacked bands before any content: top bar, progress bar and date line with five unlabeled icons, tab row, then notes. Tab row scrolls sideways and the last tab ("Photo") is cut off at the screen edge, and it is the tab that opens by default (remembered from earlier use) and says "Set photos aren't switched on for this gym yet." Climb cards: grade 20 px, wall name 16 px, three tiny icons, Complete chip in indigo on all 16 cards, so the whole list is purple. |
| Tag mode [setter-tag-mode-390.jpg] | Instructions, Done, and a row of chips all inside the sticky header, which then takes 270 px of 812. Chips are cut at the right edge with no scroll hint. |
| Climb page [setter-climb-390.jpg] | Header has back, bell, Save, ×, ⋮ and the date + Complete chip, five targets in 100 px. The date field text collides with the calendar icon ("11/05/2026" clipped). Row labels (SETTER, NOTES, WALL…) are all caps, which DESIGN.md retired. Checkboxes are native-looking grey squares. Back and × both leave the page. |
| Plan a day [setter-plan-a-day-390.jpg] | Tapping "Plan a day" on the map goes to Assignment, which then asks "Plan a day" again (two steps for one action). Map/List switch is a white pill (a different style from every other toggle). The day summary says "9 warnings" in red with no way to see them from here. |
| Assignment [setter-assignment-390.jpg] | Empty state is fine but the page is 75% empty. "Today ▾" is a 22 px title that acts as a date picker with no hint. |
| Gym overview | Four link rows in a rounded box, then charts. Charts are good: this is the "cleaner" analytics the owner liked. |
| Setters | Cards with large stat numbers and a bar chart; good. "Add or remove setters" is indigo link text. |
| Tags | Clean list. Built-in badges are blue and orange circles; the Add pill is the only purple. |
| Gym settings | Native `<select>` and number input with default OS styling next to custom inputs. The Save button is disabled-purple, nearly invisible. |

### Desktop (checked at a small window)

Both apps use a left rail. The climber rail is 4 icons with labels; the setter rail is a text list. The two rails differ in width and active style. Setter pages stretch their cards to a 2-up grid at 800 px; the setter map fills its pane.

## Dead ends

1. Setter → climber app: no link in either direction.
2. Climber wall sheet after a send: the tag form replaces the list; Skip returns it, but Done is a second path to the same place.
3. Setter zone page opens on a remembered tab (Photo), which is an empty "not switched on" screen for this gym, with no suggestion of what to do.
4. Setter "Plan a day" from the map lands on Assignment with an empty "No sets today" and a second Plan a day button.
5. Setter climb page: back and × sit side by side in the header; I did not test whether either warns about unsaved edits.
6. Climber Log tab returns to the map; the hint pill auto-dismisses and then nothing says logging is on.
7. Climber climb page: nothing to do after Sent except go back.

## Where the "geo with routes" at Silver Street comes from

Most likely test data, not code. In the local D1 copy that staging was seeded from, `setter_walls` has one row with `kind = 'rope'` for **Zone 20, which VEKT names Geo 20** (the other 24 Silver Street walls have no kind). The setter menu then lists Geo 20 under a second heading, **Walls (Routes)**, apart from the other Geo walls under **Walls (Bouldering)** (seen at 390 px on a local run of the same data). That reads as "a geo with routes". It is a leftover from rope testing (setter round 3) that rode into the staging seed, and Silver Street has no rope walls (ropes are Katy only).

The "Geo 19 … Geo 22" names themselves come from `packages/shared/src/wallNames.ts` (`NAMED_WALLS.sst`, owner's naming of 2026-12-02) and are intended.

Fix is a data change (set Zone 20's `kind` back to null in staging, or re-seed without it), or the setter UI could refuse to show a rope heading for a gym with no rope anchors. Neither is a design-pass file, so I have not touched it.

## Biggest wins, in order

1. One colour system with real surface levels, so the page, cards and sheets are different greys and indigo is used on one thing per screen.
2. One type scale of six named sizes, replacing 14 free sizes.
3. A new bottom nav that never changes shape, with the setter reachable from it.
4. `press` on every tappable thing, done once in a shared base style, not per component.
5. Four motions (sheet, page, confirm, save), used everywhere.
6. Self-host Chivo so the first paint is the real font.
