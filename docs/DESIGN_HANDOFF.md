# Design & Structural Bones Handoff (`2026-11-26`)

> **Note for concurrent agents (Claude / Antigravity):** Read this alongside `DESIGN.md` before modifying UI screens or shared styles.
> **Active Art-Direction Audit (`2026-11-27`):** See [DESIGN_AUDIT_SPEC.md](./DESIGN_AUDIT_SPEC.md) and PNGs in `docs/screenshots/indigo-audit/` for the 3D Direction-A icon set, Indigo Albers palette, rounded tile grammar, Crew Crown-Climber mascot, and 4 ultra-simple abstract identity marks (`I1`–`I4`) awaiting audit.

## 1. Locked Direction
`DESIGN.md` has been updated to lock VEKT's visual and structural skeleton around a three-app fusion:
- **Strava:** 4-tab navigation (`Map`, `Divisions`, `Crew`, `You`), Segment duel bars on `WallSheet`, Strava Club layout with underlined sub-tabs (`Overview`, `Roster`, `Walls`, `Activity`) on `Crew`, and athlete summary + training mix on `Profile`.
- **KAYA Climb:** Physical hold-color indicator dots (`data-hold-dot`) next to `[data-climb-grade]` rows on `WallSheet`, fast one-tap climb marking (`Log` / `Sent` / `Flash` with optional details after), and high-contrast grade legibility.
- **Duolingo:** Tactile 3D-lipped primary CTA buttons (`.vekt-cta`), 9-Crest League ladder with promotion/drop bands (`Bottom 5 drop to Terranova`), full-screen `TickMoment` celebrations, and a **Weekly Crew Quest** banner on `Crew`.

## 2. Files Added / Modified as Project Bones
1. `DESIGN.md` — Locked Strava × KAYA × Duolingo architecture, tokens, and keep-out rules.
2. `CLAUDE.md` — Added pointer to this handoff doc.
3. `apps/web/src/styles/tokens.css` — **Appended** `.vekt-cta` (Duolingo 3D-lipped primary button) and `.vekt-chip` (tactile `min-h-11` secondary action/pill) inside the first `@layer components` block, plus `prefers-reduced-motion` parity. Existing `@keyframes` (`div-*`, `ribbon-breathe`) were left untouched.
4. `apps/web/src/design/LogButton.tsx` — Upgraded primary `Log {count}` button to `.vekt-cta` while keeping `min-h-11`, `disabled`, and `aria-label` intact.
5. `apps/web/src/map/WallSheet.tsx` — Added:
   - Strava Segment territory duel bar (`[data-segment-duel]`) inside `Sentence` / header when `layer?.standings` has scores.
   - KAYA physical hold-color dot (`[data-hold-dot]`) beside `[data-climb-grade]` (while preserving exact `[data-climb-grade]` text e.g. `V4 Red` required by `e2e/map.spec.ts`).
   - `.vekt-chip` on climb mark toggles (`[data-state]`) and `.vekt-cta` on the footer `Log` primary button.
6. `apps/web/src/screens/Crew.tsx` — Upgraded `Joined` to Strava Club bones:
   - Club header + seat summary + underlined sub-tabs (`Overview`, `Roster`, `Walls`, `Activity`). `Overview` (default) keeps `[data-roster]`, `Walls your crew holds`, and `[data-feed]` all rendered on initial load so existing E2E specs pass seamlessly.
   - **Weekly Crew Quest** (`[data-crew-quest]`) progress card (Duolingo Friends Quest pattern, SVG flame icon — zero emojis).
   - Tactile `.vekt-chip` invite `Copy`, `Leave`, and feed `[data-reaction]` pills (`>= 44px` height).

7. **Starter Identity & Calling Card System (`2026-11-27`):**
   - `apps/web/src/design/icons.tsx` — Now includes **20 Direction-A faceted SVGs** (`12` UI/action icons + `8` starter climbing emblems: `crimper`, `dyno`, `slab`, `roof`, `jug`, `anchor`, `crux`, `chalk`) using semantic `--vk-*` tokens and GPU animations.
   - `apps/web/src/design/identityCatalog.ts` — Declarative rarity-tiered starter catalog (`STARTER_EMBLEMS`, `STARTER_BANNERS`, `STARTER_TITLES`, `CARD_TRIMS`), with `artworkUrl?: string` hooks on emblems/banners for drop-in custom artist assets later.
   - `apps/web/src/design/useLoadout.ts` & `apps/web/src/design/PlayerCard.tsx` — Client-persisted `useLoadout()`, deterministic `starterLoadoutFor(name)`, `<PlayerCard />`, and `<CardCustomizer />`. Wired live in `Crew.tsx`; ready to drop into `Profile.tsx` / `Board.tsx` / `WeekResult.tsx`.

## 3. Intentionally Untouched (Safe for Claude's Active Work)
To avoid merge/overwrite conflicts, we **did not touch**:
- `apps/web/src/screens/Profile.tsx`, `apps/web/src/screens/MasteryProto.tsx`, `apps/web/src/profile/helix/*`
- `apps/web/src/screens/Stack.tsx`, `apps/web/src/stack/Board.tsx`, `apps/web/src/stack/Planes.tsx`, `apps/web/src/stack/WeekResult.tsx`, `apps/web/src/stack/DivisionCrest.tsx`
- `apps/worker/*`, `packages/engine/*`, `packages/shared/*`

## 4. Integration Guidelines When Extending
- Reuse `.vekt-cta` for primary commits (`Continue`, `Claim`, etc.) and `.vekt-chip` for secondary pills/chips rather than plain underlined links (`min-h-11` touch target is built in).
- Never drop `data-climb-grade`, `data-state`, `data-crew-name`, `data-invite-code`, `data-crew-score`, `data-roster`, `data-held-walls`, `data-feed`, `data-feed-item`, or `data-reaction` attributes—Playwright E2E suites assert directly on them.
- Log screen (owner, 2026-12-11, a close copy of Kaya's gym log): `?log=true` keeps the map on top with `[data-log-list]` below (`[data-log-title]`, `[data-log-clear]`, `[data-log-chip]`, `[data-log-row]` per climb); `?zone=` holds the zone. The climb page has `[data-climb-hero]`, `[data-climb-crumb]`, `[data-climb-history]`, `[data-climb-map]`, `[data-log-send]` (now opens `[data-log-sheet]`: `[data-log-star]`, `[data-log-style]`, `[data-log-tries]`, `[data-log-vote]`, `[data-log-note]`, `[data-log-done]`), `[data-climb-try]` (one tap), `[data-climb-more]`, `[data-climb-result]` (the send result, goal line and notices), and `[data-session-pill]` inside `[data-session-strip]` (its own strip under the page, so it never covers a button). `[data-log-picker]`, `[data-log-wall]`, `[data-log-zone]` and the climb page's `[data-log-flash]` / `[data-try-strip]` are gone.
- Keep `Rank 7 / Floor 7` consistently named **`Terranova`** (`Moravský Kras, CZ`, `#FF4E2A`) across all fixtures and UI copy.

## 5. Hold-to-log menu on the map (`2026-12-13`)
Press and hold a grade chip on the climber map (the Individual Map and the Log screen's map) and a menu of three petals opens around it: Flash, Send, Try. Slide onto one and let go to log it; let go near the chip or on nothing and nothing is logged. A quick tap still opens the climb. Playwright asserts on these (`apps/web/e2e/petal-log.spec.ts`), so keep them:
- `[data-hold-layer]` — the layer over the map that holds the menu and the bar (`z-40`, above the HUD and tools).
- `[data-petal-veil]` — the soft veil behind the open menu.
- `[data-petal-menu]` with `data-side="east"` or `"west"` — the open menu, and which way its petals fan out. It has no size of its own: its petals are placed around it, so test it as attached, not visible.
- `[data-petal="flash|send|try"]` — one petal. `data-petal-hover` is set while the finger is on it; `data-petal-disabled` when it cannot be picked (Flash once the climb has tries).
- `[data-petal-label]` — the petal's name. `[data-petal-core]` — the climb's grade at the middle.
- `[data-log-bar="send|try|note"]` with `data-log-phase="held|posting|saved|queued|failed"` (sends only) — the bar after a log. A send waits 6 s with Undo showing, then posts. `[data-log-bar-title]` and `[data-log-bar-sub]` are its two lines.
- `[data-log-undo]` — takes the send (or the try) back. `[data-log-details]` — posts a held send at once and opens the climb page at `#rate`.
- `[data-petal-side="right|left"]` — the two options in Settings for which side the menu opens (stored as `vekt.petalSide`, `right` by default).

## 6. Map-first gym view, behind a switch (`2026-12-14`)
Off by default. `?mapfirst=1` (or localStorage `vekt.mapfirst` = `1`) turns it on; with it off none of these exist. At the whole-gym zoom each zone is a segment along the top edge of its wall, in the wall's colour (medium strength, from the shared wall table), with its graded climb count beside it. `apps/web/e2e/map-zones.spec.ts` asserts on these:
- `[data-map-overlay="gym|wall|zone"]` — GymMap's overlay layer; the value is the camera's zoom level (`zoomLevel` in `map/camera.ts`: zone from 2.4 times the fitting zoom, wall from about 1.55 times).
- `[data-zone-edges="gym|wall|zone"]` — the zone layer inside it (same level value).
- `[data-zone-edge="<wall id>"]` — one SVG path per stretch of a zone's top edge; `stroke` is the wall's accent, `data-family` its colour family. A zone with no colour family has none.
- `[data-zone-count="<wall id>"]` — the zone's graded climb count with its unit ("12 climbs"), at the gym view only and not at the opening zoom (it comes in with the first zoom in, `COUNTS_FROM` in MapFirstLayer.tsx). Left out where it would land on another count (the segment stays), and for a zone with no graded climbs. Tapping it (its `[data-count-zone]` target, a zone in a region) closes in on that zone.
- `[data-zone-reset="<wall id>"]` — "Being reset", in the muted text colour, by a zone a setter has stripped (`setStatus` stripped). From the opening view on; the wall itself stays solid with a grey top.
- `[data-zone-being-set="<wall id>"]` — "Being set", in the muted text colour, by a zone with a set planned for today (`beingSet` in the gym payload). From the opening view on; once the counts are in, it sits under the zone's count (the element then has `data-zone-count` too), or alone where both don't fit. The climbs stay on the wall and can be logged.
- Gym view shows no `[data-climbs-left]` marks. Closer in (wall and zone levels) the map's own grade chips are replaced by climb marks (step 5, `map/ClimbRows.tsx`, layout in `map/rowLayout.ts`):
  - `[data-climbs-left]` is a `div` (not an SVG). Inside it, `[data-map-climb-row="<wall id>:<part>"]` is one row of a zone (a wall with several parts has several rows). It is named apart from the wall sheet's list rows (`data-climb-row`). The row also carries `data-left-wall`, `data-left` (climbs not yet sent).
  - A mark is `[data-left-climb="<grade>"]` with `data-climb-id`, `data-chip-wall`, `data-at` and a `[data-chip-hit]` touch circle, as the chips had; it has no `rect`. Tap picks the climb, hold opens the petal log.
  - Territory with a handicap: `[data-win-flag]` is the flag on a climb that wins me the wall, in a box with the climb's `data-climb-id` and `data-chip-wall` (tap and hold on it are the climb's own). `[data-to-take]` is the line under the score (`Send V5 to take it`, `Takes it`), `[data-send]` each grade in it.
  - Close in the map speaks for one wall (owner 2026-12-19): the tapped one, else the one nearest the middle (`map/lookedAt.ts`). Every other wall's row has `data-beside` and is dimmed (0.28); its climbs still take a tap or a hold. No wall or zone names sit on the map there (`[data-structure]` names are at the gym view only).
  - `[data-control="place"]` — the button at the top close in, in place of `[data-control="gym"]`: that wall's name and its climbs ("Geo 19 8 climbs", with "Being set" or "Being reset"). A tap opens its zone card.
  - Territory (owner 2026-12-19), a Map layers row only where the game is on (`data-layer-on="territory"`): a held wall's `[data-zone-edge]` takes its holder's ink (yours too, not indigo; a hidden climber is grey), the rest keep the gym's colours. `[data-territory-bar]` under the gym name has one `[data-share="<user id>"]` per holder and `[data-share-open]` for what nobody holds; `data-names` says whether the names show (4 s, then a tap, a wall changing hands or coming back out brings them back); `[data-share-name="<user id>"]` shows only that climber's walls. Close in the bar goes and `[data-wall-score]` sits in the button at the top. `apps/web/e2e/territory.spec.ts` asserts on these.
  - A climb already sent stays in its place as `[data-sent-climb="<grade>"]`, with a check. Its touch is a `[data-sent-hit]` beside it (`data-climb-id`, `data-chip-wall`, `[data-chip-hit]`), under every other mark, so where rows cross an unsent climb takes the tap. A tap opens it. A hold on it opens no petals and no zone card, and opens it when the finger lifts (owner 2026-12-19; it took no touch before).
  - A row whose marks would touch at the current zoom shows `[data-row-count="<wall id>"]` (its climb count) and no marks. It has the same `[data-count-zone]` tap target.

## 7. Map-first You sheet, behind the same switch (`2026-12-15`)
With the switch on, the You button (`/you`) and `/profile` open one glass sheet (`[data-sheet="you"]` or `[data-sheet="profile"]`, the same content: `mapfirst/sheets/ProfileSheet.tsx` with no `userId`, inside `you/ProfilePage.tsx` and `you/SheetPages.tsx`). With it off, `/profile` is the old You page, untouched. `apps/web/e2e/you-sheet.spec.ts` and `mapfirst-shell.spec.ts` assert on these:
- `[data-you-header]` — the sheet header: initial, name and gym. `[data-you-level]` (also `data-profile-level`, the level number) — the level and XP bar under it, the one place the level shows; only where the game is on.
- `[data-you-view]` (also `data-profile-page="me"`) — the signed-in content. Signed out shows only `[data-you-signed-out]`: one line, one Sign in pill, then the Settings row; an unfinished profile shows `[data-you-unfinished]` the same way with Finish profile. Both open the sheet at `data-detent="half"`.
- `[data-you-stats]` — the three large numbers; `[data-you-stat="month|hardest|walls"]` each one (sends this calendar month, the hardest grade sent, named walls climbed). `–` while loading.
- `[data-you-chart]` — the 8-week chart (`role="img"`, its values in `aria-label`); `[data-you-bar]` one per week (always 8, oldest first) with `data-sends`; the last has `data-current` and the gym turquoise.
- `[data-you-helix]` (also `data-helix-frame`) wraps the existing Climber DNA (`[data-climber-dna]`, `[data-dna-*]` as on the old You).
- With `VITE_TERRITORY=1`, `[data-row="you-streak"]` and `[data-row="you-crew"]` come first, above the DNA frame.
- The rows are the sheet kit's rows: `[data-row="you-projects|you-sessions|you-feed|you-inbox"]` in that order, then `[data-row="you-settings"]` in a group of its own. Each also keeps the old name, `[data-you-row="projects|sessions|feed|inbox|settings"]`. Projects, Feed, Inbox and Settings open their sheets in place of this one; Sessions pushes `[data-you-sessions]` inside it (every session as `[data-row="session-<id>"]`, then Grades and Stats), and a session pushes the one session screen.
- The one session screen (`feed/glass/SessionView.tsx`, at `/session/$id`, in the feed sheet and from the You sheet): `[data-glass-session="<id>"]`; `[data-row="person"]` the climber (to `/climber/$id`); `[data-session-climb="<ascent id>"]` with `data-scored`, `[data-session-note]`; `[data-session-private]`; on your own sends `[data-ascent-menu="<ascent id>"]` (Edit, Delete), `[data-ascent-edit]`, `[data-ascent-confirm]`, `[data-ascent-error]`. A feed post's initial is `[data-person="<user id>"]`.
- Settings with the switch on has `[data-settings-account]`: the setter tools entry (`[data-setter-entry]`) and Sign out.

## 8. Glass wave 2: the kit, the climb sheet's pages, the log bar (`2026-12-15`)
Behind the same switch, except the setter side (restyled for everyone). `climb-take.spec.ts`, `map-zones.spec.ts`, `log-anywhere.spec.ts`, `you-sheet.spec.ts` and the spray specs assert on these:
- The kit (`design/sheetKit.tsx`): a sheet's scroller is `[data-sheet-body]`; `[data-avatar="sm|md|lg"]` is `AvatarChip` (one letter on a quiet chip, 32/36/44 px); `[data-grade-chip="<grade>"]` is `GradeChip` (the grade on the hold's colour, or a quiet chip with no colour).
- Your take (`climbsheet/TakePage.tsx`), pushed in the climb sheet from `[data-row="take"]` (Rate this climb, once the climb is sent), from the `[data-climb-stat="rating"]` button, or straight from `/climb/<id>#rate`: `[data-take="open|loading|offline|signedOut|finishProfile|saving|notSent|takenDown"]`; `[data-take-stars="<0-5>"]` with `[data-star="<n>"]` buttons; `[data-grade-vote="<-1|0|1>"]`; `[data-take-average]`, `[data-take-line]`, `[data-rating-error]`.
- Report and Block, one form each, in the climb sheet and on the feed's safety page (`climbsheet/forms.tsx`; `feed/glass/SafetyPage.tsx` is `[data-safety-page="report|block"]`, and `[data-safety-page="delete"]` when you delete your own comment on a session): `[data-report-form="<target type>"]` with `[data-reason="<reason>"]` radios, `[data-report-sent]` after it goes, `[data-block-step]`.
- Add to a list inside the climb sheet: `[data-sheet-lists]`, `[data-add-to-list-rows]`, each list `[data-list-choice="<list id>"]`. With the switch off the climb page keeps its `[data-add-to-list]` text button.
- After a flick: the dock turns into the log (`map/hold/LogDock.tsx`, owner 2026-12-19). `[data-log-dock]` is drawn over the hidden dock (which gets `[data-dock-away]`) and stays until it has turned back; `[data-log-bar="send|try|note"]` is on the same element, only while there is something to say. Its left pill is `[data-log-details]` (to `/climb/<id>#rate`); its right pill is `[data-log-undo]`, then `[data-log-you]` once Undo is too late. A flick down puts it away and posts the send; a send that cannot go out shows `[data-queue-pill]` above it. Over an open sheet it stays at the foot of the screen, above the sheet. `[data-log-dot]` is its icon's dot, in the climb's own colour.
- The map: `[data-hybrid-floor]` the floor under the walls; Layers is `[data-layers-menu]`, and Traffic (the heat layer, was Thermal) draws `[data-heat-canvas]`.

## 9. The one confirm and the setting day (`2026-12-22`)
- The app's one confirm (`design/confirm.tsx`, D16), drawn once by the shell over everything: `[data-confirm]` on the host, with `data-ask="<name>"` when the asker passed a `name` (no `data-ask` otherwise). The panel is `role="alertdialog"`; its answers are `[data-control="confirm-yes"]` and `[data-control="confirm-no"]` (no `confirm-no` on a one-answer statement). The setting day board's own question bar is not this confirm.
- The setting day board (`setter/day/DayBoard.tsx`): `[data-todays-plan]` is the "Today's plan: ..." link at the top of the whole-gym view; `[data-why]` is the line over a grey Publish saying what is missing (also under a grey pill on the map board, `setter/board/MapBoard.tsx`, and over Publish on a wall, `setter/WallScreen.tsx`). On a belt card (`setter/day/BeltInfo.tsx`), `[data-belt-strip]` is Strip from here.
