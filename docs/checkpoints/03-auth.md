# Checkpoint 03: Sign-in and onboarding

URL: https://vektclimb.dailylab.workers.dev (deployed with `npm run deploy`). Onboarding: `/onboarding`.

Live check: `/api/auth/providers` returns `{"google":false,"magicLink":false,"preview":true}`. `/api/me` without a cookie is 401. `POST /api/auth/preview` with a foreign Origin is 403, with a wrong key 403, with the right key 200 and a `__Secure-better-auth.session_token` cookie (HttpOnly; Secure; SameSite=Lax); `/api/me` with that cookie is 200. The check user ("Deploy Check") is flagged `is_demo = 1`.

## What shipped

- **Better Auth** (`apps/worker/src/auth.ts`) on D1 through the Drizzle adapter, mounted at `/api/auth/*`. Tables `user`, `session`, `account`, `verification` (migration `0003_auth.sql`, CREATE TABLE only). Secure, HttpOnly, SameSite=Lax cookies. `AUTH_URL` (wrangler var) is the public base URL.
- **Providers**: Google turns on when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` exist; magic link (single use, 10-minute expiry) when `EMAIL_FROM` and an `EMAIL` sending binding exist. Neither exists yet. `GET /api/auth/providers` tells the client what's on.
- **Preview login**: `POST /api/auth/preview {key, name}`. Only when `PREVIEW_LOGIN_KEY` is set and `ENVIRONMENT` isn't `production` (404 otherwise). Constant-time key check (403), 5 attempts per IP per 10 minutes in D1 (429). Creates or reuses a user by name and issues a real Better Auth session through a server-only Better Auth endpoint. The key is in `docs/checkpoints/SECRETS-LOCAL.md` (gitignored).
- **CSRF**: every non-GET `/api/*` request needs an Origin matching the request host or the auth base URL (403 otherwise).
- **`requireUser`** → `{id, displayName}` or 401 `{error:'unauthorized'}`. `GET /api/me` returns id, display name, birth year, tier (`BASE` provisional when unplaced), Kaya link, crew. `POST /api/me/profile` validates the display name (2–24, letters/numbers/space/`._-`, word filter in `src/moderation.ts`) and the birth year (13+ this year; only the year is stored); 400 `{error, field}`.
- **Onboarding** (`/onboarding`): sign in (Google when on; preview key form when on) → display name + birth year → optional Kaya link (`/link-kaya`, a placeholder) → three how-to panels (LOG, HELD, NEW SET) → MAP.
- **PROFILE** shows a SIGN IN link when signed out; name, tier and SIGN OUT when signed in. The wall sheet keeps LOG disabled and shows SIGN IN TO LOG when signed out.

## Known gaps

- No Google client or email transport yet, so preview login is the only way in. Flip `ENVIRONMENT` to `"production"` in `wrangler.jsonc` at launch to turn it off.
- `/link-kaya` is a placeholder until Kaya linking ships.
- Google users get a `players` row when they save their profile; until then `/api/me` reports `birthYear: null` and onboarding asks for it.
- Better Auth's own rate limiter uses its in-memory default; only preview login has a D1 limit.
- Worker bundle is 471 KiB gzip (Better Auth is most of the growth).

## Screenshots

`docs/checkpoints/shots/` (regenerate with `SHOTS=1 npx playwright test onboarding`):

- 03-auth-signin-390x844.png, 03-auth-signin-1920x1080.png
- 03-auth-profile-gate-390x844.png, 03-auth-profile-gate-1920x1080.png
- 03-auth-howto-390x844.png, 03-auth-howto-1920x1080.png
- 03-auth-profile-tab-390x844.png, 03-auth-profile-tab-1920x1080.png
