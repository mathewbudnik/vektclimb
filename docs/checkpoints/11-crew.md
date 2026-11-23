# Checkpoint 11: CREW, reactions, since-last-visit replay

Preview URL: not deployed in this run, owner to deploy. Run locally: `npm run build -w apps/web && npm run preview -w apps/web`, open `/crew` (needs the worker or mocks for data).

## What shipped

- **Crews** (`apps/worker/src/routes/crew.ts`): create (`POST /api/crews`, 6-character invite code), join (`/api/crews/join`, 8 members at most, `crew_full` and one crew per player give 409), leave (`/api/crews/leave`, the last one out closes it), `GET /api/crews/mine` with roster, score (layers held by members), held walls and a recent feed. Names go through the moderation filter and the refusal never says which word matched.
- **Reactions** (`apps/worker/src/routes/reactions.ts`): `POST /api/reactions` toggles SEND, BURL, CLEAN or RESPECT on an ascent, banner or FA, one per kind per player per target. Your own items take no reactions.
- **Replay history**: `GymRoom` writes `held`, `lost` and `contested` rows into `layer_events` after each persisted recompute (the cache warming up writes nothing). `GET /api/replay?since=<ms>` merges them with FAs named and sets banked, newest first, 50 at most, 14 days back. Rows with an unknown tier are skipped.
- **CREW screen** (`apps/web/src/screens/Crew.tsx`): no-crew empty state with start and join forms, crew view with name, score, invite code and Copy, Leave with a confirm step, roster, walls held, recent feed with reactions. Plain sentence-case copy, text actions (underlined, 44 px tall), no boxed buttons, no `//` separators. Mono is used for numbers only.
- **Since your last visit** (`apps/web/src/replay/SinceLastVisit.tsx`): on app open, if anything changed since the stored visit (localStorage, in try/catch), each event flips its wall on the map at most 600 ms apart with one plain sentence, for example "Bo took Arch at BASE from you". Skip ends it. Reduced motion gets a static list with Dismiss.
- **TV**: the TV page lists the top crews from the public `GET /api/gyms/sst/crews`.

## Review fixes (this commit)

- Copy and actions rewritten to the owner's rules (see above); the e2e specs use the new copy.
- `layer_events` are now recorded after `persist` succeeds. Before, a failed persist re-emitted the same events on the next recompute into the append-only table. Test: `GymRoom layer_events > a failed persist does not leave events behind`.
- `GET /api/replay` skips rows with a tier the schema does not know instead of failing the whole response.

## Tests

- `apps/worker/test/crew.test.ts`: 9th member gives 409 `crew_full`, joining while in a crew gives 409, the same reaction twice toggles off, replay returns `lost` after another player overtakes.
- `apps/worker/test/gym-room.test.ts`: events for first holder, overtake, unchanged holder, a failed events write, and a failed persist (no duplicates on retry).
- `apps/web/e2e/crew.spec.ts`: signed out, server error retry, create and join bodies, refused name, leave confirm, reactions (44 px targets), replay playing, flipping, ending, reduced motion, first visit, nothing changed, TV crews.

## Screenshots (`docs/checkpoints/shots/`, mocked data)

`11-crew-none-*`, `11-crew-joined-*`, `11-crew-feed-*`, `11-crew-replay-*` at 390x844 and 1920x1080, plus `11-crew-tv-1920x1080.png`. Regenerate: `SHOTS=1 npx playwright test crew-shots`.

## Known gaps

- The TV crews panel and the shell header still use the `VEKT // SST` lockup and `03 // CREWS` style labels; they belong to the TV and shell tasks, not changed here.
- The "Won the BASE banner" wording in the feed is a guess at the banner copy; the owner should confirm it.
- Reactions on the crew feed refresh on a 15 s stale window plus the optimistic local flip; other members' reactions arrive on the next refetch.
- The replay plays at most the newest 8 events; the static list shows all of them.
- Not deployed: the preview deploy is left to the owner.
