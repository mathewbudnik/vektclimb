# VEKT — Design

Date: 2026-11-22 · Status: approved · Repo: `vektclimb`

This document replaces the four pasted Gemini-era docs (`CLAUDE.md`, `DESIGN.md`, `GAME_SYSTEMS.md`, `ARCHITECTURE.md`) and the earlier "Climbing Territory Game: Project Plan" PDF wherever they disagree. Mockups live in `design-refs/`.

Notation: **[Decided]** = the owner decided it in conversation. **[Call]** = the designer's call, open to correction. **[Builder]** = left to the builder.

---

## 1. Intent

VEKT is a territory-control game played on a climbing gym's real walls. Climbers log sends; sends build control of walls; control fades without activity; when setters strip a wall, what you held is banked permanently and the wall opens fresh.

**Why:** the pilot succeeds if climbers visit more often and resets become events people show up for. The model is Strava's *reasons* for success (effortless capture, shared terrain, status at every level, a history worth keeping), not Strava's look or metrics focus. The social energy comes from rivalry on the map, not from chat.

**Owner context:** the owner works at the Momentum Houston gyms and is building VEKT as their own project, with approval from Momentum and Kaya to use Plastic (Kaya's setter tool) data. Long term it goes to the app stores and to other gyms and gym-data tools (Kaya, Pebble, etc.).

### Goals (pilot)
- A fully working pilot at **Momentum Silver Street (SST), bouldering only** [Decided]. Katy and Memorial are added later from the same pipeline.
- Real sign-in, real logging, real territory math, live gym TV, banking on strips.
- A visual identity that feels designed by a person: cold Swiss architectural minimalism, risograph ink, 1-bit dither [Decided].

### Non-goals (pilot)
- Ropes/routes (later; Katy has rope walls) [Decided].
- Player-to-player text: no chat, DMs, comments [Decided]. Reactions only.
- Setter admin screen [Decided]. Setters do no extra work.
- Native apps (later, by wrapping the SPA with Capacitor) [Decided].
- Gym-vs-gym, Focus perk modes, seasonal modifiers, sponsorships, monetization [Call: deferred].
- Under-13 users [Decided].

### Anti-goals (would be failure even if it works)
- Looks like generic AI/SaaS output: purple/cyan gradients, soft blurry shadows, neon glow, rounded 3-column cards, Inter as display type, 5-tab navbars.
- Logging that takes more than a few seconds or more than one screen.
- One cheater can sour a gym: fake sends must not be able to capture walls cheaply.
- Copying Plastic's or Kaya's visuals, fonts, or wording.
- Wiping or corrupting player history because a data sync failed.

---

## 2. Hard constraints

- **$0 to run** on commercial-safe free tiers. Domain later (owner leans `vektclimb.com` or similar) [Decided].
- **No wall hardware** (no QR/NFC/sensors).
- **Mobile-first web app**, one-handed, chalky thumbs, bright LED light; plus read-only TV route.
- **13+ only.**
- Plastic and Kaya data are used with owner-held approval. Plastic is ground truth for walls/climbs/geometry/set dates. Its look is never copied.
- No bypassing app security controls (e.g. certificate pinning) to get data.

---

## 3. Approaches considered

| | Stack | Trade-off | Outcome |
|---|---|---|---|
| A | Vite+React SPA on Cloudflare + Supabase (Postgres, Auth, Realtime) | Least to build for auth/realtime; free tier pauses idle projects; two vendors; game logic split from realtime | Rejected |
| B | Next.js via OpenNext on Workers + Supabase | SSR adds nothing to a client-heavy animated map; edge friction; harder Capacitor wrap | Rejected |
| **C** | **All Cloudflare: Vite+React SPA, Workers API, D1, one Durable Object per gym, Better Auth, R2** | Nothing pauses; one vendor/deploy; a per-gym Durable Object is a natural game server pushing live state to phones and TV; more to build ourselves (auth, email) | **Chosen by owner** |

Logging approaches: **A** Kaya-linked import + VEKT logging (chosen), **B** VEKT logging only (backup), **C** official Kaya API (not available to the owner).

---

## 4. Product

### 4.1 Lexicon (locked, from the VEKT docs)
`VEKT` / `VEKT // SST`. Walls use their real names from Plastic, derived per gym, never hardcoded. Tiers: `BASE` V0–V2, `CORE` V3–V4, `PRIME` V5–V7, `APEX` V8+. States: `HELD` (e.g. `78% HELD`), `CONTESTED`, `FADING`, `FRESH SET`. Action: `LOG`. Team: `CREW`. Keystone boulder: `FEATURE`; first ascent rights: `FA`. Strip/reset: `NEW SET`. No taglines, no cheese.

### 4.2 Navigation
Exactly 4 tabs [Decided]: `MAP`, `STACK`, `CREW`, `PROFILE`. Logging lives in the wall sheet's action dock, not a tab. Plus routes: `/tv/sst`, onboarding, Kaya link, recap card.

### 4.3 Core loop
1. **MAP** → tap a wall → wall sheet slides up: climbs listed **left-to-right in the order they sit on the wall** (from Plastic pin positions), each as a chip with hold color + grade.
2. Tap the climbs you sent this session (tap twice = flash). Hit `LOG` once. One payoff animation for the whole batch: territory shift, points, any state flip.
3. Wall states per tier: `FRESH SET` (co-op) → turf war (`HELD` / `CONTESTED` / `FADING`) → `NEW SET` (bank and reset).
4. When Plastic shows the wall was reset: control converts to permanent XP and Set Banners, a 9:16 risograph recap card is generated, the wall opens fresh.

### 4.4 Screens
- **MAP** (light, warm paper): isometric gym from real geometry, tier selector, wall states visible at a glance. Tap = wall lifts with offset shadow, others dim.
- **Wall sheet**: wall name, set date, your tier's control bar as dither density, holder initials, climbs in spatial order, action dock (`LOG`).
- **STACK** (dark, obsidian): the 4 tiers as exploded stacked architectural planes; switching tiers fans/focuses planes; big numeral of your control %, your rank in tier.
- **CREW**: crew roster, crew total across tiers, walls your crew holds. Join by invite code. Reactions on crewmates' banners/FAs.
- **PROFILE**: level, `STYLE // RIBBON` (5 styles: SLAB, CRIMP, OVERHANG, COMPRESSION, DYNAMIC), Set Banners, FA names, banked history, Kaya link status.
- **Onboarding**: sign in → age gate (13+) → optional Kaya link → how-to-play in 3 screens → tier is provisional `BASE` until history places you.
- **TV `/tv/sst`** (dark, 1920×1080, read-only): live map, auto-cycles tiers, live flips animate, top holders and crews, fresh-set bars, new FAs.
- **Recap card**: 9:16 risograph image per `NEW SET`, shareable (download), stored in R2.

### 4.5 Social
Reactions only [Decided]: a small fixed set of one-tap reactions (no free text) on sends in the "since your last visit" replay, Set Banners and FA names. No feeds, comments, follows, DMs. Crew chat may come later.

---

## 5. Game systems (audited)

The Gemini numbers were hypotheses. Below: the rule, and where it changed, why. All constants live in `gyms.config_json` so they can be tuned without code changes; all state is derived from the immutable ascent ledger, so retuning never corrupts history.

### 5.0 The contest unit [Call]
- A **layer** is keyed by `(unit, tier)`. `unit` is a wall, or a region for thin tiers (5.4). Tier-T players compete only on tier-T layers.
- A send's points always go to the **sender's** tier layer. The layer's unit is the climb's wall, or that wall's region when the wall is thin for that tier.
- "The tier's climbs" on a unit = climbs **graded** in tier T on that unit. This drives the thin-layer test (5.4), the XP pool and the 50 % eligibility rule (5.7).
- Every ascent row keeps its `wall_id`, so pooled layers can still bank wall by wall.

### 5.0.1 Grades [Call]
- Grades are single V-grades from V0 up [Decided: VIntro is no longer used]. If a legacy `VIntro` ever appears, treat it as V0.
- If a range ever appears (e.g. `V4–6`), the climb takes the **lower** bound. Ungraded climbs are excluded from scoring.

### 5.1 Tiers and placement
- Bands as in the lexicon [Decided], configurable per gym.
- **Placement [Call]:** your tier = the band containing your **4th-hardest unique send in the last 60 days** (VEKT + linked Kaya logs). Robust to one fluke or one sandbag. Fewer than 4 sends → provisional `BASE`.
- **Promotion is immediate; demotion is not allowed within 30 days** of a promotion (stops tanking to farm a lower layer). Tier is stored on each ascent (`tier_at_send`).
- Players are never asked to self-select a tier.
- **Promotion mid-set [Call]:** points already earned on the old tier's layers stay there and fade naturally. They still count for that layer's banking and its eligibility. New sends go to the new tier's layers.

### 5.2 Points per send (unique per climb per set)
| Send | Points |
|---|---|
| At your tier | 100 |
| At your tier, flash | 120 |
| Stretch (above your tier) | 130 |
| Warm-up (below your tier) | 25, max 2 per wall per set |

All points count on **your own tier's layer** of that wall. Sending above your tier repeatedly promotes you (5.1), so stretch farming self-corrects.

### 5.3 Control, contest, fade
- Per wall, per tier layer, each player has a **live score** = Σ (send points × fade multiplier).
- **Fade [changed]:** each player's multiplier on a wall is 1.0 for a **96 h shield** after their last activity on that wall, then drops **10 %/day** to a floor of 0.
- **Reinforce [new]:** re-climbing a wall's climbs you already sent earns no points, but logging at least one repeat on that wall **resets your shield** (max once per wall per day). This lets people defend by showing up, which is the behavior the pilot wants.
- **Removed:** "holding 3+ walls accelerates fading." SST has ~25 walls, so holding 3+ is normal for an engaged regular; the rule would punish exactly the people the pilot wants. Snowballing is already bounded: points per wall are capped by its climb count, and fade punishes absence.
- **HELD %** = holder's live score / sum of all live scores on that layer. **Holder** = top live score. **CONTESTED** when #2 is within 10 % of #1. **FADING** shown when the holder's multiplier < 1.0.
- Ties → most recent activity wins.

### 5.4 Thin layers (Apex problem) [new]
SST has ~25 walls and only ~30 V8+ climbs, so most walls have 0–2 Apex climbs. Rule: a tier layer is contested **per wall** only if that wall has ≥ 3 climbs in the tier; otherwise its climbs pool into the wall's **region** (a cluster of adjacent walls) and the region is the contest unit for that tier. Regions are computed automatically from Plastic geometry (walls whose outlines are within a distance threshold form a cluster), with an optional manual override in config. On the map a pooled region renders as one merged shape on that tier's layer.

### 5.5 Fresh Set (co-op) [changed]
- A newly set wall starts `FRESH SET` on every tier. A shared break-in bar fills with **every send on that wall from anyone**, including **Kaya total ascent counts from Plastic** (so the whole gym's Kaya activity feeds it, even from non-VEKT climbers).
- Target = max(10, 0.6 × median sends a new wall at this gym received in its first 72 h over the last 4 weeks), computed from Plastic ascent counts. This scales quiet weekdays vs busy weekends automatically.
- Safety valve: the bar auto-completes 72 h after the set date.
- On completion the wall flips to turf war on all tiers (animated on phones and TV).
- **Sends during FRESH SET [Call]:**
  - They earn their normal points, and FA rights are live during this phase.
  - Points are credited to the layers the moment the wall flips.
  - Every player's shield starts at flip time, so whoever broke the wall in leads when turf war opens.
  - The 72 h auto-complete applies whatever the bar shows.

### 5.6 Feature / FA [changed]
- Picked automatically, no setter work [Decided]: per tier with ≥ 3 climbs on a fresh wall (or region), the Feature is the hardest climb in that tier; ties → the most central by spatial order.
- FA rights go to the first **location-verified VEKT log** of that climb. Kaya imports can't win FAs (they carry a date, not a time, and no location).
- FA name: 3–24 chars, word filter, stays until `NEW SET`.

### 5.7 New Set banking [changed]
- **How SST resets [Decided]:**
  - The gym runs on about an 8-week rotation.
  - Setters reset 2–3 zones at a time, whole zone at once: they strip the climbs, set new ones, and the new climbs show up in Plastic later the same day.
- **Detection [Call]:**
  - When sync sees **≥ 50 %** of a wall's climbs disappear, that wall's set ends and banks immediately.
  - The wall then shows `STRIPPED`: the setter-occupied, hatched state from the mockups.
  - When new climbs for that wall appear, a new set starts in `FRESH SET`.
  - Smaller changes (one or two climbs added or removed) join the current set. Removed climbs keep their points.
- Wall XP pool per tier = 100 × number of climbs in that tier on the wall.
- **70 %** split equally among everyone who sent ≥ 50 % of that tier's climbs on that wall during the set.
- **30 % + Set Champion record** go to the player with the **highest time-integrated control** over the whole set (area under their HELD % curve), not whoever holds it at the moment of the strip. This removes last-day sniping.
- Banking runs as one atomic D1 batch; it writes `bank_events` rows and never deletes ledger rows.
- Each participant gets a Set Banner and a recap card.
- **Pooled walls [Call]:**
  - When one wall in a region resets, only the points that came from **that wall's climbs** are banked. The region layer carries on with its remaining walls.
  - The pool and eligibility use that wall's climbs in the tier.
  - The 30 % share goes to the player with the most points from that wall's climbs on that layer. Ties go to whoever reached the total first.

### 5.8 Progression (permanent, sidegrade only)
- XP from banking and from every send (10 XP per unique send). Level never resets.
- Style trees: each send adds to the styles on its climb (from Plastic style tags). Trees unlock **titles and crests only** in the pilot [Call]. Focus perk modes deferred.

### 5.9 Crews
Up to 8 members [Call], one crew per player, invite code. Crew score = number of wall-tier layers (or regions) held by members, summed across tiers. Shown on CREW and TV.

### 5.10 Anti-cheat (lightest friction that works)
- **Location check at `LOG`**: browser geolocation compared to the gym's point. Pass = within 150 m, accounting for reported accuracy. Fail or denied → the send is still saved (history and XP) but marked **unverified** and earns **no territory and no FA**. Offline logs carry the position from when they were tapped.
- **Rate limits**: one counted send per climb per set; max 30 sends logged per hour per player; max 5 `LOG` submits per minute.
- **Open hours**: territory only counts for sends logged during gym hours (config).
- **Kaya imports** count for territory, at noon on their logged date, only if dated on or after the day the player linked, and subject to the same caps.
- Outlier flag (kept simple): a player whose logs jump ≥ 2 tiers above placement in one day gets those stretch sends held for 24 h before counting. Owner can clear holds via a hidden owner-only route.

---

## 6. Data sources

### 6.1 Plastic (walls, geometry, climbs, set dates, Kaya ascent totals)
Findings from live inspection:
- `set.plastick.rocks`, GraphQL at `/graphql` (Apollo, introspection disabled).
- SST slug `momentumsilverstreet`: ~25 bouldering walls (Arch, Portside, Starboard, Zone 1–22), 319 climbs. Each wall is a vector polyline; each climb is a pin positioned along the wall, with color, grade, setter, set date, tags, ascent count and rating.
- The per-climb ratings list only shows ascents **that have a comment**, so Plastic cannot attribute sends to people. It gives totals only.

Plan:
- **Overnight build:** the owner stays signed in to Plastic in Chrome. The builder captures the GraphQL queries the Plastic map uses (by observing them in the owner's session) and writes a **one-time SST snapshot** (walls, polylines, climbs, pins, set dates, tags, ascent counts) to `data/snapshots/sst-<date>.json`. All slices before live sync run from this snapshot.
- **Live sync:** a Worker cron every 10 min, using a **dedicated Plastic service account** the owner will create (credentials as Worker secrets). It replays those queries, stores raw responses in R2 for audit, diffs against D1, and emits events: `wall_reset`, `climb_added`, `climb_removed`, `ascent_count_changed`.
- **Adapter:** everything goes through a `GymDataSource` interface (`listWalls`, `listClimbs`, `getAscentTotals`). Plastic is the first implementation; other tools plug in later.
- **Failure rule:** if a sync fails, returns malformed or empty data, or removes > 50 % of a gym's climbs without new climbs arriving in their place (a real full reset brings new climbs, so it passes), the game **freezes in its last good state**, logs it, and alerts the owner (email to the owner's address once the domain exists, otherwise a banner on the owner route). Territory is never wiped because of a sync problem.

### 6.2 Kaya (per-player import, its own slice)
Findings:
- Kaya's app backend is `kaya-prod.plastick.rocks`, the same stack as Plastic. Kaya climb IDs match Plastic climb IDs (owner confirmed).
- Kaya's mobile app pins its certificate; we do not bypass that.
- Kaya's **web app** code references `kaya-beta.kayaclimb.com/graphql` with `webSearchForUser(term, offset, count)`, `webAscentsForUser(user_id, offset, count, …)`, `webAscentsForGym(gym_id, count, offset)`, `webAscentsForClimb`. `WebAscentFields` = id, user, climb{…}, date, comment, rating, stiffness, grade, photo, video.
- Public logbooks are readable, and the owner confirms we may read the public logbooks of players who link their username.
- **Not yet verified** whether that endpoint answers without a login. A test call was blocked by the session's permission check.

Plan:
- Build the whole import offline: link flow, matching by climb ID, dedupe against VEKT logs, "since your last visit" replay, all tested with sample rows shaped like `WebAscentFields`.
- **Link flow:** the player enters their Kaya username → VEKT shows a 6-character code → they put it in their Kaya bio → VEKT checks it once → linked. Only the username, Kaya user id and link date are stored.
- **The first live call to Kaya requires the owner's explicit go-ahead** in a session. Until then the import ships behind a disabled flag.
- Import cadence when enabled: every 15 min for linked players, newest first, stopping at the last seen ascent id.
- If Kaya breaks or changes, the import pauses and alerts; VEKT logging carries on.
- Only linked players' data is ever fetched or stored.

---

## 7. Architecture

```
Phone (SPA, offline queue) ──HTTPS──► Worker API (Hono) ──► D1 (ledger + entities)
        ▲                                 │
        └──── WebSocket ◄── GymRoom DO ◄──┘ (one per gym; derived live state)
TV (/tv/sst) ◄── WebSocket ──┘
Cron Worker ──► Plastic (service account) / Kaya (flagged) ──► D1 + R2 raw snapshots ──► GymRoom DO events
```

- **Frontend [Call]:** Vite + React + TypeScript + TanStack Router + TanStack Query; Tailwind v4 for layout and tokens; GSAP for SVG choreography (map lift, stack fan, ribbon); Motion for sheets and layout; hand-built SVG for the isometric map. PWA manifest + service worker (app shell cached).
- **API:** one Worker (Hono), same origin as the SPA (Workers static assets). Zod validation on every input.
- **DB:** D1 + Drizzle; migrations checked in.
- **Live state:** `GymRoom` Durable Object per gym (SQLite-backed, free plan). It loads the gym's current-set ledger from D1 on cold start, applies each new send, recomputes the affected wall-tier layers with the pure engine, and broadcasts diffs over hibernating WebSockets. D1 is the source of truth; the DO is a cache that can always be rebuilt.
- **Engine:** pure TypeScript package (`packages/engine`) with no I/O: placement, points, fade, control, regions, fresh-set target, banking. Used by the DO, the cron, and tests. Fade is computed lazily from timestamps, never by cron writes.
- **Auth [Decided: Google + email links]:** Better Auth on Workers + D1. Google OAuth needs an OAuth client the owner creates (setup). Email links need a sending domain, so until the domain exists, email-link sign-in is built but disabled in production; Google is the live method. Sessions: httpOnly, Secure, SameSite=Lax cookies.
- **Storage:** R2 for recap cards and raw sync snapshots.
- **Analytics:** Cloudflare Web Analytics plus our own `events` table (session start, log, link, set events) to measure weekly returns and reset spikes. No third-party trackers.

### 7.1 Data model (D1)
- `gyms` (id, slug, name, timezone, lat, lng, open_hours_json, config_json)
- `walls` (id, gym_id, source_id, name, kind, polyline_json, iso_geometry_json, region_id, display_order)
- `regions` (id, gym_id, name, wall_ids_json, override)
- `sets` (id, wall_id, source_set_date, status `fresh|turf|archived`, fresh_target, fresh_progress, started_at, ended_at)
- `climbs` (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, fa_user_id, fa_name, fa_at, kaya_ascent_total)
- `users` + Better Auth tables (id, display_name, birth_year, created_at)
- `player_tiers` (user_id, gym_id, tier, provisional, promoted_at)
- `ascents` **append-only** (id, client_id unique, user_id, climb_id, set_id, gym_id, source `vekt|kaya`, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status `verified|unverified|none`, geo_json, hold_until)
- `bank_events` (id, set_id, tier, user_id, xp, share `pool70|champ30`, created_at)
- `xp_ledger` (append-only), `banners`, `crews`, `crew_members`, `reactions` (fixed enum)
- `kaya_links` (user_id, kaya_username, kaya_user_id, linked_at, last_seen_ascent_id, status)
- `sync_runs` (id, source, started_at, ok, summary_json, r2_key)
- `events` (analytics)

Ledger rows are never updated or deleted, except that a hold (`hold_until`) clears by time.

### 7.2 Offline logging
Taps are written to IndexedDB first with a client UUID, position and timestamp. `LOG` confirms instantly (optimistic UI) and plays the payoff from a local engine pass. A sync loop posts the queue with retries; the server dedupes on `client_id`. Reconciliation corrects the UI if the server disagrees (rare; shown as a quiet correction, not an error).

---

## 8. Visual and motion design

North star [Decided]: **1-bit Swiss architectural + risograph kinetic wave**, from `design-refs/`. The mockups are direction, not pixel specs. Their bugs are not to be copied: they show 5 tabs and neon bloom on STACK, both banned.

### 8.1 Surfaces and color
- Light (MAP, PROFILE): warm paper `#F4F3EE`, ink `#141414`, 1 px hairlines.
- Dark (STACK, TV): obsidian `#121214`, hairline grids, **no glow, no bloom, no blur shadows**.
- Riso inks: vermilion `#E84A27`, cobalt `#2B59C3`. Ink overprint (multiply) where vermilion and cobalt overlap is how `CONTESTED` reads.
- Palettes and gradients defined in **OKLCH**; gradients `in oklch` so they don't go grey midway. Borders as alpha ink (`rgb(20 20 20 / 0.12)`), not solid hex.
- State encoding is **dither density, not progress bars**: HELD % = density of the holder's ink; FADING = dither thinning over time; CONTESTED = two inks overprinted; FRESH SET = hatching filling as the bar fills.

### 8.2 Type [Call]
Display: a tight Swiss grotesk with width axes (default **Archivo**, variable). Telemetry: **IBM Plex Mono** for grades, timers, %, coordinates. Oversized numerals for stats. Never Inter as display. Self-hosted fonts.

### 8.3 Walls: amplify the geometry [Decided]
Plastic polylines are the floor plan only. The pipeline:
1. Normalize and simplify each wall polyline; compute the wall's face direction from which side its pins sit.
2. Extrude to an isometric wall: base footprint on a hairline floor grid, wall face raised with height by wall type (overhang walls lean out), top edge cap.
3. Pins become hold-color ticks along the face, in spatial order.
4. Dimension-style **leader-line labels** (`ZONE 12 // CORE 64% HELD`), crosshair `+` registration marks at the frame corners, and a monospace coordinate readout, all as in the mockups.
5. Faces fill with dither patterns by state; the setter-occupied/fresh wall uses hatching.

Iso geometry is precomputed at sync time into `iso_geometry_json`, so the phone only renders.

### 8.4 Motion [Decided intent, Call details]
- Springs, not ease curves; UI transitions ≤ 300 ms; response to touch < 100 ms; nothing waits more than 400 ms without feedback.
- **The more often something is used, the less it animates.** Chip taps and `LOG` press: instant hardware-switch compression (scale 0.96, 60 ms) plus haptic (`navigator.vibrate` where available) and an optional Web Audio click. The **payoff after `LOG`** is where the big motion lives.
- MAP: tapped wall lifts on its iso axis with a hard offset shadow (no blur); others drop to 30 % ink.
- STACK: switching tiers fans the 4 planes apart on Y and Z and focuses one, staged so the eye goes to one thing at a time.
- RIBBON: slow breathing loop (paused under reduced motion); tap expands a style.
- Territory flips: anticipation (2 px pull-back) → ink floods by dither density → settle.
- Apply squash/stretch, follow-through and arcs sparingly on the payoff and on TV flips only.
- `prefers-reduced-motion`: all loops off; transitions become cross-fades ≤ 150 ms.
- **Performance budget:** 60 fps on a mid-range phone. Dither via pre-rendered SVG `<pattern>` tiles (Bayer 4×4/8×8 at ~8 densities), never runtime `feTurbulence` or blur filters. If the map exceeds budget, move the base layer to canvas and keep SVG for interactive walls.

### 8.5 UI rules
Nested radius = outer minus padding (and radii are mostly 0–2 px in this style anyway); `100dvh` not `100vh`; icon stroke weight matches adjacent text; touch targets ≥ 44 px; contrast ≥ WCAG AA on both surfaces; one accent action per screen; never let the model pick its own spacing — use the token scale (4 px base).

---

## 9. Security and privacy

- Secrets (Plastic service account, OAuth secret, Kaya config) only in Worker secrets; nothing secret in the SPA bundle or repo; `.dev.vars` gitignored.
- Every API route checks the session user and scopes by `user_id` and `gym_id` server-side; no trusting IDs from the client (prevents reading or writing someone else's data by changing an ID).
- Zod validation on all input; FA names and display names sanitized and filtered; React's escaping plus no `dangerouslySetInnerHTML`.
- Rate limits (Workers rate-limit binding or DO counters) on auth endpoints, `LOG`, link verification.
- CSRF: SameSite cookies + Origin check on state-changing requests. Strict CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- Sign-in hardening: no passwords; magic links single-use, 10-minute expiry; generic responses that don't reveal whether an email exists.
- Minors (13+): collect birth year only; no public profiles beyond display name, tier and banners; no location stored beyond verified/unverified plus a coarse distance; Kaya data only for linked players.
- Owner route (`/owner`) for sync status and holds: allowlisted to the owner's account.
- A security review pass is part of the build loop (section 11).
- Terms of service and privacy policy drafted before real users; someone at Momentum reviews them.

---

## 10. Verification standards
- `tsc --noEmit`, lint, unit tests (Vitest) and production build pass before any slice is called done.
- Engine has thorough unit tests for every rule in section 5, including edge cases (ties, thin layers, demotion lock, Kaya backfill, banking with zero eligible players).
- Playwright screenshots at **390×844** and **1920×1080** for every UI slice; edge states covered: empty, loading, offline, error, sync-frozen.
- Each slice ends with a **preview deploy URL** and a checkpoint note (`docs/checkpoints/NN-<slice>.md`: what shipped, screenshots, known gaps).

---

## 11. Build order (overnight run, slice checkpoints) [Decided: overnight, slice by slice]

0. **Scaffold:** monorepo (`apps/web`, `apps/worker`, `packages/engine`, `packages/shared`), tokens, fonts, 4-tab shell, deploy pipeline, preview deploy.
1. **SST snapshot:** capture Plastic queries via the owner's signed-in Chrome; write `data/snapshots/sst-*.json`; importer into D1.
2. **Isometric MAP + wall sheet** from the snapshot, with the dither system and motion.
3. **Engine** (pure, fully tested): all of section 5.
4. **Auth + ledger + LOG:** Better Auth (Google; email links built but disabled), D1 schema, action dock, offline queue, location check.
5. **GymRoom DO + live updates + `/tv/sst`.**
6. **Fresh Set, Feature/FA, NEW SET banking, recap cards (R2).**
7. **STACK, PROFILE ribbon, CREW, reactions.**
8. **Plastic live sync** (cron, diff, failure freeze) — runs against the snapshot until the service account exists.
9. **Kaya import** (offline, behind a disabled flag).
10. **Quality passes:** design critique against the anti-goals, accessibility review, security review, performance on a throttled mobile profile; fix what they find.

**Priority if time runs short [Call, owner deferred to it]:**
- Must work end to end by morning: slices 0–6. That's the map, logging, the territory math, live TV and banking.
- Then 7, 8, 9 in that order. The quality passes in 10 always run on whatever has shipped.

**Unattended Chrome [Decided]:** the builder may read SST's Plastic data through the owner's signed-in Chrome while the owner is asleep. Read-only.

### Owner setup before the run
- Sign in Cloudflare for deploys (`wrangler login`, or authorize the Cloudflare connection via `/mcp`).
- Create a Google OAuth client (the builder will give exact steps) or accept that sign-in runs in dev mode until it exists.
- Leave Chrome open and signed in to Plastic; keep the Mac awake and plugged in.
- Later: Plastic service account; domain; ToS/privacy review.

---

## 12. Left to the builder
Folder layout details, component structure, Drizzle schema specifics, exact GSAP/Motion choreography and spring constants, region-distance threshold, dither tile design, Bayer level count, reaction set (≤ 6, wordless or one-word), recap-card layout, owner route UI, test fixtures.

---

## Appendix: open risks
- Plastic queries are undocumented and may change → adapter + freeze + alert.
- Kaya web endpoint may require a login or block servers → import stays flagged; VEKT logging carries the pilot.
- Geolocation indoors can be poor → generous radius + accuracy handling; unverified sends still count for history.
- SST's ~25 walls and 319 climbs is a dense map for a phone → zoom/pan with tier filtering; performance budget in 8.4.
