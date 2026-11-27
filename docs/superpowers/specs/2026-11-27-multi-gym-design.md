# Multi-gym VEKT: Silver Street, Memorial City, Katy (boulders and ropes)

Status: draft for owner approval, 2026-11-27. Builds on `2026-11-22-vekt-design.md`, the pilot spec. Where this doc says nothing, the pilot spec still holds.

## Why

VEKT is useful to a climber only if it covers the gyms they actually climb at. The owner climbs across all three Houston Momentum gyms. Katy is the only one with ropes, and Kaya's gym and boulders/ropes pickers are buried on mobile. Live sets from all three gyms are the hook that makes VEKT worth opening instead of Kaya.

## Goals

- Silver Street (SST), Memorial City and Katy are all real, playable gyms. Each has the same wall build: walls, zones, the isometric floor plan and the climbs on each wall, all synced from Plastic.
- Katy has two disciplines, boulders and ropes. Ropes play **the same territory game with rope grades**. Rope walls are walls like any other, each with many climbs, and you take a wall by sending its climbs.
- A **simple, always-visible gym switcher**, and at Katy a **plain Boulders / Ropes toggle on the map** that redraws it with that discipline's walls.
- **Follows the selected gym:** the map, wall sheets, logging, zones, "walls your crew holds", the gym TV, and new-set alerts.
- **Personal and global across gyms:** your profile (XP, mastery helix, session history) and Divisions.

## Non-goals (this round)

- No gyms beyond these three, and no "find any gym" database like Kaya's. That's the long game.
- No setter admin screen.
- No lead/top-rope scoring difference. A rope send is a send.
- No speed climbing, autobelays or instruction walls. Katy's Speed Wall, the Left and Right Horseshoe, and The O.I. are left out.
- No intertwined boulder and rope helix. That can come later.

## Anti-goals (failure even if it "works")

- A gym or discipline picker hidden behind a menu, a settings page or a long-press.
- Rope grades distorting boulder mastery, or the reverse.
- Taking Katy walls from home while looking at Silver Street.
- A bad Plastic sync wiping territory. The game freezes in its last good state, as today.
- Any write to Plastic, or the refresh token ending up in the repo, logs or reports.

## What exists today (checked 2026-11-27)

- The schema is mostly per gym already:
  - `gyms` has slug, timezone, lat/lng, open hours and config.
  - `walls`, `regions`, `sets`, `player_tiers`, `player_grades` and `league_members` all carry `gym_id`.
  - `walls.kind` is an enum with only `'boulder'`.
- **Silver Street is hard-coded in 11 places:**
  - web: `screens/Map.tsx`, `tv/Tv.tsx`, `screens/Stack.tsx`, `stack/useLeague.ts`, `log/queue.ts`
  - worker: `db/snapshot.ts` (the `slug: 'sst'` literal type), `routes/inbox.ts`, `replay.ts`, `crew.ts` (including the GymRoom Durable Object name), `me.ts`, `sessions.ts`
  - `routes/log.ts` already looks the gym up by slug.
- **Grades are V only.** `packages/engine/src/config.ts` defines the tier bands: BASE V0–2, CORE V3–4, PRIME V5–7, APEX V8+.
- **The sync core** (`apps/worker/src/sync/`) plans and applies a `Snapshot` with freeze rules and writes `sync_runs`. Its only source today is a recorded fixture.
- **SST's map** came from Plastic's page: `data/snapshots/sst-2026-11-22*.json`, in a 1000×600 frame. Its zones, wall parts and floor lines were partly traced by hand.

## Plastic data (read-only, verified live 2026-11-27)

**Auth.**
- POST `/api/user/refresh-token` with `{refresh_token}` returns a one-hour bearer token.
- The request must carry browser-like `origin`, `referer` (`https://set.plastick.rocks`) and `user-agent` headers, or Plastic answers 401.
- The refresh token is `PLASTIC_REFRESH_TOKEN` in `apps/worker/.dev.vars`; when deployed it becomes a Wrangler secret the owner sets. It never expires but dies if the owner signs out of Plastic.

**Queries.** Introspection is off; these come from Plastic's public JS.

| Query | Gives |
|---|---|
| `gymsForUser { id name slug date_tz climb_types{id name} }` | the three gyms |
| `wallsForGym(gym_id)` | each wall: `id name climb_type_id wall_set_id current_set_count current_set_date group_name anchor_start anchor_end wall_map{canvas_points bg_canvas_points lanes width height}` |
| `wallset(id)` | the wall's live set: `climbs { id grade_id circuit_id climb_type_id location lead anchor date_set tag_ids stripped … }` |
| `circuitsForGym(gym_id, climb_type_id)` | hold colours (circuits) with their grade lists (gives grade names) |
| `tags(gym_id)` | tag names |

**The gyms:**

| VEKT slug | Plastic | id | Walls | Climbs now |
|---|---|---|---|---|
| `sst` | momentumsilverstreet | 37 | 25 boulder | 307 |
| `memorial` | momentummemorialcity | 1331 | 19 boulder (one, "kaya grade list", has no map, so it isn't a wall) | 209 |
| `katy` | momentumkaty | 40 | 8 boulder, 16 rope | 299 |

`climb_type_id` 1 is Bouldering, 2 is Routes. Rope grades are YDS: `5.?`, `5.Intro`, `5.4` … `5.9`, `5.10a`–`5.10d`, and on up. Katy's rope walls come grouped (`group_name`: Back Monolith, Front Monolith, North Canyon, Autobelays, West Wall, Speed Wall) and carry anchor numbers.

## Approaches considered

- **A. One gym at a time, each playable before the next (picked by the owner).** Generalise the app with SST still working, then add Memorial, then Katy boulders, then Katy ropes, then the cross-gym league, then the live sync. Each step is checkable the way a climber uses it, and ropes, the riskiest piece, land on a working multi-gym app.
- B. Data first: build the live sync for all three gyms, then the app around it. It finds data surprises early, but nothing is playable for a long stretch and a sync problem blocks everything.
- C. All at once: one big generalisation pass. It's the cleanest on paper, but too big to check screen by screen, and it breaks the one-flow-at-a-time rule.

## Decisions

Decisions marked *(owner)* were agreed in conversation. Those marked *(call)* are mine; the owner can veto them.

### Gym selection
- **Gym picker** *(owner, approved sketch)*:
  - The gym name in the map's app bar is the button, e.g. "Silver Street ▾".
  - Tapping it opens a short sheet listing the three gyms, with the current one ticked.
  - The same picker appears in the app bar of every screen that follows the gym: Map, the Crew walls view and the gym TV entry. *(call)*
- **App start** *(owner)*:
  - The app opens on the last gym used.
  - On first run it asks once, "Which gym do you climb at?", then remembers the answer.
  - The choice is stored on the device and, when signed in, on the player as `home_gym_id`, so it follows them across devices. *(call)*
- **Display names** *(call)*: "Silver Street", "Memorial City", "Katy".

### Boulders / Ropes
- **The toggle** *(owner)*:
  - A two-way toggle sits on the map, always visible at gyms that have ropes and absent elsewhere.
  - Tapping Ropes redraws the map with the rope walls, the tier chips switch to rope tiers, and wall sheets list rope climbs.
- **Remembered per gym** *(owner)*: a Katy rope climber lands straight on ropes.
- **Rope tiers** *(call, offered for correction)*:

  | Tier | Grades |
  |---|---|
  | Base | 5.Intro–5.9 |
  | Core | 5.10a–5.10d |
  | Prime | 5.11a–5.11d |
  | Apex | 5.12a and up |

  `5.?` is ungraded and handled the way an ungraded boulder is today. The owner is happy with this table for now. Once rope sends are coming in, the bands can be retuned from what people actually send, the same way the V tiers were.
- **Rope grade ordering** *(call)*: `grade_numeric` for ropes uses its own ordinal scale (5.Intro = 0, 5.4 = 1, …, 5.9 = 6, 5.10a = 7, …). It is never compared with V grades. Every comparison and band lookup is keyed by discipline.

### Ropes play the same game
- **Rope walls are walls.** They get `kind = 'rope'` and the same territory layers, tiers, banking and set lifecycle.
- **Rope zones** *(call)* come from Plastic's `group_name` (North Canyon, Front Monolith, and so on).
- **Per-discipline records.** `player_tiers` and `player_grades` gain `discipline` in their key, so you hold a boulder tier and a rope tier separately at Katy.
- **Two helixes** *(owner)*: rope sends feed a separate rope helix on the profile, shown only once the player has rope sends.

### Personal vs per gym
- **Follows the gym:** map, wall sheets, logging, zones, crew-held walls, the TV (`/tv/:slug`), and territory replay.
- **Personal across gyms:**
  - XP, sessions (each session labelled with its gym), the helixes, and the export.
  - Session days still use each gym's own timezone. All three are America/Chicago.
- **New-set alerts in the inbox** *(call)*: sets at any gym the player has logged at, plus their home gym.
- **Crew** *(call)*: crews are gym-agnostic. "Walls your crew holds" follows the selected gym.

### Divisions: one league across gyms *(owner)*
- One weekly league spans all three gyms, with groups mixing climbers regardless of home gym.
- Every gym's sends and both disciplines count toward the weekly score.
- `league_members` drops `gym_id` from its key. The existing SST rows migrate as the first weeks of the global league.

### Logging is locked to where you are *(owner)*
- **Today's check:** `routes/log.ts` checks location against the gym's lat/lng with `geo.radiusM = 150`. A send that fails the check is still stored, but with `reason = 'unverified'`, and doesn't count for territory. That stays the rule at every gym, so a Katy send logged while you're at home never takes a wall.
- **Wrong gym selected** *(call)*: if the device's position is inside another gym's radius, the log sheet says "You're at Katy" and offers a one-tap switch before logging, so the send isn't wasted as unverified.
- **Offline logs:** each queued send keeps the gym slug and position it was made with. The server checks location at upload against that gym, as it does today.

### Wall build per gym
- **Same pipeline for every gym:**
  - Plastic `wall_map.canvas_points` become each wall's outline in the gym frame.
  - Each climb's `location` becomes its pin.
  - VEKT's isometric build lifts them into architecture, as at SST.
- **Left out of the game:**
  - At Katy *(owner)*: the Speed Wall (the two red 5.10c lanes), the Left and Right Horseshoe autobelays, and The O.I. (the instruction wall). Rope play covers the other 12 rope walls (owner): the middle island (The Bow, The Dream Wall, The Prow, Alcove, The Creek, The Dark Side, The Little Prow), the Canyons (Left, Central, Right) and the West Wall (The Gallery, The Sanctuary).
  - Memorial's "kaya grade list" *(call)*, which isn't a wall.
  - Each gym's config holds an explicit exclude list by Plastic wall id, so a renamed wall can't slip back in.

### Wall model *(owner)*
- **Every wall, boulder and rope, uses today's boulder wall model:** the wall line from Plastic is extruded into the same isometric block SST uses now, and Plastic's outline is mapped out the same way. No new 3D shape work this round.
- **Placement:** `gymMap(gym_id) { layers { climb_type_id width height walls { wall_id posX posY scaleX scaleY rotate } } }` puts each wall's own 500×300 drawing (`wall_map.canvas_points`) onto a 1000×600 layer. That is the same frame as SST, and Katy has one layer for boulders and one for ropes.
- **Real shapes later:**
  - Walltopia built Katy and supplies Momentum's newer Texas gyms, and every Walltopia wall is designed in 3D CAD first, so the files exist. The owner has emailed Momentum to ask for them. If they arrive, a per-wall shape from CAD replaces the extruded block and nothing else changes.
  - **Fallback if CAD never comes:** Plastic's `bg_canvas_points` (the darker gray band) marks where the top of the wall sits relative to its base. Its reach tracks steepness (checked at Memorial: Topout and West Slabs have none, the 10° walls ~12–17 px, the 45° walls ~44–48, the Caves and Prow ~57). It could drive a leaning-wall build in the art phase. Parked, not part of this build.

### Live sync (last step)
- A cron runs every 10 minutes, one gym after another:
  1. Refresh the token.
  2. Run `wallsForGym`.
  3. Run `wallset` only for walls whose `wall_set_id` or `current_set_date` changed since the last run.
  4. Map the result to a `Snapshot`, then plan and apply it through the existing sync core.
- Requests are serial, with a short pause between them.
- Freeze rules, `sync_runs` and no-wipe are unchanged. `sync_runs.source` gains `'plastic'`.
- If the refresh fails, the run is recorded as frozen with reason `auth`, and the inbox shows the owner a "Plastic sign-in expired" item.
- Never deployed without the owner's yes.

### Settled after the builder check *(calls, all vetoable)*
- **League mechanics.**
  - One league config lives in a new `leagues` row, or the engine config. Its timezone is America/Chicago, which all three gyms share.
  - The existing week cron closes the global week once, not once per gym.
  - Floors carry over: SST players keep their floor, and anyone new starts on floor 1, as today.
  - **Weekly zone podiums stay per gym and per zone.** They are territory at a place, not the league.
  - The weekly league score sums `xp_ledger` across all gyms and both disciplines.
- **Rope XP and helix.** XP per send uses the same points table, applied with rope bands. The rope helix reuses the boulder helix maths, fed only rope sends and banded with rope tiers. A wide Base band (5.Intro–5.9) is accepted for now; if it feels flat, the tier table is the knob.
- **Rope grade scale.** It is built from Plastic's own grade list, the ordered `grades` of `circuitsForGym(…, climb_type_id 2)`, stored in Katy's config. It isn't hand-typed into the engine. Whatever names Plastic uses (letter grades, +/-) land in order, and tiers are defined by their first grade.
- **Wall identity.** `walls_gym_source_uq (gym_id, source_id)` already exists, and Plastic's wall id is `source_id`. A wall missing from Plastic is ended through the existing `endSetAndBank`, so its territory banks into `bank_events` and nothing is deleted.
- **Hold colours.** Plastic circuits carry a hex `color`, which maps straight to `holdColor` the way SST's snapshot does. Tags come from `tags(gym_id)` per gym.
- **Home gym.** Logging needs sign-in (signed-out players only see the map), so there's no anonymous home gym. The device's last gym wins for what you're looking at. `home_gym_id` only seeds a fresh device and the first-run question.
- **Hand tracing.** Memorial and Katy ship playable on Plastic geometry alone, with no extruded parts or floor lines. Tracing them belongs to the art phase, per CLAUDE.md's "art comes last".

## Build order (approach A)

Each step ends playable, checked in the browser at 390 px and desktop with screenshots, per CLAUDE.md.

1. **Multi-gym foundation.**
   - Remove the 11 SST hard-codes. The gym comes from the route/app state; the API takes the gym slug.
   - Add the picker, first-run question and remembered gym, and make `Snapshot.gym.slug` a string.
   - The GymRoom Durable Object is named per gym.
   - SST behaves exactly as before.
2. **Memorial City.** A Plastic importer (local tool, read-only) writes `data/snapshots/memorial-<date>.json`, then seed and play. This proves the pipeline on a boulders-only gym.
3. **Katy boulders.** Same as Memorial.
4. **Katy ropes.**
   - `kind = 'rope'`, rope grade scale and tiers, discipline in tier/grade records.
   - The Boulders/Ropes toggle, rope zones from `group_name`, and the rope helix.
5. **One league across gyms.** Migration plus scoring across gyms and disciplines.
6. **Live sync** for all three gyms, locally first. Deployed only on the owner's yes.

## Edge cases the build must handle

- Switching gyms while offline logs are queued. Each stays tagged with its own gym.
- The same wall name at two gyms ("Zone 1" is at SST and Katy). Identity is always (gym, Plastic id), never the name.
- A wall that changes discipline or disappears in Plastic. The sync treats it as removed and new; territory banks, nothing is deleted.
- Rope grade `5.?` and boulder `V?`: ungraded, so no tier until scouts settle it, as today.
- A player with no gym chosen who opens a deep link to a gym. The link's gym wins and becomes the remembered one.
- First-run question skipped or dismissed. Default to SST and ask again next launch, at most twice.

## Left to the builder

- Exact API shape for gym scoping: path segment vs query param, kept consistent.
- The migration mechanics for D1 key changes (table rebuilds).
- How the importer reconciles Plastic's canvas size with the gym frame. SST used 1000×600, so check whether Plastic's `wall_map` width/height match.
- Visual details of the toggle and picker sheet, within DESIGN.md tokens and the approved sketch.

## Constraints

- Plastic stays read-only. Only the queries listed above; never a mutation.
- No secrets in the repo, logs or reports. Never print the refresh or bearer token.
- No deploy, push, merge, remote D1 migration or `--apply` without the owner's yes. Local D1 only.
- Commit only when asked.
