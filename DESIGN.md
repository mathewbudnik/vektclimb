# DESIGN.md

How VEKT looks and feels. These are preferences, not laws. Each one carries the date it was set. When the owner changes their mind, rewrite the line and the date; don't pile new rules on top.

Last rewritten: 2026-11-26 (Strava × KAYA Climb × Duolingo bones; concurrent agent coordination in `docs/DESIGN_HANDOFF.md`).

## The formula

VEKT is a gamified social territory game for bouldering gyms. **Strava's structure and social proof, KAYA Climb's gym-speed logging and hold/grade clarity, Duolingo's leagues, quests, and celebrations — VEKT's game.** From Duolingo take the mechanics, not the presentation: see "Game feel" (2026-12-03).

For every screen:
1. Follow the proven anatomy from Strava, KAYA, or Duolingo rather than inventing generic card grids.
2. Keep each screen uncluttered with distinct functional structure (no identical bento boxes repeated across tabs).
3. Apply VEKT's tokens, halftone/isometric terrain, and V-Wing division crests.
4. Keep icons inside one unified set: Gemini's faceted multicolour icons (owner, 2026-11-28; they read `--vk-*` surface tokens) for the tab bar and game glyphs, Phosphor duotone for plain UI icons (bell, back, caret); zero system emojis. The page sits on Gemini's faint aubergine dot field; tiles and sheets take the mode's `--tile`.

| VEKT screen | Primary inspiration | Exact structural bones |
|---|---|---|
| Map (home) | **KAYA Gym Map** + **Strava Maps** | Full-bleed live isometric halftone gym map under the title bar. The HUD is two rows at most (~96 px): the Crew / Individual switch with a one-line 13 px muted status beside it, then the `TierSelector` pills (Individual) or the crew legend on one scrolling line (Crew). Key, Fit and Sections are a bottom-right stack of 44 px round icon buttons; the Key card opens to their left and holds the Individual climber list; Fit also turns the map back to its opening angle (no north arrow). On a phone the HUD steps aside while a wall or the sections sheet is open. Tapping a wall or zone highlights it and slides open the sheet without leaving the map. (owner, 2026-11-28, via the mobile UI plan) |
| Wall sheet & log | **KAYA Climb List** + **Strava Segment** + **Duolingo CTA** | Header + territory race line + Strava Segment duel bar (`yours` vs `rivals`), followed by KAYA climb rows (**physical hold-color dot** beside bold grade label, set date, tap-to-highlight, fast **Log / Sent / Flash** chips). Footer primary `Log N` button uses Duolingo's tactile 3D-lipped `.vekt-cta`. Optional details/FA naming appear *after* logging, never as a blocking form. |
| Tick moment | **Duolingo Lesson Complete** | Full-screen payoff that leads with what the send did to the wall, then XP, level and Divisions rank, stated as facts (owner, 2026-12-03; `docs/superpowers/specs/2026-12-03-log-and-payoff-design.md`). |
| Divisions | **Duolingo Leagues** + **VEKT Elevation Spine** | Top 9-Crest badge strip (`Bronze` → `Terranova` → `Alphane`), dark prestige League Hero card with countdown, promotion/safe rows, and explicit drop band (`Bottom 5 drop to Terranova`), paired beside the interactive 3D slab stack (`Planes.tsx`). |
| Crew | **Strava Club** + **Duolingo Friends Quest** + **KAYA Feed** | Strava Club header (`crew.name`, seat count, invite code `.vekt-chip`, `Leave` action), underlined Strava sub-tabs (`Overview`, `Roster`, `Walls`, `Activity`), a Duolingo-style **Weekly Crew Quest** strip (`Hold walls across tiers`), member standings with `DivisionCrest`s, held walls list, and KAYA/Strava activity rows with tactile `>= 44px` reaction pills (`Send`, `Burl`, `Clean`, `Respect`). |
| Profile (You) | **Strava You Tab** + **KAYA Logbook** + **VEKT Helix** | Athlete summary + dark **Division Vault** (`DivisionIdentity`), centerpieces the 3D **Mastery Helix** (`Terrain / Holds / Movement` mix), followed by `FA names`, `Set banners`, and `History` rows. |
| Nav rail / dock | **Strava TabBar** | Icon over small label (`Map`, `Divisions`, `Crew`, `You`); bottom bar on phones, left rail from `lg`. |

If a proven pattern clashes with a rule below, the proven pattern wins and `DESIGN.md` gets updated.

## Tokens & Surfaces (2026-11-26)

- **Type:** `Chivo` (tabular numerals on all scores, grades, and counts).
- **Primary Palette:** The canvas follows the mode: periwinkle `#DDD4FF` in Light, aubergine `#171326` in Dark (see "Light and dark modes" below). Near-black ink `#141414` (`--ink`), Yours `#6F00FF` (`--indigo` / `--cobalt` aliases), Rivals `#F15060` (`--red` / `--vermilion`). Paper `#F4F3EE` is now only an art colour and the hold-pin ring.
- **Tactile Controls:** Primary triggers use `.vekt-cta` (Duolingo 3px bottom lip that depresses on `:active`); secondary triggers and filter/reaction pills use `.vekt-chip` with `min-h-11` (44px+) touch targets.
- **Map Texture:** The isometric gym map (`IsoWall` / `Dither`) is the signature printed-halftone surface (`rgba` ink dot stipples over indigo/red wall faces).
- **Climbs on the map (owner, 2026-11-28):** Walls carry no climb marks by default: no dots, chips, edge lines or coloured tops. Tapping a wall lifts it (its shadow drops, its top stays its own colour: no yellow cap) and pops a tile above it, built like the `IndividualKey` card (paper, hairline, `rounded-xl`, small shadow, 12.5px rows), with the wall name, the climb count, and its climbs grouped by hold colour ("● Purple 5"). The tile flips below the wall when there's no room above. On a phone the map's controls (view switch, status line, key) step aside while a wall is open, so the strip above the sheet holds the lifted wall and its tile; an SE-size phone has too little strip and keeps the sheet's list only. Mock: `art/spikes/climb-markers.html`. Tried and dropped: per-climb dots, tape on the face, colour on the top lip or base, little hold shapes, and per-wall chips at rest.

## Light and dark modes (owner, 2026-11-29)

Two modes: Light (periwinkle wash) and Dark (Gemini's Aubergine Matte). Full spec: `docs/superpowers/specs/2026-11-29-light-dark-modes-design.md`.

- **System is the default.** You → Settings has a System / Light / Dark choice, saved on this device only. It is applied before first paint, so there's no white flash.
- **The TV is always dark.** Obsidian `#121214` is retired; the TV uses the aubergine canvas.
- **Paper `#F4F3EE` stays only as an art colour and the hold-pin ring.** It is no longer a canvas.
- **The indigo CTA stays indigo with white text in both modes.** Fills (indigo, red, citron, the eight inks) don't change with the mode.

| Token | Light | Dark |
|---|---|---|
| `--bg` (canvas) | `#DDD4FF` | `#171326` |
| `--tile` (cards, sheets) | `#EFEAFF` | `#211B38` |
| `--fg` | `#171326` | `#F4F3EE` |
| `--fg-muted` | aubergine 68% | paper 68% |
| `--hair` / `--hair-strong` | indigo `#6F00FF` 18% / 34% | `#C3A8FF` 16% / 34% |
| `--grid` | indigo 8% | paper 6% |
| Yours as text | `#5A00D1` | `#C3A8FF` |
| Rivals as text | `#B0182E` | `#FF6B7B` |
| `--vk-*` icon tokens | Paper row | Aubergine row |

Every text and icon pair passes 4.5:1, and every non-text mark passes 3:1, in both modes.

## Game feel (owner, 2026-12-03)

The owner wants a game with a clean look: "I don't want it to feel super arcadey", not "too playful" or "cheesy", and without a "childish Duolingo feel". Claude proposed these seven points and the owner agreed to them.

- **Numbers and names are the hero, not illustrations.** "You took Arch 2 from Lena" in strong type does more than a cartoon trophy.
- **Copy states facts.** No "Amazing!" or "You're on fire!". The fact is the reward.
- **Motion is short and physical.** One quick, crisp move when a piece changes ink. No bounce, wobble or confetti.
- **Few celebrations.** Only three things get a full-screen moment: a new grade, taking a whole wall, and promotion. Everything else is one line on the after-logging screen.
- **Colour is rationed.** The inks appear on the map and on what a climber holds. The rest of the app stays quiet.
- **Unlocks feel like gear, not stickers.** Finishes and materials, in the spirit of the crest-cut division card, not badges with faces.
- **No mascot and no sounds.** A haptic tap on a capture is enough.

## Keep out

- Identical repetitive SaaS bento card stacks (`rounded-3xl` boxes repeated across every section).
- System emojis anywhere in UI chrome (`👊`, `⚡`, `🔥`, `⚠`).
- `//` separators and spaced uppercase monospace section headers (`01 // ...`).
- Blocking modal forms before logging a climb.
- Multiple mismatched icon libraries (use one duotone set everywhere).

## Agent Coordination

- A concurrent Claude agent may be actively modifying `Profile.tsx`, `MasteryProto.tsx`, `profile/helix/*`, `Stack.tsx`, `Board.tsx`, `Planes.tsx`, `WeekResult.tsx`, and `DivisionCrest.tsx`.
- See `docs/DESIGN_HANDOFF.md` for what structural bones are already wired in `apps/web/src/` and the `data-*` / accessibility contracts to preserve.
