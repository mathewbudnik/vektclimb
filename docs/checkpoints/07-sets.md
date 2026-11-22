# Checkpoint 07: Fresh set, Feature/FA, NEW SET banking, recap cards

URL: https://vektclimb.dailylab.workers.dev (not deployed; the controller deploys after review. Migration `0005_sets_turf_started` must be applied to the remote D1 first.)

Screenshots (mocked data; regenerate with `SHOTS=1 npx playwright test sets-shots`): `shots/07-sets-map-*` (fresh walls at 2/12, 7/10, 11/12, stripped Portside and Zone 7), `shots/07-sets-sheet-*` (Zone 3: Features, one with FA `SUNDAY DRIVE`, recap link), `shots/07-sets-sheet-fresh-*`, `shots/07-sets-tv-1920x1080.png` (FRESH SET bars and FA panel), `shots/07-sets-recap-1080x1920.png` and `recap-b` (the card as rendered from `renderRecapCard`).

## What shipped

- Lifecycle (`apps/worker/src/sets/`): `startNewSet` (fresh, target from the gym's last 28 days of sets, Features via `pickFeatures`), `applyFreshProgress` (bar fills; flips to turf at the target or 72 h, stamping `sets.turf_started_at`), `endSetAndBank` (one D1 batch: set archived, `bank_events`, `xp_ledger`, `banners`; the wall then has no live set and reads `STRIPPED`). Each calls `GymRoom.onSetEvent` (`new_set`, `flip`, `reset`) so the live map and TV redraw. Task 17's sync calls them; there is no trigger route or admin UI.
- Migration `0005`: `sets.turf_started_at`. The GymRoom loader uses it for turf sets and falls back to `started_at` for legacy rows.
- Engine: `bankWall` takes an optional precomputed `integral` and otherwise computes the control integral once per call instead of once per tier.
- `POST /api/fa-name {climbId, name}`: FA holder only (first counting VEKT send of a Feature), live sets only, 3-24 chars, `isClean`. A filtered name is `400 {error:'name_not_allowed'}` and never says which word matched.
- Recap cards: `renderRecapCard` returns a 1080x1920 two-ink (vermilion and cobalt) risograph SVG: Bayer-dither discs overprinted with multiply, misregistered wall name, registration marks, mono telemetry. Stored in KV `BLOBS` at `recap/<setId>/<userId>.svg` (R2 is not enabled). `GET /api/recap/:setId` returns the player's own card (`image/svg+xml`, private cache) or 404; `GET /api/recap` lists the sets they banked.
- Web: STRIPPED walls hatch the other way under a dashed edge; FRESH SET hatching tightens in four steps with progress, and the callout reads `FRESH SET 7/10`. The wall sheet lists Features with `FA <name>` or `FA OPEN` and shows `RECAP // NEW SET <date>` (download) for banked players. The TV's FRESH SET and FA panels read the gym payload.

## Known gaps

- VEKT sends are not added to the fresh bar yet: nothing in `/api/log` calls `applyFreshProgress`. Task 17's sync should pass VEKT plus Plastic deltas; the 72 h valve flips regardless.
- `fa_user_id`, `fa_name` and `fa_at` are written when the holder names the climb, not at the first send. There is no naming UI yet.
- A named FA reaches the TV and sheet on the next gym payload fetch (the TV polls every 10 min); it is not pushed over the socket.
- The recap's HELD % is the player's share of the layer's live points when the set ended.
- Recap fonts are not embedded: the card forces condensed widths with `textLength`, so it renders the same everywhere but uses the viewer's fallback typeface (Archivo Narrow, Arial Narrow, Arial).
