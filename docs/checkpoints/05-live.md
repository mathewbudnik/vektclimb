# Checkpoint 05: Live (GymRoom durable object and live map)

URL: https://vektclimb.dailylab.workers.dev. **Not yet deployed or live-checked**: `npm run deploy` was refused by the sandbox permission classifier in the implementing session, so the DO is untested on workerd. Run `npm run deploy`, then `curl /api/gyms/sst/state` and a node WebSocket client against `/api/gyms/sst/live` (expect a `snapshot` message). The `GymRoom` SQLite migration (`v1`) is already in `wrangler.jsonc`.

Screenshots (390×844 and 1920×1080, mocked layer data): `shots/05-live-map-*` (held, contested, fading and a pooled region layer), `shots/05-live-sheet-contested-*` (control bar with dither strip, holder initials, standings). Regenerate with `SHOTS=1 npx playwright test live-shots`.

## What shipped

- **`GymRoom`** (`apps/worker/src/gym-room.ts`), one per gym, named by slug. Scores current sets' ascents with the engine, keeps `LayerStateDTO`s in memory and in DO storage (a `meta` key with `version`/`asOf`/`lastTick`, one `l:<key>` per layer). Storage with a version marker is used on wake; otherwise it rebuilds from D1.
  - Loader: current sets only (`turf`/`fresh`, not ended); counting ascents whose hold has passed; climbs of those sets including removed ones, graded only. `turfStartAt`: fresh → null, turf → `sets.started_at` (there is no `turf_started_at` column).
  - RPC: `applyAscents` (held rows wait for the alarm), `getState` (`layers`, `asOf`, `version`), `rebuild`, `onSetEvent`.
  - Alarm every 15 min: finds players whose hold ended since the last tick, recomputes their placement with the helpers now in `src/placement.ts` (shared with `/api/log`), reloads, diffs and broadcasts. Re-arms in a `finally`.
  - WebSocket via the hibernation API, `ping`/`pong` auto-response, cap 500, snapshot on connect, `diff` and `set` broadcasts.
- `GET /api/gyms/:slug/state` reads the DO (`no-store`); `GET /api/gyms/:slug/live` is the public socket.
- `LayerStateDTO` finalised in `@vekt/shared` (`holder`, `contested`, `fading`, top-5 `standings`; display names only).
- **Web**: `useGymLive` (socket, backoff, 30 s polling while down), wall labels `NAME // TIER NN% HELD|CONTESTED|FADING` with `// POOLED` for region layers, dither density from HELD %, contested overprint (solid vermilion under cobalt dither), fading as thinner ink plus hatch, control bar with strip, holder initials and standings, and a 500 ms stepped dither wipe on holder flips (150 ms crossfade under reduced motion, GSAP tweens killed on cleanup).

## Known gaps

- Live deploy check outstanding (see above).
- Layers that disappear (set reset) are dropped on the next snapshot/refetch rather than by a diff; the client refetches `/state` on every `set` message.
- Walls without a layer still read `NAME // —`.
