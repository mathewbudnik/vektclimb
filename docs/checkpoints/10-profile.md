# Checkpoint 10: PROFILE

Not deployed (per controller). Run locally: `npm run build -w apps/web && npm run preview -w apps/web`, open `/profile` (needs the worker or mocks for data).

## What shipped

- **`GET /api/me/profile`** (`apps/worker/src/routes/me.ts`): `level` (`floor(sqrt(xp/100))+1`), `xp` (sum of the player's `xp_ledger`), `xpToNext`, `styles`, `titles`, `banners`, `faNames`, `faRights`, `history`. `POST /api/me/profile` and `profileComplete` on `/api/me` are untouched.
- **Style points**: unique counting sends (one per user+climb, `counts_for_territory = 1`, not held). Classified by `gyms.config_json.styles.byTag` (case-insensitive), falling back to `byWall` when a climb has no known tag. Unknown tags and walls are ignored.
- **Titles** at 10 / 25 / 50 style points: `<STYLE> I/II/III`. Only the highest earned per style is returned.
- **SST style map** (`migrations/0006_gym_styles.sql`, also in `seed/sst.sql`): a placeholder `byWall` assignment that cycles the five styles over the 25 walls. **The owner must confirm it.**
- **Ribbon** (`apps/web/src/profile/Ribbon.tsx`): five interwoven bands in vermilion/cobalt, width by share of sends, over/under switching at each crossing, slow breathing loop (CSS, only defined under `prefers-reduced-motion: no-preference`, so reduced motion has `getAnimations().length === 0`). Tapping a band or a style row expands the style with a tick ruler to the next title; other bands dim. Zero points: five equal hairline bands.
- **PROFILE screen** (`apps/web/src/screens/Profile.tsx`): level numeral, XP, titles, ribbon, style rows, FA names, Set Banners, history (RECAP link to `/api/recap/:setId` where a card exists), SIGN OUT / SIGN IN / FINISH PROFILE.
- **FA naming**: `NameIt` form posts to `/api/fa-name`. Shown on PROFILE for Feature climbs of live sets the player holds FA rights on (`faRights`), and in the wall sheet on the holder's Feature. The filter rejection reads "THAT NAME IS NOT ALLOWED" and never says which word matched.
- **Error handling**: a `/api/me` or `/api/me/profile` failure shows SIGNAL LOST and RETRY, never SIGN IN.

## Tests

- `apps/worker/test/profile.test.ts` (11): level curve, SLAB I at 10 sends, tag-over-wall, dedupe, held and non-counting sends skipped, title steps, isolation between players, banners/history/FA lists, zero state, `profileComplete` kept.
- `apps/web/e2e/profile.spec.ts` (10): five bands, widths follow share, expand, reduced motion has no animations (and the loop runs otherwise), zero state, signed out, server errors, NAME IT rejection and save.

## Screenshots (`docs/checkpoints/shots/`, mocked data)

`10-profile-progress-*`, `10-profile-name-it-*`, `10-profile-zero-*`, `10-profile-error-*` at 390x844 and 1920x1080. Regenerate: `SHOTS=1 npx playwright test profile-shots`.

## Known gaps

- The SST wall to style map is a guess; real tags will come only if the snapshot ever carries them.
- A named FA cannot be renamed from PROFILE (the API would allow it).
- Profile data refreshes on its 30 s stale window; a fresh send does not invalidate it yet.
