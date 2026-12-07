# The Strava pass (2026-12-06)

The owner looked at the Divisions mockups and said the app "feels AI generated", "unprofessional", the icons "too bulbous" and the contrast "not right". They asked for a big Strava pass: clean and professional, a plain white or black page, one accent colour, and a small taste of climbing that isn't a cliché. They saw Divisions redone this way (white and black frames, `strava-pass/divisions-*.jpg`) and said "Yes, app-wide" on 2026-12-06.

**What the owner approved:** the look in those frames, which is a plain white or near-black page, indigo only on what's yours or active, thin outline icons with the active tab filled, medium-weight type, plain rows, and Log as a plain icon in the tab bar.

**What is Claude's call, open to veto:** everything else in this spec, including the exact token values, the Divisions details marked *(Claude)*, and the build order.

Reference: Strava's own App Store screenshots (feed, record, activity, maps) on [Strava's App Store page](https://apps.apple.com/us/app/strava-run-bike-walk/id426826309). They aren't copied into the repo.

Mockups (static HTML at 390 px, add `#dark` for black) are in `docs/superpowers/specs/strava-pass/`:
- `divisions.html` (an example board of 8, where only Boodnik's 50 XP is real)
- `divisions-signed-out.html` (today's real board)
- screenshots of both, in both modes

## What makes Strava look like Strava

1. **A plain page.** White in light mode, a neutral near-black in dark. No tint and no pattern. Colour comes from content: maps, photos, your own data.
2. **One accent, rationed.** Strava's orange appears only on the active tab, what's selected, your own data and the main button. Everything else is black, white and grey.
3. **Thin outline icons.** Only the active tab's icon is filled, in the accent.
4. **Medium-weight type.** Titles are semibold, never black-weight. Stats are a small grey label over a semibold number, with no boxes.
5. **Plain lists.** Hairline dividers, sentence-case section names, round avatars, and a thick grey band between sections.
6. **Round pill buttons.**

## VEKT's version

### Colour

| Token | Light | Dark |
|---|---|---|
| `--bg` page | `#FFFFFF` | `#121214` |
| `--tile` sections, sheets, the band between sections | `#F2F2F4` | `#1C1C1F` |
| `--fg` | `#16141C` | `#F2F2F3` |
| `--fg-muted` | `#6B6875` | `#9A99A1` |
| `--hair` | `#E4E3E8` | `#2A2A2E` |
| Accent fill (`--indigo`) | `#6F00FF` | `#7C1FFF` |
| Accent as text | `#5A00D1` | `#B38BFF` |
| Accent tint (your row) | indigo 7% | indigo 16% |

- The accent goes only on: the active tab, selected states, your own row and numbers, progress bars, and the primary button. It never goes on headings, borders or decoration.
- Rival red stays for rivals on the map and in duels. The eight hold inks stay on the map and on hold dots.
- Contrast, computed:
  - Text: fg 18.3 / 16.7; muted on page 5.4 / 6.6; muted on tile 4.9 / 6.0; accent text on page 8.9 / 7.2; accent text on your row's tint 7.8 / 6.5; white on the indigo button 6.7 / 6.0. All pass 4.5:1.
  - The progress bar in dark fails 3:1 (`#7C1FFF` on its `#2A2A2E` track is 2.4), so in dark the bar fill is the accent-text colour `#B38BFF`.
  - Crests: their light tones vanish on white (silver's highlight is 1.3:1 on `#FFFFFF`), so on the white page crests use the deeper light-surface tones `DivisionCrest` already has (`--crest-*`). Re-check each one.
- **Tokens not in the table:** `tokens.css` also has `--hair-strong`, `--grid`, `--screen`, `--seam`, `--screen-page`, `--lip-opacity`, `--gold-text` and the `--vk-*` icon tones. Foundations maps every one: neutral versions where they're still used, removed where they only served page patterns.

### Type

- Chivo stays, at 400, 500 and 600 only. No 700 to 900 in the UI.
- Sizes:
  - top bar title 17
  - screen heading 22
  - stat number 22
  - body and row names 15
  - meta lines 13
  - tab labels 11
- No uppercase letter-spaced labels and no giant headline numbers.

### Icons

- Remix **Line** for UI and tab icons (the same library, the thin variant).
- The active tab swaps to its Fill icon, in the accent.
- Game marks (VektGlyphs) are drawn only where the game needs them, not as chrome.

### Controls

- **Primary button (owner, 2026-12-06: "Round pill"):** an indigo pill, 44–48 px tall, with white semibold text. On press it scales to 0.97 and darkens, then springs back (`divisions-signed-out.html`). This replaces the cut-corner press-depth `.vekt-cta` from PR #18; the class name can stay. Cut-corner shapes are retired.
- **Secondary button:** a hairline-outlined pill, or plain accent text.
- **Tabs inside a screen:** full-width underline tabs. The selected one gets fg text and a 2 px accent underline.
- **Tab bar:** five equal tabs with the icon over the label. Log is a plain outline icon (`add-circle`) like Strava's Record, not a raised button.

### Layout

- 16 px side margins.
- Rows are 56–64 px, split by hairlines.
- Section headers are sentence case, 15 px semibold, with no eyebrow.
- Sections are separated by an 8 px `--tile` band.
- Stats are label over number, up to three across, with no boxes.
- Avatars are round. With no photo, they show initials on `--tile`.
- Your own row has the accent tint, an accent avatar and an accent name.

### The climbing touch

- **Hold-colour dots.** A small dot in a real hold colour sits next to a grade, the way the gym tags climbs. On a climb row (wall sheet, log) it's that climb's own hold colour from Plastic.
  - On a leaderboard row it's **not decided**. It could be the hold colour of the climber's hardest send this week, which needs a new worker field because `LeagueRow.grade` has grades only. It could also be the gym's colour for that grade, if the gym grades by colour. The owner is a setter and should pick.
  - The row shows the grade the climber sends consistently (`grade.consistent`), as today. The mockup's dot colours are made up. It's quiet and real, with no ropes, carabiners or chalk motifs.
- **Division crests** stay, small: one per screen header, plus the 16 px mark on the promotion line.

### Keep out

- Tinted page colours (periwinkle, aubergine).
- Page patterns.
- Cut-corner shapes.
- Material cards (wood, brushed metal, foil).
- Medal tiles.
- Outlined tags.
- Black-weight type.
- Uppercase eyebrows.
- Nike-style giant numbers.
- Stacked slogans.

The map's floor halftone is the map's art, not page chrome. Leave it for the map step.

## Divisions with the pass (the first screen)

In order from the top:

1. **Top bar:** "Divisions" with an outline bell.
2. **Header:** crest (44 px), "Bronze League", and under it "Silver Street · ends Thursday".
3. **Stats:** Your rank / This week (XP) / Days left. When signed out it shows climbers / days left.
4. **Goal line,** from `reachToNext` *(Claude)*:
   - `xp`: "40 XP to Silver · Top 5 move up" over a 4 px bar. The bar runs from your XP to the last up spot's XP.
   - `in`: "In the top 5 · hold it to reach Silver", with a full bar.
   - `rule`: "Top 5 move up to Silver" with no bar. This is the live board today, and when signed out the line is replaced by the sign-in block.
   - `top`: "Top division", with no bar.
5. **8 px band.**
6. **Week tabs:** This week / Last week as underline tabs.
7. **Section header:** "8 climbers".
8. **Ladder rows:** rank, avatar, name, hold dot + grade · sends, then XP.
   - An accent line, "Top 5 move up to Silver", sits after the last up spot.
   - A red line, "Bottom N drop to …", sits before the drop zone (not on Bronze).
   - Your row has the tint and pins to the bottom when you scroll past it.
9. **Footer line:** "Ties go to whoever got there first."

Last week: each row shows its outcome (Up / Stayed / Down) in muted text.

**Signed out** *(Claude)*: header, then stats (climbers, days left), one line ("Every send scores XP. Climb this week to join the Bronze League."), then a full-width "Sign in to join" button. The ladder follows.

**Removed from Divisions** *(Claude; the floor-picker strip and the wood card were the owner's complaints)*:
- the floor-picker chip row
- the wood/material card
- the cut-corner week switch
- medal tiles
- the "New" tag
- the 3D stack on phones

On desktop, the stack stays beside the board until the Map step decides its fate. The other eight divisions are one tap away from the header crest, in a sheet listing all nine as rows.

## You with the pass (owner yes, 2026-12-06)

Mockup `strava-pass/you.html` (`#dark`, `#out`), screenshots `strava-pass/you-*.jpg`. Built: `docs/screenshots/you-strava-pass/`.

In order from the top:

1. **Identity:** a round indigo avatar with initials, the name at 22, then "Level 7 in Core · 480 XP to level 8" and the style titles in 13 px muted text. Under it are three stats: Grade (or New) / Hardest / Total XP. The outlined grade badge is gone.
2. **Division row** (`profile/DivisionRow.tsx`): crest, "Bronze League", and "6th of 8 · Silver Street" under it (plus "Peak Gold" once your peak is higher). The rank comes from the live board when it has loaded, so it matches Divisions. The goal line and bar are Divisions' `goalLine`. The whole row opens Divisions. The wood card, hex route, "#" tag, promotions and podiums are removed; `DivisionCard.tsx` and `divisionMaterial.ts` are deleted.
3. **This week:** Sends / Flashes / Sessions, then the 8-week line in the bar colour, with muted labels and a hairline base.
4. **Climber DNA:** the style name in sentence case at 600, with no box around the strongest pair. The helix is unchanged.
5. **Grade pyramid, personal bests, sessions + projects, trophies, your ink, then Settings / Sign out as plain rows.** Each section has the 8 px band above it and a 15 px header.

Signed out: one line, a full-width "Sign in" pill, then "Climber DNA · An example climber." over the example DNA.

On desktop, identity, division and this week sit in a 4-column left rail beside the DNA; everything else runs full width under them.

## Build order

One branch and one PR each, cut from the latest `origin/main`. Each is checked at 390 px and on desktop, in both modes, with screenshots.

1. **Foundations** (`claude/strava-foundations`): tokens (colour table above), type weight cap, pill `.vekt-cta`, Remix Line icons with Fill when active, and the tab bar with Log as an icon. Touches `styles/tokens.css` and `design/*`. Every screen changes at once, so this goes first and alone.
2. **Divisions** (`claude/divisions-redesign`): `Stack.tsx`, `stack/Board.tsx`, `LadderSheet.tsx`, `WeekResult.tsx`. Drops the `DivisionCard`/`divisionMaterial` use on this screen.
3. **You**: the `you-page` spec gets rewritten to this pass before it's built.
4. **Crew, Settings, the log sheet, and the Map HUD and wall sheet.**

**Before step 1:** this spec and DESIGN.md are uncommitted on `claude/divisions-redesign-c0b4b9`. They need a commit and a PR into `main` before a foundations branch cut from `origin/main` can see them.

Check open worktrees that touch `design/TabBar.tsx` and `styles/tokens.css` (the `feed` branch adds a tab) before starting foundations.

**Not decided here:**
- What the hold dot means on a leaderboard row.
- Whether the tick moment and promotion screens keep any material or finish ("Game feel" wants unlocks to feel like gear).
