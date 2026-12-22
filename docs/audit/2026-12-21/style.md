# Style consistency audit, 2026-12-21

Read-only pass over `apps/web/src` at main (9833906f), checked against DESIGN.md "Core look (2026-12-15)" and the
map-first section. Nothing was run: no dev server, build or tests. Everything below comes from reading code and grep
counts, so nothing was seen in a browser. Contrast figures are worked out by hand from the hex values.

## What was read

- In full: `DESIGN.md`, `styles/tokens.css`, `design/glass.css`, `design/sheet.css`, `setter/setter.css`,
  `design/sheetKit.tsx`, `design/GlassButton.tsx`, `spray/glass.tsx`, `spray/glassSheet.css`, `mapfirst/README.md`,
  `mapfirst/routes.ts`, `mapfirst/registry.ts`, `map/mapFirst.ts`, `parked.ts`.
- In part: `router.tsx`, `setter/Sheet.tsx`, `spray/SpraySheet.tsx`, `setter/fields.tsx`, `settings/rows.tsx`,
  `you/sheetParts.tsx`, `climbsheet/ClimbSheet.tsx`, `setter/day/DayBoard.tsx`, `setter/day/day.css`,
  `setter/board/MapBoard.tsx`, `setter/board/GradePanel.tsx`, `gym/GymFirstRun.tsx`, `push/PushAskSheet.tsx`,
  `settings/MapPages.tsx`, `design/accent.ts`, `design/wallAccent.ts`, `docs/DESIGN_HANDOFF.md` (first 60 lines).
- By grep only (counts and line samples): every other shipped `.tsx/.ts/.css`.
- Not read: `docs/plan/apple-motion-rules.md`, `docs/plan/screen-inventory.md`, `docs/STATUS.md`, `design/GlassMenu.tsx`
  body, `design/tilt.ts`, `design/press.ts`, the charts, the map drawing code, `packages/shared`, the worker.

## Scope: what counts as shipped

A crude import crawl from the live entry points (map screen, the nine map-first sheets, every spray screen, the setter
routes, onboarding, welcome, legal, restore, delete account, admin reports, TV, not-found, gym first run) reaches 593
of the 679 non-lab, non-test source files. The crawl over-counts: `screens/Map.tsx` imports both the map-first and the
old branches, so `map/WallSheet.tsx`, `log/*`, `filters/FilterSheet.tsx` and friends are "reached" but only draw with
map-first off.

Not reached at all (about 55 `.tsx`, old pages behind the switch): `screens/Profile|Feed|Stack|Inbox`,
`climb/ClimbScreen` and its parts, `stack/*`, `design/TabBar`, `design/PlayerCard`, `design/Dither`, `design/Photo`,
`gympage/GymPage`, `lists/ListsScreen|ListPage`, `projects/ProjectsScreen`, `climber/ClimberScreen`, `profile/helix/*`,
`profile/progress/*`, four feed cards.

Not shipped, listed once:
- `lab/` (23 tsx, 6,570 lines), `screens/MasteryProto`, `screens/DnaSpike`, `docs/prototypes`. `/mastery-proto`,
  `/dna-spike` and `/lab/preview/*` are DEV-only routes. `/lab/world` and `/lab/halftone-map` are NOT DEV-gated
  (`router.tsx:351-352`): they are reachable in production by address, as lazy chunks (they do not add to the first
  load). No shipped file imports from `lab/` other than those two lazy routes.
- The old (pre map-first) app is still reachable in production with `?mapfirst=0` (`map/mapFirst.ts:10-19`, stored in
  localStorage). That shows the tab bar, the old pages and the old spray look.

## Where DESIGN.md is behind the code (not screen bugs)

The code carries later owner dates than the doc. Screens were checked against the code's values.

| Topic | DESIGN.md Core look | Code today |
|---|---|---|
| Main action color | `--indigo` `#7C1FFF`, `--on-accent` white | `--indigo` `#FF4FA3` pink, `--on-accent` `#1A0B3D` (tokens.css:55-56, 2026-12-17) |
| Filled action class | `.vekt-glass-fill` / `.vekt-cta` | `.vekt-glass-fill` reads `--select`, `.vekt-cta` reads `--indigo` (same pink today, different tokens) |
| Title | `.type-title` 28 / 800 | 22 / 800 (tokens.css:919, 2026-12-20) |
| Flat glass | fill 0.07, blur 14 px, rim stays | fill 0.1, no blur, no rim, no lift (glass.css:103-112, 2026-12-20) |
| Sheet fill | 0.9 | `rgb(30 30 35 / 0.985)` (tokens.css:97) |
| Picked chip | plain white, no rim | white on climber and spray; pink `--select` on the setter side (tokens.css:57-60, setter/fields.tsx:34) |
| Setter accent | electric indigo | pink (setter.css:14-22) |

Stale comments that will mislead the next reader: `setter.css:25` ("the kit's turquoise .vekt-glass-fill (the climber
side keeps that)"), `design/wallAccent.ts:17` ("The setter side keeps its indigo"), `tokens.css:55` (`--indigo` is
pink), `accent.ts` (the type value `'indigo'` is labeled "Pink").

## Counts

Hard-coded hex colors, shipped files (occurrences): design 166, setter 128, map 60, stack 58, styles 25 (tokens are
140 more), profile 25, feed 17, spray 16, settings 12, climbsheet 9, screens 7, beta 5, lists 3, legal 3, others 2 or
fewer.

Most of the big numbers are data, not chrome: `design/icons.tsx` 148 (glyph art), `stack/DivisionCrest.tsx` 21
(rank palettes), `profile/helix/model.ts` 12, `feed/cards/SessionCard.tsx` 12 (hold colors), `map/wallColours.ts`,
`setter/TagBadge.tsx` 9 (tag colors).

Top offenders for chrome (buttons, text, surfaces): `setter/day/DayBoard.tsx` 15, `setter/board/MapBoard.tsx` 11,
`setter/board/GradePanel.tsx` 8, `design/sheetKit.tsx` 7, `setter/data/CardsScreen.tsx` 3, `setter/day/day.css` 3,
`settings/rows.tsx` 4, `settings/ImportRows.tsx` 4, `screens/Onboarding.tsx` 3, `climbsheet/ClimbSheet.tsx` 3,
`spray/ProblemSheet.tsx` 3, `beta/BetaPlayer.tsx` 3, `you/sheetParts.tsx` 2.

`rgb(` literals outside tokens: setter 53, map 25, design 10, spray 7, settings 3.

Arbitrary Tailwind color classes (`text-[#…]`, `bg-[#…]`), 83 in all: `text-[#8E8D95]` 26, `text-[#121214]` 14,
`text-[#D9D8DE]` 11, `text-[#C9C8CE]` 5, `bg-[#121214]` 3, `bg-[#F2F2F3]` 3, then singles. By folder (with
`text-white/NN`): setter 23, screens 10, settings 9, climbsheet 8, spray 7, design 6.

No Tailwind palette classes (`text-gray-400`, `bg-red-500`…) anywhere. No `prefers-color-scheme`, no `dark:` variants,
no `.light`.

Type sizes: 2,500+ raw `text-[Npx]` against 107 uses of the five `.type-*` classes. Distribution: 15 px 813, 13 px 312,
17 px 139, 16 px 126, 14 px 83, 12 px 37, 22 px 22, 20 px 18, 11 px 15, 12.5 px 10, 10 px 7. Off the written scale
(12/13/15/16/17/20/22/44): 14 px (setter 45, log 8, map 6, rest 24), 11 px, 12.5 px (map 10), 10 px (setter 7), 18, 19.

Radii (non-pill): `rounded-[14px]` 47, `[16px]` 19, `[12px]` 14, `rounded-lg` 11, `rounded-2xl` 9, `rounded-xl` 8,
`[10px]` 7, plus 15 other values.

Raw `<button` vs kit components: setter 111 vs 97, spray 151 vs 47 (most spray buttons carry a kit class string such
as `GLASS_TAP`, so this over-states it), climber sheets mostly kit.

Icons: clean. Every UI icon is `RemixIcon` (setter 93, spray 34, map 18…). No Phosphor, Lucide or other icon package is
installed or imported. Inline `<svg>` outside `design/` is drawings (maps, holds, charts), not icons. No emoji in UI
strings. No `//` separators. `uppercase` appears once, in the old tick screen (`log/SendGauge.tsx:191`).

## Climber vs setter vs spray: the same element, drawn differently

| Element | Climber sheets | Setter | Spray |
|---|---|---|---|
| Main action height | 50 px (settings, sign-in, onboarding), 60 px tile (climb sheet) | 48 px (`fields.tsx`), 50 px on the day board | 44 px (`GLASS_TAP` + fill, `.vekt-cta`), 50 px (filter Apply), 48 px round (log) |
| Main action color | wall color on the climb sheet; pink elsewhere | pink `--setter-fill` | pink, hard-coded `#FF4FA3` |
| Words on the pink fill | `#101113` (climb sheet), `#1A0B3D` (kit) | `#1A0B3D`; `#121214` on the day board | `#101113` |
| Picked chip | white | pink | white (`#F2F2F3` hard-coded) |
| Small pill buttons | 32, 34, 36 px | 40 px chip, 44 px button | 44 px |
| Error text | plain or muted, no red | red `--ink-vermilion-text` (96 places) | plain text, no color (58 alerts) |
| Destructive word | `var(--red)` `#F15060`; `#FF6961` in settings | `--ink-vermilion-text` `#FF6B7B` | `var(--red)` |
| Quiet text | `#8E8D95`, `#9A99A2`, `#77767E` beside `--fg-muted` | `--fg-muted`, `#A9A8B0` in places | `--fg-muted`, `#8E8D95` in places |
| Text field | 48 px, radius 14, fill 0.07, 17 px text | 44 px, radius 12, fill 0.06 + hairline ring, pink focus | climber's field |
| Row height | 50 / 60 (`SheetRow`) | 48, 50 and 56 | 50 / 60 |
| Page title | sheet title 22 / 800, left | 22 / 800 left; sections 17 / 600 and 20 / 800 | 17 / 600 centered |
| Apostrophes | mostly straight `'` | 246 curly `’`, 782 straight | straight |

## Findings

### style-1 (medium, defect) The kit itself starts the "third grey"
`design/sheetKit.tsx:266` (`text-[#D9D8DE]` on every sheet header icon), `:354` (`#C9C8CE`, a copy of `--gk-icon`),
`:402` (`#8E8D95`), `:374` (`#E4E3E8`). Screens copied them: `#8E8D95` 26 times (settings/rows.tsx:15,21,
climbsheet/ClimbSheet.tsx:483,491, climbsheet/forms.tsx:24, spray/ProblemSheet.tsx:361,578,592, gympage, lists, inbox,
legal, feed/glass…), `#D9D8DE` 11, `#C9C8CE` 5, `#E4E3E8` 2, `#E8E7EC` 2, `#A9A8B0` 3, plus `you/sheetParts.tsx:15`
`MUTED = '#9A99A2'` (one digit off `--fg-muted` `#9A99A1`). About 50 places. DESIGN: "Text has two levels… No third
grey." Result: section labels in Settings (`#8E8D95`) are a different grey from row values (`--fg-muted`) in the same
sheet. Fix: `text-fg-muted` for quiet text, `text-[color:var(--gk-icon)]` (or a `text-icon` theme color) for icons;
replace the constants in the kit first, then the copies.

### style-2 (medium, defect) A fourth grey that fails contrast
`you/sheetParts.tsx:16` `QUIET = '#77767E'`, used at `you/ProfilePage.tsx:311` (the chart's axis labels, 12 px) and
`:378` (zero counts), and `climbsheet/ClimbSheet.tsx:387` ("Loading"). On the sheet fill `rgb(30 30 35)` that is about
3.7:1, under the 4.5:1 the design sets for text. Fix: `--fg-muted`.

### style-3 (medium, defect) Accent color (beta) only recolors half the app
Settings sheet, "Accent color (beta)" (`mapfirst/sheets/SettingsSheet.tsx:275`, `settings/MapPages.tsx:88`). Picking
Momentum sets `html[data-accent]`, which changes `--indigo`, `--bar`, `--ink-yours-text` (tokens.css:126-145), so
`.vekt-cta` buttons and `text-yours` go amber. `--select` does not change, so every `.vekt-glass-fill` action, every
`GlassSwitch` (`settings/rows.tsx:70`), the whole setter side, and the hard-coded `KIT_ACCENT = '#FF4FA3'`
(`climbsheet/zoneTint.ts:7`, used by the climb sheet at Memorial and every spray sheet) stay pink. A climber on
Momentum sees amber "Sign in" beside pink switches and a pink Log tile. Fix: give `--select` / `--on-select` the same
`[data-accent]` overrides and read `var(--select)` in zoneTint, or remove the beta row.

### style-4 (medium, design-choice) The climb sheet's main action is filled with wall color
`climbsheet/ClimbSheet.tsx:454` `style={{ background: accent, color: ON_ACCENT }}` where `accent = fillFor(gym, wall)`:
turquoise on Comp/Geo/Arch, sky on Hummingbird/Wave, near-white on Pearl. Project and Beta beside it set their words in
the same color (`:461`, `:466`). Core look: wall color "Never on a rim, a fill behind words, a heading or a chart" and
"The one main action is indigo [now pink]". `design/sheet.css:8` says the opposite ("A caller's inline background (a
wall's accent) wins"). So Log a send is turquoise at Silver Street, pink at Memorial and pink on a spray problem
(`spray/ProblemSheet.tsx:335`). The owner picks: main action always pink, or rewrite the rule.

### style-5 (medium, design-choice) The "one main action" comes in four heights
Spec: 48 px, 16 px text. Shipped: 44 px (`.vekt-cta` default `tokens.css:487`; spray `GLASS_TAP vekt-glass-fill` at
`spray/SprayListPage.tsx:147`, `WallLists.tsx:132`, `ListOrderEditor.tsx:99`, `StaffPhotoPanel.tsx:76,129`,
`ProblemSetter.tsx:60`; "Sign in" on spray pages), 48 px (setter `fields.tsx:64,95`, `SetterShell.tsx:401`), 50 px
(`settings/rows.tsx:158`, `you/sheetParts.tsx:145`, `spray/FilterRows.tsx:118`, `setter/day/DayBoard.tsx:941`,
`screens/Welcome.tsx:51`), 60 px tile (`climbsheet/ClimbSheet.tsx:453`, `spray/ProblemSheet.tsx:74`). Pick one height
for a full-width main action (the 60 px tile row can stay as its own thing) and set it in `.vekt-cta` and one shared
class.

### style-6 (medium, defect) Small buttons under the 40 px step on climber sheets
`GlassTile` pills at 32 px: `feed/glass/SessionView.tsx:232` (Save the send), `:266` (Delete the send),
`feed/glass/parts.tsx:132`, `lists/glass/ListView.tsx:146` (Delete the list). 34 px: `settings/ImportRows.tsx:14`.
36 px: `climbsheet/SendLine.tsx:65` (Undo), `climbsheet/pages.tsx:117` (Post), `:311`, `lists/AddToList.tsx:129`,
`screens/AdminReports.tsx:52`, `setter/admin/WallsAdminScreen.tsx:156,159`, `setter/WallScreen.tsx:479`. Spec: chip
40, button 44. "Delete the send" at 32 px next to "Save" at 32 px is also a tight target for a destructive tap. Fix:
`h-10` for these (visual change is 4 to 8 px).

### style-7 (medium, defect) Errors are red on the setter side and uncolored on climber and spray
DESIGN: "Red `--red` is for rivals and errors." Setter: `text-ink-vermilion-text` on 96 lines. Spray: 58
`role="alert"` paragraphs with no color class (for example `spray/SprayLogPanel.tsx:223`, `spray/ProblemSheet.tsx:356`,
`spray/SprayListPage.tsx:145`). Climber sheets: `settings/rows.tsx:21` (`alert` is `font-medium text-fg`),
`you/ProfilePage.tsx:471` (muted), `legal/Legal.tsx:109` (plain). A failed save on a spray list reads like an ordinary
note. Fix: one shared error class (`text-ink-vermilion-text`) used by all three.

### style-8 (medium, defect) Four reds, and the one used on destructive buttons is under 4.5:1
`var(--red)` `#F15060` as words: `climbsheet/forms.tsx:22`, `spray/glass.tsx:123` (GlassConfirm "yes"),
`feed/glass/SessionView.tsx:266`, `lists/glass/ListView.tsx:146`. On the sheet (`#1E1E23`) that is about 4.3:1, and
lower on a flat glass button (0.1 white over the sheet). The tokens already have the text-safe red
(`--ink-vermilion-text` `#FF6B7B`, tokens.css:107) and the setter uses it. Other reds: `#FF6961` on
`rgb(255 69 58 / 0.22)` (`settings/rows.tsx:159,170`, `settings/ImportRows.tsx:16`, `screens/AdminReports.tsx:54`),
`#FFB4AB` (`screens/Onboarding.tsx:134,217,365`), `#FF5A4E` / `#FF5A4F` (`setter/board/MapBoard.tsx:56`,
`setter/day/DayBoard.tsx:36`, one digit apart). Fix: words in `--ink-vermilion-text`, marks in `--red`.

### style-9 (medium, design-choice) The setting day board draws its own controls
`setter/day/DayBoard.tsx:941` (main action: raw `<button>`, 50 px, inline `background: '#FF4FA3'`, words `#121214`
where the setter fill uses `#1A0B3D`), `:1018-1020`, `:1130-1155` (round buttons and text links drawn in place),
`setter/day/day.css:5-25` (its own glass recipe `--g6-*`, `.vekt-glass` overridden to solid `#26262a`),
`setter/board/GradePanel.tsx:72,102,150` (54, 30 and 34 px buttons, `#A9A8B0` text), `setter/board/MapBoard.tsx`. The
owner asked for glass only on this screen's nav (2026-12-18), so the look is chosen; but it is the live setter Map tab
at Silver Street (`VITE_BELT=1`) and it shares no button, color token or size with the other setter screens. Checklist
item 6: "A screen that draws its own button is a bug." Choice: fold the solid look into the kit as a named variant, or
record the day board as an exception in DESIGN.md.

### style-10 (low, defect) The words on the pink fill are three different near-blacks
`--on-select` `#1A0B3D` (kit and setter, `sheet.css:11`), `ON_ACCENT = '#101113'` (`climbsheet/zoneTint.ts:9`, climb
sheet and spray), `#121214` (`setter/day/DayBoard.tsx:941`). Same pink button, three ink colors. Fix: `var(--on-select)`.

### style-11 (low, defect) Pink is hard-coded in six places instead of the token
`climbsheet/zoneTint.ts:7`, `setter/day/DayBoard.tsx:35`, `setter/data/CardsScreen.tsx:210` (`accent-[#FF4FA3]`), and
`setter/setter.css:19,21` (`--setter-accent-press: #ff6fb5` instead of `var(--ink-yours-text)`). The next accent change
(there have been three in a month) will miss them. Fix: `var(--select)`.

### style-12 (low, defect) Page and surface colors written as hex instead of `--bg` / `--tile`
`bg-[#121214]` (`setter/PlanScreen.tsx:373`, `setter/board/MapBoard.tsx:1152`, `setter/data/CardsScreen.tsx:166`),
`bg-[#1C1C21]` on the setter sheet's foot (`setter/Sheet.tsx:151`; the sheet around it is `rgb(30 30 35)`, so the foot
is a slightly different color from its sheet), `bg-[#26262A]` (`CardsScreen.tsx:175`), `#1C1C20` five times in
`DayBoard.tsx:947-1050`, `bg-[#2B2B31]` (`setter/board/useDrag.tsx:149`), `bg-[#1c1c1e]` (`spray/ProblemLayer.tsx:116`),
`bg-[#2a2a2e]` / `bg-[#1C1C1F]` (`beta/BetaPlayer.tsx:210,250`). Checklist item 1. Fix: `bg-bg`, `bg-tile`,
`bg-[var(--gk-sheet-fill)]`.

### style-13 (low, defect) "Ink on white" is written 14 times as `text-[#121214]`
`design/sheetKit.tsx:325`, `setter/fields.tsx:177,211`, `spray/glassRows.tsx:68`, `map/ClimbRows.tsx:69,175`,
`setter/CalendarScreen.tsx:37`, `setter/GymFloorMap.tsx:858`, `setter/board/GradePanel.tsx:150`,
`setter/climb/ColourGradePicker.tsx:31`, `setter/zone/WallSwipe.tsx:106,111`, `setter/board/MapBoard.tsx:966`, plus
`CHOICE_PICKED = { background: '#F2F2F3', color: '#121214' }` (`spray/glass.tsx:119`). Fix: `text-bg` / `bg-fg`.

### style-14 (low, design-choice) Three text-field looks
`settings/rows.tsx:170` (48 px, radius 14, fill 0.07, 17 px, white focus ring), `climbsheet/forms.tsx:24` and
`spray/GlassReport.tsx:17` (radius 14, fill 0.06, 16 px, 1 px ring, `#8E8D95` placeholder), `setter/fields.tsx:29`
(44 px, radius 12, fill 0.06 + inset hairline, pink focus ring). A comment box on a climb and a name field in Settings
do not match. Pick one and export it from the kit.

### style-15 (low, design-choice) Row heights differ between the kit and setter lists
Kit `SheetRow`: 50 px, 60 with a second line. Setter rows drawn in place: 56 px (`setter/TagsScreen.tsx:223`,
`setter/TasksScreen.tsx:136`, `setter/data/ExportScreen.tsx:13`, `setter/publishing/FixListScreen.tsx:35`), 48 px
(`setter/admin/WallsAdminScreen.tsx:163`, `setter/plastic/PlasticSendScreen.tsx:85`), 50 px
(`setter/publishing/FixListLink.tsx:15`). Checklist item 10 ("Are lists `SheetRows`").

### style-16 (low, design-choice) Setter section heads come in two styles
`sectionTitle` 20 / 800 (`setter/fields.tsx:27`, also `setter/board/WallBoard.tsx:221,242`,
`setter/setters/SetterCard.tsx:44`) and `text-[17px] font-semibold` (`setter/GymScreen.tsx:139`,
`setter/PlanScreen.tsx:285`, `setter/WallScreen.tsx:767,808`, `setter/zone/*`, `setter/board/PoolSheet.tsx`…). The
written scale has 17 for section heads and 800 only for titles and big numbers.

### style-17 (low, design-choice) Spray page titles are 17 / 600 centered; every other title is 22 / 800 left
`spray/glass.tsx:166` against `.type-title` on sheets and `setter/SetterShell.tsx:293,346`. Spray is the only
full-page climber surface, so it may be meant; it reads as a different app's header next to a sheet.

### style-18 (low, defect) 14 px text is off the scale, mostly on the setter side
83 uses of `text-[14px]` (setter 45, including `fields.tsx:34` chips and the day board's notes; log 8; map 6). Scale:
13 label, 15 rows, 16 body. Also `text-[12.5px]` 10 times in `map/`, `text-[10px]` 7 and `text-[11px]` 7 in setter.

### style-19 (low, defect) UK "Grey" in visible color names
`feed/glass/parts.tsx:30` and `climbsheet/climbFacts.ts:8` (a climb's color word in its title), `setter/TagBadge.tsx:103`
(tag color name), `packages/shared/src/holdName.ts:12`, `setterColorNames.ts:28`. Elsewhere UI copy says "color"
(`Strip by color`, `Accent color`). Check stored values before changing shared names (a setter color named "Grey" in
data is a key, not copy).

### style-20 (low, defect) Curly and straight apostrophes are mixed in UI copy
Setter strings use `’` 246 times and `'` in others; spray uses straight (`"Couldn't load the photo."`); climber sheets
mix (`climbsheet/pages.tsx:251` curly, `ClimbSheet.tsx:437` straight). Pick one (curly reads better in Bricolage).

### style-21 (low, defect) `.vekt-cta` has its own focus ring color
`tokens.css:511` uses `--accent-mark` (pink); `glass.css:175-177` says "The app's one focus ring… `--fg`, not the accent".
Keyboard focus is white on glass buttons and pink on `.vekt-cta`.

### style-22 (low, defect) Two old-look dialogs still show in the map-first app
`push/PushAskSheet.tsx:45` (`bg-tile`, `border border-hair-strong`, `rounded-2xl`, no grabber, `.vekt-cta` at 48 px,
scrim `bg-fg/40`, which is a light grey veil on a dark app) is opened from `screens/Map.tsx:942` in both modes, after
the tick screen. `gym/GymFirstRun.tsx:49` in glass mode uses the sheet's class but not `GlassSheet` (no grabber, cannot
be dragged). Fix: render both through `GlassSheet`.

### style-23 (low, defect) Prototype routes ship in production
`router.tsx:351-352`: `/lab/world` and `/lab/halftone-map` have no `import.meta.env.DEV` guard (the three routes around
them do). Lazy chunks, so no cost to first load, but a typed address opens a prototype with fake data in the live app.

### style-24 (low, defect) Light-mode and indigo leftovers in the tokens
`tokens.css:148-161` `[data-surface="paper"]` (light-card glyph colors), `:13` `--cobalt: #6F00FF`, `:163-177` `--vk-*`
purples (`#9D4DFF`, `#C3A8FF`) still painted by `VektGlyphContent` on the map key and bounty markers
(`map/MapKey.tsx:52`, `map/BountyMarkers.tsx:21`), `index.html:2` `data-theme="dark"` that nothing reads,
`styles/palette.ts`. setter.css:17 says "No indigo or purple next to it [pink]"; the game glyphs are still purple.
Only seen at game-on gyms.

### style-25 (low, defect) DESIGN.md "Core look" no longer matches the code
See the table above (accent, title size, flat glass, sheet fill, setter picked chip) and the stale comments. The
checklist at the end of Core look would fail every screen on item 4 ("indigo main action") as written. Docs-only fix.

## Wording

Same job, same word, mostly. Close and Back are consistent (round glass button, "Close" / "Back" labels). Differences:
- Backing out of a question: climber and spray say "Cancel"; the setter side also says "Keep it" (`setter/ColorsScreen.tsx:205`, `setter/TagsScreen.tsx:146`, `setter/day/DayBoard.tsx:1065`).
- Failed save: "That didn’t save. Try again." (setter, 8 places), "Didn’t save" (`setter/ColorsScreen.tsx:82,162`),
  "Didn’t remove." (`setter/TagsScreen.tsx:149`), "Couldn't save. Try again." (climber), "Not saved. Try again."
  (`feed/glass/SessionView.tsx:105`).
- "Save" vs "Done": both used for committing a form on spray (`Save changes`, `Done`); not checked screen by screen.
These were not raised as separate findings.

## Dropped (not in the 25)

About 8 smaller items: one-off shadows (21 arbitrary `shadow-[…]` values, none repeated more than 7 times);
`rounded-lg/xl/2xl` on old-look fallbacks that only draw with map-first off; `AMBER = '#FFB020'` defined twice in
`setter/board`; `tracking-[0.18em]` on the crew invite code; `text-white/NN` on the onboarding poster (on a photo, so
fair); the old `.vekt-chip` picked look (tint + accent ring), which only shows on old pages; `Glass`/`GlassTile`
60 px tiles with a 16 px radius (from the approved mock-up, against "round or pill only"); and charts (left alone, as
DESIGN says the chart style is still open).
