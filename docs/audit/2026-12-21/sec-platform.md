# Audit 2026-12-21: security of the platform layer (sec-platform)

Read-only pass over sign-in, sessions, CORS/CSRF, response headers, push, the native shells, CI and committed secrets.
No critical or high finding. 15 findings: 4 medium, 11 low. Nothing was run; nothing but this file was written.

## What I read

- `apps/worker/src/auth.ts` (all 527 lines), `apps/worker/src/apple.ts`, `apps/worker/src/index.ts` (all), `apps/worker/src/setter/access.ts`
- `apps/worker/src/routes/push.ts`, `apps/worker/src/push/webpush.ts`, `apps/worker/src/push/apns.ts`; the `/live` route in `routes/gym.ts:508-519` and the socket handlers in `gym-room.ts`
- `apps/worker/wrangler.jsonc`, `wrangler.staging.jsonc` (binding and var names), `.dev.vars.example` (names only; `.dev.vars` was never opened)
- `apps/web/index.html`, `public/sw.js`, `public/manifest.webmanifest`, `public/locate.html` (top), `vite.config.ts`
- `apps/web/src/session.ts`, `TestSignIn.tsx`, `setter/SignIn.tsx`, the sign-in part of `screens/Onboarding.tsx` (`returnTo`, `onboardingHref`, `SignIn`)
- `apps/web/src/native/{token,platform,shim,social,push,feel,print}.ts`, `apps/web/src/push/usePush.ts`, `capacitor.config.ts`, `.env.ios`
- iOS: `Info.plist`, `App.entitlements`, `App.swift`, URL handling in `AppDelegate`/`SceneDelegate`; Android: `AndroidManifest.xml`, `file_paths.xml`, `app/build.gradle`, `MainActivity.java`, the `.gitignore` files
- `.github/workflows/checks.yml`, `agent-testers.yml`, `tools/agent-testers/scripts/web/run_agent.sh`, `tools/staging/deploy.sh`, root `package.json`, `.gitignore`, `.mcp.json`
- Secret scan over `git ls-files` (6,163 files): private-key blocks, common token shapes, long `key/secret/token = value` strings, email addresses in seeds/tools/docs, key names in the gym snapshots

## What I did not read or could not check

- Better Auth 1.7.27 internals (no `node_modules` in this checkout). Anything that depends on library behaviour is marked "not verified".
- The Cloudflare dashboard: which secrets are set on live (`PREVIEW_LOGIN_KEY`, `REVIEW_LOGIN_*`, `OWNER_EMAILS`), zone HSTS, whether version preview URLs resolve.
- Git history (only the current tree was scanned for secrets).
- `project.pbxproj`, the Watch app, `VektHealthPlugin.swift`, the body of the print plugins, `browser.py` and the other agent-tester scripts.
- Per-route authorization (other readers' area). I only followed it where it rests on the session.

## Checked and fine

- Cookies: `useSecureCookies`, `httpOnly`, `secure`, `sameSite: 'lax'` (`auth.ts:197-201`).
- CORS: only `capacitor://localhost` and `https://localhost` get `Access-Control-Allow-Origin`; no `Allow-Credentials`; `Vary: Origin` on everything (`auth.ts:336-360`).
- CSRF: every non-GET `/api/*` needs an `Origin` equal to the site, `AUTH_URL` or a native origin (`auth.ts:364-370`). With Lax cookies a cross-site POST carries no session anyway.
- Auth route allowlist (`auth.ts:31-50`) plus `disabledPaths`: update-user, email/password, link/unlink and the rest are 404.
- Preview sign-in is off when `ENVIRONMENT` is `production`; rate-limited per IP; constant-time key compare.
- Staging has its own Worker, D1 and KV, no cron and no Plastic token; staging dev sign-in only lets `@vekt.test` in. I found no path for a staging session or account to work on live (sessions are looked up in each site's own D1).
- `returnTo()` (`Onboarding.tsx:65-77`) rejects `//host`, `/\host` and other origins. Push tap targets are same-origin only (`sw.js:13-20`, `native/push.ts:116`).
- Push endpoint allowlist is https-only and suffix-anchored (`routes/push.ts:10-15`): no SSRF through a fake subscription. APNs token is strict hex.
- Uploaded media is served with `nosniff` and `Content-Security-Policy: sandbox` (spray photos, beta clips, setter media).
- The native shim only adds the bearer token to calls to `API_BASE` and sends `credentials: 'omit'` (`shim.ts:41-75`).
- `/live` WebSocket is public and read-only (`webSocketMessage` is empty), so skipping CORS and the origin check there is fine.
- Android: `allowBackup="false"`, cleartext only with `CAP_ANDROID_LOCAL=1`. iOS: no ATS exceptions. No production source maps.
- CI: the agent-testers job checks out without credentials, masks the passcode, scopes the agent's tools, and restores its scripts before encrypting.
- Committed secrets: none found. `tools/agent-testers/results_public.pem` is a public key. The Google iOS client ID in `wrangler.jsonc`, `.env.ios` and `Info.plist` is public by design. Private-key text in `apps/worker/test/*` is generated in the test or a dummy. D1 and KV ids in the wrangler files are identifiers, not credentials. Gym snapshots hold climb and wall names only; no people. The only real address is the published contact address in `legal/copy.ts`.

## Findings

### sec-platform-1 (medium, defect): the app shell is served with no security headers
`apps/worker/wrangler.jsonc:7-11`. The Worker only runs for `/api/*`; HTML, JS and every static file come straight from the assets binding, and there is no `_headers` file in `apps/web/public`. So no Content-Security-Policy, no `frame-ancestors`/`X-Frame-Options`, no `Referrer-Policy`, no `X-Content-Type-Options`, no `Strict-Transport-Security` (unless the zone adds it). API JSON has none of these either.
Scenario: any script-injection bug anywhere in the app (the app renders other people's names, comments, FA names, crew names) runs with nothing to contain it and can call every `/api` route as the signed-in person. The page can also be framed by any site (impact is limited: Lax cookies are not sent inside a cross-site frame, so the framed app is signed out).
Fix: add `apps/web/public/_headers` with a CSP (`default-src 'self'`; hashes for the three inline scripts in `index.html`; `style-src` and `font-src` for Google Fonts; `connect-src 'self' wss:`; `frame-ancestors 'none'`; whatever the hold-model runtime needs), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS. Roll the CSP out as report-only first. Effort M.

### sec-platform-2 (low, defect): setter and owner rights rest on the session email, with no "email verified" check
`apps/worker/src/setter/access.ts:18-22` (and `auth.ts:326-331` for `requireOwner`). Staff are matched by `setter_staff.email = session email`; owners by `OWNER_EMAILS`. Neither looks at `user.emailVerified`.
Scenario: any sign-in path that creates a user row with an address the person has not proven they own makes them that gym's setter or admin, or the owner. Today that depends entirely on Better Auth's Google and Apple providers never creating a user from a token whose `email_verified` is false (not verified: library source not in this checkout). I found no such path in the code I read (preview emails are a hash at `.invalid`, dev sign-in is gated, the emailed code proves the address), so this is defense in depth. It matters because the send-to-Plastic route asks only for a setter admin (`setter/plasticSend.ts:150`).
Fix: in `sessionEmail` and `requireOwner`, refuse when `s.user.emailVerified` is not true. Before shipping, check that existing staff and owner user rows have it set. Effort S.

### sec-platform-3 (medium, defect): codeless sign-in as any email is one plain variable away
`apps/worker/src/auth.ts:69` (`devSignIn: env.ENVIRONMENT === 'development' || ...`), handler at `auth.ts:513-527`. On staging the route needs a secret passcode and only lets `@vekt.test` in. In `development` it needs nothing and accepts any address, creating the user as `emailVerified: true`.
Scenario: a deploy against the live database with `ENVIRONMENT` set to `development` (a `--var` on the command line, a copied config, a future `env` block) lets anyone POST `/api/auth/dev {email: <an owner's or head setter's address>}` and be that person. Nothing else has to be wrong. In the same family, `preview` and the console-logged `emailOtp` are on for any value that is not exactly `production` (`auth.ts:64,66`), so a typo opens them rather than closing them.
Fix: make `development` also require something a live deploy cannot have by accident, for example refuse unless `AUTH_URL` is unset or its host is `localhost`/`127.0.0.1`, or require a `DEV_SIGNIN_KEY` secret. Turn the `!== 'production'` tests into explicit allowlists. Effort S.

### sec-platform-4 (medium, defect): the live API and database also answer on workers.dev and per-version preview addresses
`apps/worker/wrangler.jsonc:37-38` (`workers_dev: true`, `preview_urls: true`). `index.html:8-11` forwards the page off workers.dev, but that is a client-side script; the API on those hosts is fully live with the production D1, KV and secrets, and `originCheck` accepts each host's own origin.
Scenario: every uploaded version keeps a `<version>-vektclimb.dailylab.workers.dev` address that runs that old code against today's data. A bug fixed on `main` stays usable through an older version's address by anyone with an account (they send their own session cookie or bearer token to that host). Version ids are written into `docs/STATUS.md:8` and commit messages. Not verified: Cloudflare has not always issued preview addresses for Workers with a Durable Object; if that still holds, only the plain workers.dev alias is exposed, which runs current code. Either way these hosts sit outside any WAF or rate rules on the vektclimb.com zone.
Fix: set `preview_urls: false`; and either `workers_dev: false`, or a first middleware that 404s `/api/*` when the host is not `vektclimb.com` (keep the native origins working: they call vektclimb.com). Effort S.

### sec-platform-5 (medium, design-choice): the app keeps the session token in plain app preferences
`apps/web/src/native/token.ts:9-21`. `@capacitor/preferences` is `UserDefaults` on iOS and `SharedPreferences` on Android: unencrypted, and on iOS included in device backups.
Scenario: someone with an unencrypted computer backup of the phone, or a restored backup on another device, gets a working bearer token for the account (a setter admin's included) until the session expires. On a jailbroken or rooted phone any process with file access can read it.
Fix: move the token to the Keychain / Android Keystore through a secure-storage plugin, with a one-time move of the existing value. It adds a native dependency and a new app build, so the owner should choose when. Effort M.

### sec-platform-6 (low, defect): no attempt limit on the staging passcode
`apps/worker/src/auth.ts:513-520`. `previewLogin` counts tries per IP (`auth.ts:474-483`); `devSignIn` does not.
Scenario: anyone can guess `STAGING_PASSCODE` on the staging site as fast as the Worker answers; a hit signs them in as any `@vekt.test` account, the setter admin included. Staging data only (no Plastic token, separate D1), which is why this is low.
Fix: reuse the `preview_login_attempts` insert-and-count before the passcode compare. Effort S.

### sec-platform-7 (low, defect): the App Review login is a fixed 6-digit code that can be guessed if left set
`apps/worker/src/auth.ts:130-135, 144`. For `REVIEW_LOGIN_EMAIL` the code never changes; the only brake is 10 sign-in tries per email per 10 minutes (`auth.ts:375`).
Scenario: 1,440 guesses a day against a million codes: about even odds within a year, sooner with luck, for as long as the two secrets stay set. The prize is the review account only. Only applies while emailed codes are on (they need the `EMAIL` binding).
Fix: keep the plan's "unset or rotate after each review" as a checklist item in `docs/testflight.md`, and add a daily cap for the review address. Effort S.

### sec-platform-8 (low, design-choice): emailed-code limits are per email only, so anyone can lock a known address out
`apps/worker/src/auth.ts:375-379, 396-408`. `sign-in-email` (10 per 10 minutes) and `send-email` (5 per 10 minutes) are keyed by the target address; only sends have an IP limit.
Scenario: once emailed codes are live, a script that posts 10 wrong codes for a head setter's address every 10 minutes keeps them from signing in by code, and 5 sends every 10 minutes puts 720 emails a day in their inbox. Latent today: emailed codes are off on live.
Fix: add a per-IP limit on sign-in tries, and count failures per (email, IP) before falling back to the per-email cap. Effort S.

### sec-platform-9 (low, defect): Apple's web sign-in can never finish
`apps/worker/src/index.ts:128` with `auth.ts:48, 364-370`. `isServedAuthRoute` allows `POST /api/auth/callback/apple`, but Apple returns to it with a cross-site form POST whose `Origin` is Apple's, and `originCheck` runs first on every `/api/*` and answers 403 `bad_origin`.
Scenario: nobody hits it today (the web shows only Google and the emailed code; the app uses Apple's native sheet). If an Apple button is ever added to the web, every sign-in ends on a JSON 403. Not verified against the library's Apple flow.
Fix: let `POST /api/auth/callback/<provider>` skip `originCheck` (the OAuth `state` is its CSRF check), or drop POST from the callback allowlist and say so in the comment. Effort S.

### sec-platform-10 (low, defect): the agent-testers "staging only" check accepts look-alike hosts
`.github/workflows/agent-testers.yml:43-46`. The `case` patterns end in `*` with no `/` or end anchor.
Scenario: a run started with `web_url` = `https://vektclimb-staging.dailylab.workers.dev.example.net` or `http://localhost.example.net` passes the check, and the agent, which can read `signin.md`, is told to type the staging passcode into whatever that site shows. Needs someone who can start the workflow, so low.
Fix: match the exact origin: `https://vektclimb-staging.dailylab.workers.dev|https://vektclimb-staging.dailylab.workers.dev/*`, and the same for the two local hosts with a port or slash. Effort S.

### sec-platform-11 (low, defect): CI hardening gaps
`.github/workflows/agent-testers.yml:101` puts `${{ matrix.persona }}` (derived from the `personas` input) straight into a shell line; `:69` installs `@anthropic-ai/claude-code` unpinned into a job that holds the Claude token and the passcode; all actions are pinned by tag, not commit; `.github/workflows/checks.yml` has no `permissions:` block.
Scenario: a persona name with shell characters runs as a command in the job that encrypts results; a bad release of an unpinned tool or action runs with the job's secrets.
Fix: pass the persona through `env:` and quote it; pin the CLI version and the actions' commits; add `permissions: contents: read` to `checks.yml`. Effort S.

### sec-platform-12 (low, defect): Android ignore rules would let a signing key or Firebase config be committed
`apps/web/android/.gitignore:57-58, 65` (`#*.jks`, `#*.keystore`, `# google-services.json` are commented out). `app/build.gradle` already looks for `google-services.json` in the app folder. Also `res/xml/file_paths.xml` shares the whole external and cache roots (`path="."`).
Scenario: the first Android release build drops a keystore or `google-services.json` next to the project and a plain `git add` commits it.
Fix: uncomment the three lines; narrow the FileProvider paths to the folders the camera and print code use. Effort S.

### sec-platform-13 (low, defect): test and prototype pages are reachable on the live site
`apps/web/public/locate.html` (a location test page, shipped as a static file) and `apps/web/src/router.tsx:351-352` (`/lab/world`, `/lab/halftone-map` are registered in production; the other lab routes are DEV-only). They are lazy chunks, so they do not weigh on the first load. Not shipped features; listed once.
Scenario: anyone who types the address gets an unpolished page on vektclimb.com; `locate.html` asks for the phone's location.
Fix: move `locate.html` out of `public/`; put the two lab routes behind `import.meta.env.DEV` like their neighbours. Effort S.

### sec-platform-14 (low, defect): `https://localhost` is a trusted origin on the web too
`apps/worker/src/auth.ts:24, 172, 367`. The Android app's origin is in Better Auth's `trustedOrigins` and in `originCheck` for every client.
Scenario: a `callbackURL` of `https://localhost/...` is accepted on the website's sign-in calls, and a page served on a person's own machine at `https://localhost` passes the origin check (without their cookies, because of SameSite). No direct exploit found; it widens the trusted set for no need on the web.
Fix: nothing urgent. If tightened: accept the native origins only on requests that carry a bearer token and no cookie. Effort S.

### sec-platform-15 (low, defect): an unused, unlimited magic-link route goes live with email
`apps/worker/src/auth.ts:38-39, 207-221`. The magic-link plugin and its two routes turn on under the same condition as emailed codes (`EMAIL` and `EMAIL_FROM`), but the web app never calls them, and `OTP_PATHS` (`auth.ts:376-379`) has no limit for `/api/auth/sign-in/magic-link`.
Scenario: the day the email binding is added, anyone can POST that route in a loop and send sign-in emails to any address with no D1 limit (only whatever the library limits in memory per isolate; not verified). Latent today.
Fix: remove the plugin and the two allowlist entries, or add the route to `OTP_PATHS` with the send limits. Effort S.

## Noted, not findings
- `tools/agent-testers/setup.sh` writes the results private key under the home folder, outside the repo. Fine.
- Per-route cache headers on private GETs were not spot-checked route by route (most route files set `no-store`; Cloudflare does not cache Worker responses by default).
- No findings were dropped.

- `otpRateLimit` reads the email from a JSON body only (`auth.ts:390`). If Better Auth also accepts a form-encoded body, the two per-email limits could be skipped. Not verified; worth one test.
- The native sign-in nonce is made in the app and sent next to the ID token (`native/social.ts:47-69`), so the server cannot tell a replayed token from a fresh one. That is how the library's ID-token sign-in works; the audience check is what matters and it is set (`auth.ts:182, 192`).
- A push subscription or APNs token "belongs to whoever registered it last" (`routes/push.ts:107-113, 138`). Documented intent; the endpoint and token are unguessable.
- `aps-environment` is `development` in `App.entitlements`; Xcode re-signs it for TestFlight and the App Store.
- `docs/ship-checklist-2026-11-28.md:26` says `PREVIEW_LOGIN_KEY` is set on live. The code ignores it while `ENVIRONMENT` is `production`, but it is a standing secret that only matters if finding 3's family ever fires: remove it.
- `index.html:81` loads Google Fonts from a third party on the web (the native build bundles the font). A privacy note, and it shapes the CSP in finding 1.
- Deleted accounts: `requireStaff` does not look at `players.deleted_at`, so a setter who deletes their climber account keeps setter access until the 30-day purge removes the user row. Probably intended (restore window); flagging for the setter reader.
- `TestSignIn.tsx` keeps the staging passcode in `localStorage` on the tester's device. Staging only, by design.
