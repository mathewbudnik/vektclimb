# DESIGN.md

How VEKT looks and feels. These are preferences, not laws. Each one carries the date it was set. When the owner changes their mind, rewrite the line and the date; don't pile new rules on top.

Last rewritten: 2026-12-06 (the Strava pass: plain white or near-black pages, one rationed indigo accent, thin icons, medium type; spec `docs/superpowers/specs/2026-12-06-strava-pass-design.md`).

## The formula

VEKT is a gamified social territory game for bouldering gyms. **Strava's structure and social proof, KAYA Climb's gym-speed logging and hold/grade clarity, Duolingo's leagues, quests, and celebrations — VEKT's game.** From Duolingo take the mechanics, not the presentation: see "Game feel" (2026-12-03).

For every screen:
1. Follow the proven anatomy from Strava, KAYA, or Duolingo rather than inventing generic card grids.
2. Keep each screen uncluttered with distinct functional structure (no identical bento boxes repeated across tabs).
3. Look like Strava (owner, 2026-12-06): a plain white or near-black page, one indigo accent only on what's yours, active or selected, thin outline icons, semibold-at-most type, plain rows with hairlines. Spec: `docs/superpowers/specs/2026-12-06-strava-pass-design.md`. The climbing touch is real hold-colour dots and small division crests, nothing more.
4. Keep icons in one set: Remix **Line** for UI and tabs, the active tab's icon swapping to Remix Fill in the accent (owner, 2026-12-06). Game glyphs only where the game needs them. Zero system emojis.

| VEKT screen | Primary inspiration | Exact structural bones |
|---|---|---|
| Map (home) | **KAYA Gym Map** + **Strava Maps** | Full-bleed live isometric halftone gym map under the title bar. The HUD is two rows at most (~96 px): the Crew / Individual switch with a one-line 13 px muted status beside it, then the `TierSelector` pills (Individual) or the crew legend on one scrolling line (Crew). Key, Fit and Sections are a bottom-right stack of 44 px round icon buttons; the Key card opens to their left and holds the Individual climber list; Fit also turns the map back to its opening angle (no north arrow). On a phone the HUD steps aside while a wall or the sections sheet is open. Tapping a wall or zone highlights it and slides open the sheet without leaving the map. (owner, 2026-11-28, via the mobile UI plan) |
| Wall sheet & log | **KAYA Climb List** + **Strava Segment** + **Duolingo CTA** | Header (wall name, set date once) + territory race line + Strava Segment duel bar (`yours` vs `rivals`), followed by KAYA climb rows: the grade in a small squircle filled with the hold colour (black or white text, whichever reads), then the place on the wall ("Arch · 3rd from left"), › to the climb page, and fast **Log / Sent / Flash** chips; 48 px rows, a second line only for Project, tries, beta or Sent (owner, 2026-12-10). Tap-to-highlight stays. Footer primary `Log N` button is the indigo pill `.vekt-cta`. Optional details/FA naming appear *after* logging, never as a blocking form. |
| Tick moment | **Duolingo Lesson Complete** | Full-screen payoff that leads with what the send did to the wall, then XP, level and Divisions rank, stated as facts (owner, 2026-12-03; `docs/superpowers/specs/2026-12-03-log-and-payoff-design.md`). |
| Divisions | **Duolingo Leagues** + **Strava segment leaderboard** | Header: small crest, "Bronze League", gym and end day; label-over-number stats (rank, XP, days left); one goal line with a thin accent bar ("40 XP to Silver"); This week / Last week underline tabs; plain ranked rows with avatar, grade, XP; an accent "Top N move up" line and a red drop line; your row tinted and pinned. No floor-picker strip or material card (owner, 2026-12-06). Dropping the 3D stack on phones and the all-nine sheet are Claude's calls in the Strava pass spec. |
| Feed (replaces the Crew tab, owner 2026-12-04) | **Strava Home feed** + **Strava activity page** | Following / Crew / This gym underline tabs. One post per gym session: avatar, name, "Gym · time", a title ("Took A and B" or "Sunday session"), Sends / Hardest / Flashes label over number, the wall drawing in the climber's ink, hold-dot grades, then a social line and a Respect / Comment / Share row. Cards sit between 8 px bands, no boxes. Tapping a post opens the session page (`/session/$id`): stats incl. time at the gym, the climbs list, respect, comments with report and block, share. Crew roster, invite and Leave live in Settings. Spec `docs/superpowers/specs/2026-12-06-sessions-feed-design.md` (2026-12-06). |
| Profile (You) | **Strava You Tab** + **KAYA Logbook** + **VEKT Helix** | Athlete summary + dark **Division Vault** (`DivisionIdentity`), centerpieces the 3D **Mastery Helix** (`Terrain / Holds / Movement` mix), followed by `FA names`, `Set banners`, and `History` rows. |
| Nav rail / dock | **Strava TabBar** + **KAYA gym tab** | Icon over small label: `Map`, `Gym`, `Log`, `Feed`, `You` (owner, 2026-12-10: "connect all the pages"). Gym is the selected gym's page (spray walls, news, new climbs, classics). Divisions opens from You's division row on game-on gyms. You carries Sessions, Projects and Lists rows under the name and a Settings gear in its header. Bottom bar on phones, left rail from `lg`. |

If a proven pattern clashes with a rule below, the proven pattern wins and `DESIGN.md` gets updated.

## Tokens & Surfaces (2026-11-26)

- **Type (owner, 2026-12-13):** `Bricolage Grotesque` (tabular numerals on all scores, grades, and counts). It replaces Chivo, which the owner said "feels like an AI standard font"; picked from sixteen mocked on real screens (`docs/prototypes/setter-glass/` on `claude/glass-baseline-setter`).
- **Type (2026-12-06):** 400, 500 and 600 only (200 for the VEKT word on the welcome poster); no black weights. Title 17, heading 22, body 15, meta 13.
- **Primary Palette (2026-12-06):** The page is white `#FFFFFF` in Light and near-black `#121214` in Dark (see "Light and dark modes" below). Yours `#6F00FF` (`--indigo` / `--cobalt` aliases) is the one accent, Rivals `#F15060` (`--red` / `--vermilion`) stays for rivals. Paper `#F4F3EE` is only an art colour and the hold-pin ring.
- **Controls (2026-12-06):** The tab bar's Log is a plain outline icon, like Strava's Record (owner). The primary button is an indigo pill, 44–48 px, that scales to 0.97 on press and springs back (owner, 2026-12-06: "Round pill"); secondary is a hairline pill or accent text. Cut-corner shapes are retired.
- **Map Texture:** The isometric gym map (`IsoWall` / `Dither`) is the signature printed-halftone surface (`rgba` ink dot stipples over indigo/red wall faces).
- **Plain walls (owner, 2026-12-11; coloured 2026-12-12):** With the game off, the map has no halftone, floor dots, grid, floor lines, dashed outlines or paper grain ("look AI-generated and boring"). Walls are painted like the real ones, in colours picked pixel by pixel from the owner's photos (`docs/reference/sst-wall-colours`, values in `apps/web/src/map/wallColours.ts`): each wall in its own colour as the main one, with white and grey as secondaries ("White and gray are secondaries"): triangles and slanted panels set on thirds, about a third of each face. Silver Street: Hummingbird and Wave Wall blue; Comp Wall, Geo and Arch green; Pearl all white, no shapes. A gym with no colourway is white and grey. The fallback the owner named, if the shapes stop reading well, is one whole colour per wall. He calls this outline map a placeholder for real 3D renders of each gym. Each zone sits on a flat light pad with its name. The setter gym map paints its walls the same way (owner, 2026-12-12); a picked wall there stays indigo. The halftone above is for game-on gyms only.
- **Climbs on the map (owner, 2026-11-28):** Walls carry no climb marks by default: no dots, chips, edge lines or coloured tops. Tapping a wall lifts it (its shadow drops, its top stays its own colour: no yellow cap) and pops a tile above it, built like the `IndividualKey` card (paper, hairline, `rounded-xl`, small shadow, 12.5px rows), with the wall name, the climb count, and its climbs grouped by hold colour ("● Purple 5"). The tile flips below the wall when there's no room above. On a phone the map's controls (view switch, status line, key) step aside while a wall is open, so the strip above the sheet holds the lifted wall and its tile; an SE-size phone has too little strip and keeps the sheet's list only. Mock: `art/spikes/climb-markers.html`. Tried and dropped: per-climb dots, tape on the face, colour on the top lip or base, little hold shapes, and per-wall chips at rest.
- **Map taps, zones and focus (owner, 2026-12-11):** Superseding the "no climb marks" note above for close-in zoom: each grade chip sits on its wall's face, spaced evenly in Plastic's left-to-right order, and is tappable (it opens the wall with that climb picked). The tapped climb grows and the rest of the map fades back; tapping off, Back or Escape lets go. Zones have dashed outlines on the floor and a name pill when zoomed out; tapping the name zooms to the zone. The tab bar's Log opens its own list (zone chips, then walls with their grades), not the map. The owner's bar: tapping and navigating should feel natural, so the moves people make without thinking (Back, Escape, tap off, tap a name) all work.

## Light and dark modes (owner, 2026-11-29; colours rewritten 2026-12-06)

Two modes: Light (white) and Dark (neutral near-black). The periwinkle and aubergine canvases were retired in the Strava pass on 2026-12-06. Mode mechanics: `docs/superpowers/specs/2026-11-29-light-dark-modes-design.md`. Colours: `docs/superpowers/specs/2026-12-06-strava-pass-design.md`.

- **System is the default.** You → Settings has a System / Light / Dark choice, saved on this device only. It is applied before first paint, so there's no white flash.
- **Paper `#F4F3EE` stays only as an art colour and the hold-pin ring.**
- **The TV is always dark.**
- **The indigo button stays indigo with white text in both modes.** Red and the eight inks don't change with the mode; indigo is a touch lighter in dark (`#7C1FFF`) so it reads on near-black, and the dark progress bar uses `#B38BFF` to pass 3:1 on its track.
- **The accent is rationed:** active tab, selected state, your own row and numbers, progress, the primary button. Never headings, borders or decoration.

| Token | Light | Dark |
|---|---|---|
| `--bg` (page) | `#FFFFFF` | `#121214` |
| `--tile` (sections, sheets, the 8 px band) | `#F2F2F4` | `#1C1C1F` |
| `--fg` | `#16141C` | `#F2F2F3` |
| `--fg-muted` | `#6B6875` | `#9A99A1` |
| `--hair` | `#E4E3E8` | `#2A2A2E` |
| Indigo fill | `#6F00FF` | `#7C1FFF` |
| Yours as text | `#5A00D1` | `#B38BFF` |
| Rivals as text | `#B0182E` | `#FF6B7B` |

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

## How surfaces and effects get built (owner, 2026-12-13)

The owner's rule, in their words: "Do not draw UI panels, lighting effects, or complex textures as raw inline SVGs. Use HTML/CSS multi-layered surfaces, CSS backdrop-filter, WebGL/Canvas shaders, or Framer Motion spring primitives." Hand-generated SVG panels kept coming out as "very clearly kind of like basic templates".

- **Start from a reference, not a blank file.** Before building a panel, menu, glow, glass or texture, find a working example (a shipped app, a component library, a shader) and name it in the PR. If nothing fits, say so and ask; don't hand-draw a stand-in.
- **Panels and menus** are HTML and CSS: layered surfaces, `backdrop-filter`, shadows, borders.
- **Motion** uses the `motion` package's springs (already in `apps/web`), or `gsap` for timelines.
- **Lighting, refraction and textures** are shaders through `three` / `@react-three/fiber` (already in `apps/web`), or real image files.
- **Still SVG (Claude's reading, the owner can veto):** icons from the Remix set, and the map's walls and climb dots, which are drawn from gym data.

## Keep out

- Identical repetitive SaaS bento card stacks (`rounded-3xl` boxes repeated across every section).
- System emojis anywhere in UI chrome (`👊`, `⚡`, `🔥`, `⚠`).
- `//` separators and spaced uppercase monospace section headers (`01 // ...`).
- Blocking modal forms before logging a climb.
- Multiple mismatched icon libraries (Remix Line everywhere, Fill only on the active tab; 2026-12-06).
- Tinted page colours, page patterns, cut-corner shapes, material cards as page chrome (the wood league card), black-weight type, uppercase eyebrows and giant headline numbers (2026-12-06). Whether unlock moments keep a finish is still open.

## Agent Coordination

- A concurrent Claude agent may be actively modifying `Profile.tsx`, `MasteryProto.tsx`, `profile/helix/*`, `Stack.tsx`, `Board.tsx`, `Planes.tsx`, `WeekResult.tsx`, and `DivisionCrest.tsx`.
- See `docs/DESIGN_HANDOFF.md` for what structural bones are already wired in `apps/web/src/` and the `data-*` / accessibility contracts to preserve.
