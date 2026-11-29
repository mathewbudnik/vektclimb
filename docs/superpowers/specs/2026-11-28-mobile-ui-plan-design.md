# Mobile UI plan (2026-11-28)

Why: the owner tried the live build on an iPhone and said it "feels awful": slow navigation, an ugly Divisions stack, a bad helix, and broken responsive layout. This plan comes from a signed-in walk through every screen at 390×844, 375×667 and 1280×800 (local worker, build 89dd144). It gives one set of phone rules so the four sessions build the same app.

Order of authority: `DESIGN.md` sets the look. This plan says how that look fits on a phone. Where they clash, fix `DESIGN.md` in the same change.

## What the walk found

The thing that hurts most is that **the main content sits below the fold on every main tab**. The furniture on top of each screen is bigger than the content it introduces:

| Screen | Height used before the main content (390×844) | What the climber came for |
|---|---|---|
| Map | about 200 px of HUD: 3–4 rows of bordered pills | The map. It's left as a small band with empty space below it |
| Divisions | about 330 px of stack plus 80 px of tier tabs, then the hero card | The standings. At 375×667 not one row shows |
| You | name, chip, two sentences, then the week | Fine at the top. Below it, the helix area is mostly empty: a lone "V2" axis label and faint lines |
| Crew (no crew) | a stack of empty grey placeholder lines, then "No climbers yet" | The Start / Join form, which sits half way down |

Other findings, by screen:

- **Onboarding:** the gym picker opens over the name form and blocks Save until a gym is picked. The tab bar shows during onboarding. There is a large empty gap at the top.
- **Map HUD:**
  - Bordered pills are used for everything: view switch, tier, status, Sections. Key and Fit are bare text next to the pill-shaped Sections.
  - The "↗" reset-direction icon is unclear, and it stays on top of an open sheet.
- **Map labels:** section badges overlap walls.
- **Key popover:** it still explains "Pins", which no longer exist (`map/MapKey.tsx`).
- **Wall open (390):** the climb tile collides with the "Portside, base 57% held" focus tag. The lifted wall is tiny.
- **Sections sheet:** the "Momentum Silver Street" title wraps to two lines.
- **After a log:** the unverified notice covers the sheet's climb rows.
- **Divisions:**
  - The tier tab row runs past the screen edge at 390 and 375 (Spectre, Jade, Terranova, Alphane).
  - The stack's tier labels collide with the slabs.
  - At 1280, the tier tab labels are clipped.
- **You:** the hint "Scout a climb you sent to light its style" is truncated.
- **Inbox, Settings and Privacy:** fine. No horizontal overflow anywhere except the Divisions tab row.
- **Tick moment:** good. Leave it.

## System rules (every screen, phones under 1024 px)

1. **The first screen shows the main content.** On a 375×667 phone, the thing the tab is for (map, standings rows, your stats, the crew form) starts above the fold. Decoration (stack, helix, hero art) goes beside or below the content, or shrinks to fit. Strava does this: the feed or leaderboard is visible right away, and the art comes later.
2. **One header.** A 56 px bar with a centred title and at most one icon on each side (back on the left; bell or one action on the right). Nothing else is stuck to the top of the screen. The map has no title bar: its HUD is its header (rule 3).
3. **The map HUD is at most two rows and about 96 px.**
   - Row 1: the view switch (Crew | Solo) as one segmented control, with the status as small text beside it.
   - Row 2, only in Solo: the tier filter as a horizontally scrolling chip row.
   - Key, Fit and Sections sit in one corner as a vertical stack of 44 px round icon buttons, with their labels for screen readers.
   - Remove the "↗" reset icon, or merge it into Fit.
   - Everything in the HUD hides while a sheet is open; this already happens for walls and should happen for sections too.
4. **One control language.**
   - Segmented control: switching views of the same thing (Crew/Solo, This week/Last week).
   - `.vekt-chip`: filters and picks.
   - `.vekt-cta`: the one main action on a screen.
   - Round icon button: map tools.
   - Bare underlined text only for links inside prose.
   - No bordered pill for text that you can't tap (status lines are plain text).
5. **Horizontal rows of tabs or tiers scroll; they never overflow or wrap.** Use `overflow-x-auto`, snap to items, keep the active item in view (`scrollIntoView({inline:'center'})`), fade the edges, and keep labels whole at 12–13 px.
6. **Sheets:**
   - A grab handle and one title line, truncated with an ellipsis and never wrapped (put the full name in `title`).
   - Notices inside a sheet go in the flow, above the rows they're about. They never sit on top of the rows.
   - Sheet heights are 40% (peek) or 90% (full), and the sheet is dragged between the two.
7. **Touch and spacing:**
   - Tap targets are at least 44×44 px.
   - Screen gutter is 16 px.
   - Vertical rhythm is 8 px steps. Gaps between sections are 24 px, and there are no 40 px-plus empty bands.
   - Respect `env(safe-area-inset-*)` on the top bar, the tab bar and the sheets.
8. **Tab bar:** shows only on the four main tabs. It is hidden in onboarding, the tick moment, and full-screen sheets.
9. **Empty states:** one line saying what to do, plus the action, at the top. No grey skeleton lines for data that will never come. Skeletons only while loading, and only for at most about 1 s before they become the real thing.
10. **Text never truncates mid-sentence.** Hints and sentences wrap. Only names and titles get an ellipsis.
11. **Motion on phones:**
    - Tab switches show the new screen within 100 ms. Show cached content first, then update.
    - Heavy canvases (stack, helix) mount after the first paint, and pause when they're off screen or the tab is hidden.
    - Honour `prefers-reduced-motion`.
12. **Check at 375×667, 390×844 and 1280×800** for every change, with screenshots (the CLAUDE.md verification rule).

## Per-screen targets

### Map (home)
- **HUD:** follows rule 3. Section badges move off the wall faces (offset or leader line), or hide below a zoom threshold.
- **Open wall:** the tile and the focus tag never overlap. When both are wanted, the tag goes into the tile header.
- **Key:** drop the "Pins" text and describe only what the map shows now.
- **Sections sheet:** follows rule 6.
- **Unverified notice:** goes in the flow, above the rows (rule 6).

### Onboarding
- **Order:** pick the gym first, as a full-screen list. Then the name, then Save. Never a dialog stacked over the form.
- **Layout:** no tab bar, content starts at the top, and Save is a `.vekt-cta` pinned above the keyboard or safe area.

### Divisions (Duolingo Leagues)
- **First screen at 375×667, top to bottom:**
  1. The tier strip, as a scrolling chip row (rule 5).
  2. A compact league card: crest, name, "1 day left", and the promote and drop rule in one line.
  3. This week / Last week.
  4. Standings rows, with at least 3 rows visible.
- **The stack:**
  - On phones it moves out of the top position. It becomes a smaller (≤ 200 px tall) element in the league card or below the standings, or it opens from a "See the ladder" button.
  - Its labels must not collide.
  - The stack is cut down to a static image or a cheaper render on phones (the divisions-stack session decides how).
- **Desktop:** tier labels are no longer clipped at 1280.

### You (Strava You + helix)
- **Top:** name, then stats. The week and the division card stay as they are.
- **Helix on phones:**
  - A fixed-height block (≤ 360 px) with a clear title and the Terrain / Holds / Movement mix shown as text first.
  - The 3D view loads after first paint, and only once it scrolls into view.
  - When the climber has no data, show a short empty state instead of an empty 3D frame with a stray "V2" axis.
- **Hint:** "Scout a climb you sent to light its style" wraps (rule 10).

### Crew
- **No crew:** "Start a crew" and "Join with a code" form the first screen, under one line of explanation. Drop the empty placeholder lines.
- **With a crew:** follows the DESIGN.md bones: club header, sub-tabs as a scrolling row (rule 5), quest strip.

### Inbox, Settings, Privacy
These are fine. Apply the header (rule 2) and spacing (rule 7) only.

## Who does what

Shared pieces belong to **layout-pass**: the header component, the tab bar, the sheet, the segmented control, the chip-row scroller and the map HUD. Other sessions use those pieces and don't edit them; if they need a change, they ask layout-pass. Each session touches only its own screens.

| Session | Owns |
|---|---|
| layout-pass | System rules 2–10, Map HUD and labels, Key copy, sheets, onboarding, Crew, Inbox, Settings, Privacy, the tick moment (no change), and the shared scrolling chip row that Divisions uses |
| divisions-stack | Divisions screen layout and the stack (size, cost, labels, where it sits on phones, desktop label clipping) |
| helix-phone | The helix block on You: size, lazy mount, empty state, text-first mix, the truncated hint |
| nav-speed | Rule 11: tab switch within 100 ms, cached-first screens, heavy canvases deferred and paused, bundle size. No layout changes |

**Done for each session:** its screens meet the rules above at 375×667, 390×844 and 1280×800, with screenshots. There is no horizontal overflow (`document.documentElement.scrollWidth === innerWidth`). The e2e suite passes, apart from the known port-hardcoded specs (multi-gym-fixes, crew-map:135).
