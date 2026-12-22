# App-store and production readiness (audit 2026-12-21)

Reader: native-ready. Read-only pass over `main` at `9833906f`. Nothing was run: no build, no tests, no device, no network. Every claim below comes from reading files; anything that needs a phone, the live site or App Store Connect is marked "not verified".

## What I read

- Capacitor: `apps/web/capacitor.config.ts`, `apps/web/package.json` (build:ios, build:android, android:local, ios:local), `apps/web/vite.config.ts` (the `ios`/`android` modes and `nativeHtml`), `apps/web/.env.ios` (key names only; it holds the public Google iOS client ID).
- `apps/web/src/native/`: `platform.ts`, `shim.ts`, `token.ts`, `push.ts`, `social.ts`, `geo.ts`, `feel.ts`, `backButton.ts`, `print.ts`. Also `main.tsx`, `router.tsx` (root, gates, lab routes), `mapfirst/registry.ts`, `session.ts`, `push/usePush.ts`, `setter/live/PushSettings.tsx`, `settings/AccountPages.tsx`, `settings/PrivacyPages.tsx`, `settings/ImportRows.tsx`, `mapfirst/sheets/SettingsSheet.tsx`, `screens/DeleteAccount.tsx`, `legal/copy.ts`, `screens/Map.tsx` (offline branches only), `spray/holdDetector.ts`.
- iOS: `Info.plist`, `App.entitlements`, `PrivacyInfo.xcprivacy`, `AppDelegate.swift`, `SceneDelegate.swift`, `App.swift`, `CapacitorView.swift`, `CapApp-SPM/Package.swift`, build settings in `project.pbxproj`, the Watch target's `Info.plist` and entitlements.
- Android: `AndroidManifest.xml`, `app/build.gradle`, `build.gradle`, `variables.gradle`, `capacitor.build.gradle`, `MainActivity.java`, `strings.xml`, `proguard-rules.pro`, `.gitignore`, `README.md`.
- Web shell: `index.html`, `public/manifest.webmanifest`, `public/sw.js`, the icon files, `public/locate.html`.
- Worker: `wrangler.jsonc`, `wrangler.staging.jsonc`, `src/index.ts`, `src/auth.ts`, `src/apple.ts`, `src/purge.ts`, `src/push/apns.ts`, `src/push/sweep.ts` (first 120 lines), `src/routes/push.ts`, `src/routes/privacy.ts`, `src/routes/checkin.ts`, `src/routes/export.ts` (queries), `src/routes/me.ts` (GET), `src/routes/log.ts` (the position), `src/setter/notify.ts`, `src/setter/notices.ts` (push routes), table list from `migrations/*.sql`.
- Scripts and CI: root `package.json`, `apps/worker/package.json`, `tools/staging/deploy.sh`, `tools/fetch-hold-model.mjs` (head), `.github/workflows/checks.yml`, `agent-testers.yml` (head).
- Docs: `docs/STATUS.md` (store, push and sign-in rows), `docs/testflight.md`, `docs/owner-setup/android-sign-in-and-push.md`.

Not read: `VektHealthPlugin.swift`, `VektPrintPlugin.*`, the Watch app's Swift, the push sweep past line 120, `push/webpush.ts`, `push/compose.ts`, the onboarding screen beyond its provider list, the E2E specs.

## How the pieces fit (map)

**The app.** One Vite bundle. `npm run build:ios` / `build:android` build it in mode `ios`/`android` (bundled fonts, web-only head scripts stripped) and `cap sync` copies `dist/` into the native project. No `server.url`: the app is fully bundled. The WebView origin is `capacitor://localhost` (iOS) or `https://localhost` (Android).

**API calls.** `native/shim.ts` replaces `window.fetch` and `window.WebSocket`: any `/api/...` call goes to `https://vektclimb.com` with `Authorization: Bearer <token>` and no cookies. The token comes from the `set-auth-token` response header and is kept in Capacitor Preferences (`native/token.ts`). The worker allows those two origins for CORS and CSRF (`auth.ts` `NATIVE_ORIGINS`).

**Sign-in.** iOS: native Apple sheet and native Google sheet through `@capgo/capacitor-social-login`, each posting an ID token to Better Auth; emailed 6-digit code where the server has it on. Google only shows next to Apple (App Review 4.8). Web: Google redirect, emailed code. The server decides what is on from which secrets exist (`auth.ts` `enabled`). Per STATUS, live is `google: true, apple: false, emailOtp: false`.

**Push.** Web: service worker `sw.js` (push and click only, no caching), VAPID, `/api/push/subscribe`. iOS: `native/push.ts` asks iOS, registers with APNs, posts the device token to `/api/push/native`; `AppDelegate.swift` forwards the token; `push/apns.ts` sends with an ES256 provider token; the cron's `pushSweep` turns inbox items into pushes. A tap carries `url` and `installNativePushTaps` pushes it on the router. Setters have their own list (`setter_push_subs`) and their own client code (`setter/live/PushSettings.tsx`).

**Location.** `navigator.geolocation` is swapped for the native plugin so iOS asks once. It is read at check-in and at every log (`log/useLogQueue.tsx:69`).

**Deletion and export.** `POST /api/me/delete` marks `players.deleted_at`, signs out everywhere, revokes Apple tokens (best effort). `purge.ts` removes every row 30 days later from the 10-minute cron. `GET /api/me/export` returns a JSON file; in the app the buttons open `https://vektclimb.com/settings` in the in-app browser instead.

**Deploy.** `npm run deploy` at the repo root: fetch the hold model, build the web app with the two flags, `wrangler deploy`. Migrations are a separate command. Staging has its own script, worker and D1. CI on pull requests: typecheck, unit tests, four E2E specs at phone width.

**Deep links.** None. No Associated Domains entitlement, no `apple-app-site-association`, no Android intent filter, no `appUrlOpen` listener. The only URL scheme is Google's sign-in callback.

**Errors.** No error boundary of the app's own (only `Catch3d` around the 3D helix), no `errorComponent` on the router, no `unhandledrejection` handler, no crash or error reporting, no `app.onError` in the worker, no `observability` block in `wrangler.jsonc`. `index.html` reloads once or twice when a script or stylesheet under `/assets/` fails to load.

## What is in good shape

- The bundle is local and the comment forbids `server.url`; cleartext is only on for `android:local`.
- Sign-in tokens: nonce on both native sheets, Apple code exchange checks the `sub` before storing the refresh token, Better Auth's unused routes are 404.
- Push tap targets are limited to in-app paths (`/^\/(?![/\\])/`), in both the app and the service worker.
- APNs: provider token cached 50 minutes, dead tokens dropped on 410 / BadDeviceToken, token never logged.
- Sign-out unregisters the device from APNs before posting the release, so a failed post cannot leave the last player's pushes arriving.
- Account deletion exists in the app (Settings, Delete account), is reversible for 30 days, and the purge is thorough for climber data (reports, holds, crews, spray, Better Auth rows).
- Health data stays on the phone; the policy has a section for it; both Health usage strings are there.
- `ITSAppUsesNonExemptEncryption` is set, the privacy manifest exists, the app is iPhone-only and portrait-only.
- No secrets found in tracked files. The two `BEGIN PRIVATE KEY` hits are in worker tests that generate a throwaway key at run time.

## Findings

Severity and kind as defined in the brief. "Not verified" means it needs a device, the live site or an account I could not touch.

### native-ready-1 (high, defect): the privacy policy never mentions location, but every send stores the phone's position
`apps/web/src/legal/copy.ts:15-24` lists what VEKT stores; the word "location" appears nowhere in the file. `apps/worker/src/routes/log.ts:334-372` writes `geo_json` (latitude, longitude, accuracy) on each ascent row, kept until the account is purged, and the export returns it (`routes/export.ts:29`). Check-in drops the position, logging does not. The iOS purpose string (`Info.plist`, both location keys) says location is used "when you check in", but it is read on every log (`log/useLogQueue.tsx:69`). The privacy manifest does declare precise location, so the store label and the policy disagree. Apple 5.1.1 wants the policy to name what is collected.
Fix: add location to "What VEKT stores" and "Why" (what, when, how long), bump `TERMS_VERSION`, and reword the purpose string to cover logging. Or stop storing coordinates: keep only `geo_status`. The second is the smaller privacy footprint and is an owner call.

### native-ready-2 (high, defect): a setter cannot turn setter push off in the iPhone app
`apps/web/src/setter/live/PushSettings.tsx:94-97`: in the app `here` is `'native'`, so Turn off posts `{}`. `apps/worker/src/setter/notices.ts:100-106` deletes only when the body has an `endpoint` or a `token`, so nothing is deleted, `devices` stays above zero, and line 75 keeps the button reading "Turn off on this device". Notices keep arriving. The client never keeps the APNs token it registered (`turnOnNative`, lines 37-48), so it has nothing to send.
Fix: keep the token (as `native/push.ts` does under `vekt.nativePushToken`) and send it on turn-off. Not verified on a phone; needs APNs secrets on the server to show at all.

### native-ready-3 (high, defect): an account without a climber profile cannot be deleted
Signing in with Apple or Google creates a `user` row (email, name) at once; the `players` row appears only when the name and birth year are saved (`routes/me.ts:157`). `POST /api/me/delete` uses `requirePlayer` (`routes/privacy.ts:39-40`), which answers 403 `profile_incomplete`. The settings sheet shows no Delete row in that state (`mapfirst/sheets/SettingsSheet.tsx:145-156`: only "Finish your profile", the setter row and Sign out), and `screens/DeleteAccount.tsx:21` says "Sign in to delete your account". The purge is keyed on `players.deleted_at`, so these `user`, `account` and `session` rows are never removed. The code comment says staff are often in this state. Apple 5.1.1(v): an app that creates accounts must let the user delete them in the app.
Fix: let `/api/me/delete` accept `requireUser`; with no `players` row, delete the Better Auth rows straight away (and revoke Apple). Show the Delete row for any signed-in account.

### native-ready-4 (high, defect): nothing records an error, on the phone or on the server
Server: `apps/worker/wrangler.jsonc` has no `observability` block, so every `console.error` (cron failures, APNs refusals, a failed Apple revoke, a failed purge) is visible only while someone is tailing. `src/index.ts` has no `app.onError`, so an uncaught route error is a bare 500 with nothing kept. Client: no `unhandledrejection` or `error` handler in `apps/web/src/main.tsx`, no reporting anywhere. A bad deploy is noticed when a climber says so.
Fix: add `"observability": { "enabled": true }` to `wrangler.jsonc` (Workers Logs, free tier covers this volume) and an `app.onError` that logs the route and returns `{error:'server_error'}`. For the client, the cheapest thing that works is a small `POST /api/client-error` (message, stack, route, build) written to the same logs, rate limited. Whether to add a third-party crash tool is an owner call (no-paid-services rule).

### native-ready-5 (high, design-choice): a render error replaces the whole app with the router's stock "Something went wrong!" page
`apps/web/src/router.tsx:243` and `:365` set no `errorComponent` or `defaultErrorComponent`. The map-first shell draws the map and every sheet inside the root route, so any throw (a response that fails its zod parse, a WebGL failure, a sheet chunk that did not load) lands in TanStack's default: unstyled text and a "Show Error" button that prints the raw message. There is no retry or reload. In the iPhone app there is no reload gesture and edge-swipe back is off (`CapacitorView.swift`), so the climber has to force-quit.
One concrete path on the web: `mapfirst/registry.ts:25` wraps each sheet in `React.lazy`, which keeps a failed import forever. A phone that was offline when the idle preload ran, then taps You, throws into that page. `index.html`'s stale-asset reload only listens for `<script>`/`<link>` tag errors, and the router's own reload only covers `lazyRouteComponent`, so sheets are covered by neither.
Fix: a house-styled error page on the root route with one "Reload" button (and the error posted to the log from finding 4); a small boundary inside the sheet host so a broken sheet closes instead of taking the map with it; retry the import in `registry.ts` rather than caching the failure. The look of that page is the owner's call.

### native-ready-6 (high, known): the TestFlight app cannot sign in against live, and the App Review login does not exist yet
STATUS says live reports `apple: false, emailOtp: false`. `native/social.ts:13-20` shows Google only next to Apple, so with Apple off the app shows "Sign-in isn't open yet" (`screens/Onboarding.tsx:484`). The review login is the emailed-code plugin (`auth.ts:127-155`), which is only mounted when `EMAIL` and `EMAIL_FROM` exist (`auth.ts:66`); `wrangler.jsonc` has no `send_email` binding. So there is no demo login for Beta App Review until email sending is on. Listed once because the owner already tracks it (`docs/testflight.md` §1); not verified against the live site.
Fix: owner steps B4 and B5 in `docs/testflight.md`. If email sending stays on hold, the review login needs another route (for example a review-only code path that does not depend on the email plugin).

### native-ready-7 (medium, defect): `npm run deploy` ships whatever is checked out, with no check before or after
Root `package.json:16`: build, then `wrangler deploy`. It does not check that the branch is `main`, that it matches `origin/main`, that the tree is clean, or that the remote D1 has every migration the code needs (migrations are a separate command, `db:migrate:remote`). Nothing runs after it. CLAUDE.md states the rule ("deploys only ever come from an up-to-date main") but the script does not enforce it. There is no written rollback step; the real one is `wrangler rollback` (or the dashboard), which restores code and assets but never the database.
Fix: a `tools/deploy.sh` like `tools/staging/deploy.sh`: refuse unless on a clean `main` equal to `origin/main`, list unapplied remote migrations and stop if any, deploy, then fetch `/api/health` and print the version id and the rollback command. Add a short "Roll back" section to CLAUDE.md.

### native-ready-8 (medium, defect): `/api/health` cannot tell a good deploy from a bad one
`apps/worker/src/index.ts:130` returns `{ ok: true, version: '0.0.1' }` from `package.json`, which never changes, and touches neither D1 nor KV. It answers 200 when the database is unreachable or a migration is missing, and it cannot say which commit is live.
Fix: `SELECT 1` on D1 (503 on failure) and return the commit, passed at deploy time (`wrangler deploy --var GIT_SHA:$(git rev-parse --short HEAD)`), plus the name of the newest applied migration.

### native-ready-9 (medium, defect): the iOS release settings live only on one laptop branch
`project.pbxproj` on `main` has `CURRENT_PROJECT_VERSION = 1` and no `DEVELOPMENT_TEAM`. Build 11 and the team ID exist only on the local branch `claude/ios-testflight` (no remote copy; it is `main` plus one "ios: build N" commit per upload). An archive from `main` would be build 1, which App Store Connect rejects, and unsigned. If the laptop is lost the counter and signing setup go with it.
Fix: merge the team ID into `main` (it is not secret) and take the build number out of the file: set it at archive time from a counter (`agvtool new-version -all N` in a small `tools/ios-archive.sh`, or `xcodebuild CURRENT_PROJECT_VERSION=N`), for the App and Watch targets together. Push the branch meanwhile.

### native-ready-10 (medium, defect): no build or version is visible anywhere
`MARKETING_VERSION` 1.0, Android `versionName "1.0"`, npm `0.0.1`, and none of them is shown in Settings or sent with requests. The web bundle inside a TestFlight build is whatever `main` was at archive time, and the worker deploys separately, so a tester's report cannot be tied to a commit.
Fix: inject `VITE_BUILD` (short SHA and, for native, the build number) at build time; show it as a muted line under About and legal; send it as an `x-vekt-build` header from `native/shim.ts`. The Settings line is a small visible change.

### native-ready-11 (medium, defect): setter push is not released at sign-out or account deletion
`apps/web/src/native/push.ts:99-101`: `releaseNativePush` returns at once unless the climber token is saved, so a setter who only turned on setter push keeps the device registered with APNs after Sign out, and the `setter_push_subs` row stays on their account. The next person to use that phone gets the setter's notices. On the server, `purge.ts` (table list at `:19`) never removes `setter_push_subs`, `setter_push_prefs` or `setter_staff.user_id`, and `setter/notify.ts:84-86` sends without checking the account is deleted.
Fix: release the setter token at sign-out too; add the two tables to the purge and null `setter_staff.user_id`; skip deleted accounts in `pushNotices`.

### native-ready-12 (medium, defect): file links break inside the app
`apps/web/src/native/feel.ts:15` leaves any `<a download>` to the WebView. In the app those are local addresses: "Download the template" (`settings/ImportRows.tsx:93`, on Settings, Your data) navigates the WebView to a raw CSV, and "New set recap" (`map/WallSheet.tsx:994-996`) and the setter CSV links (`setter/ReportsScreen.tsx:150`) go to `capacitor://localhost/api/...`, which is not the server. With edge-swipe back off there is no way back but force-quit. Not verified on a phone: WKWebView may hand some of these to its download handler instead.
Fix: in `externalHref`, send download links to the in-app browser at `API_BASE + path` when native (as `/api/` links already are), or hide them in the app as the export rows do.

### native-ready-13 (medium, design-choice): the data export cannot be reached by an Apple-only account
In the app both export rows open `https://vektclimb.com/settings` in the in-app browser (`settings/PrivacyPages.tsx:150,155`, `settings/AccountPages.tsx:173`), which shares no session with the app, so the climber signs in again. The website has no Apple button, and with Hide My Email there is no address to use for another method, so that account can never download its data. "Export first" on the delete page has the same dead end.
Fix options: write the JSON to a file and open the iOS share sheet from the app (needs a share or filesystem plugin), or mail it, or add Apple sign-in on the web. Owner's call.

### native-ready-14 (medium, defect): the policy leaves out several other things the code keeps or sends
`apps/web/src/legal/copy.ts`: no mention of Sign in with Apple under "Who else handles it" (`:43-50` names Google only); push is described as "the address your browser gives us" though the app stores an APNs device token; height and reach (`players.height_cm`, `reach_cm`), comments, lists, spray problems, the camera and microphone (setter photos and video) and imported logbooks are not listed. The website loads its font from Google Fonts for every visitor (`apps/web/index.html:79-81`), which sends their IP address to Google; the policy says only Cloudflare and the sign-in providers handle data. The policy also says the export is "everything VEKT stores about you" (`:70`) while `routes/export.ts` leaves out email, sessions, blocks, crew membership, tiers and the Kaya link by design.
Fix: one policy pass alongside finding 1 (one `TERMS_VERSION` bump for both); serve the font from the bundle on the web too (the native build already does, `native/fonts.ts`); either add the missing tables to the export or say "your play and settings".

### native-ready-15 (medium, defect): the sign-in token is kept in plain app preferences
`apps/web/src/native/token.ts:21` stores the bearer token with `@capacitor/preferences`, which is `UserDefaults` on iOS and `SharedPreferences` on Android: readable in an unencrypted device backup and on a jailbroken or rooted phone. The token is a full session.
Fix: keep it in the Keychain / Keystore (a secure-storage plugin, or a ten-line native plugin next to `VektHealthPlugin`), and move an existing value over on first launch.

### native-ready-16 (medium, design-choice): links never open the app
No Associated Domains in `App.entitlements`, no `/.well-known/apple-app-site-association` or `assetlinks.json` under `apps/web/public`, no intent filter in `AndroidManifest.xml`, no `appUrlOpen` listener in `apps/web/src/native`. A vektclimb.com link (a climb, a profile, a printed tag) always opens the browser, signed out, even with the app installed.
Fix: serve the two well-known files from the worker, add `applinks:vektclimb.com` and the Android intent filter, and route `appUrlOpen` through the same path check the push taps use. Needs the Team ID and, for Android, the signing fingerprint.

### native-ready-17 (medium, design-choice): the map-first app says nothing when the connection drops
`apps/web/src/screens/Map.tsx:603-604`: "Map-first has no offline notice yet". With the map loaded, a lost connection leaves it looking current. On a cold start offline the app shows the bundled floor and a retry, which is fine. On the web there is nothing at all offline: `public/sw.js` has no fetch handler by design, so a Home Screen install opens to the browser's error page.
Fix: a small glass pill ("Offline, showing the map from 3:42") in the map-first HUD; for the web, cache the shell in the service worker. Both are visible changes.

### native-ready-18 (medium, defect): the hold-shape model is not in the app builds
Only the root `deploy` script runs `tools/fetch-hold-model.mjs` (`package.json:16`); `build:ios` and `build:android` (`apps/web/package.json:12-13`) do not, and the folder is git-ignored. The app loads the model from its own origin (`spray/holdDetector.ts:89`), so "tap a hold to get its shape" works in the app only if that worktree happened to deploy first; otherwise it silently finds nothing. When it is present, it adds the model and runtime to the app's size.
Fix: decide which: run `npm run hold-model` inside `build:ios`/`build:android`, or load it from `API_BASE` in the app. Not verified that module workers load from `capacitor://` at all.

### native-ready-19 (medium, design-choice): preview and staging builds are not what ships, and previews run on live data
`package.json:15` (`deploy:preview`) builds without `VITE_MAPFIRST_DEFAULT` and `VITE_BELT`, and `tools/staging/deploy.sh:41` sets only the first, so neither shows the app climbers get. `wrangler versions upload` with `preview_urls: true` (`wrangler.jsonc:38`) serves the uploaded code on a public preview address bound to the production D1, KV and secrets.
Fix: one shared list of build flags used by all three scripts; turn preview URLs off (staging exists for this) or accept the risk knowingly.

### native-ready-20 (medium, defect): Android has no way to sign in and no push (not shipped)
`native/social.ts:13-20` shows Apple first and Google only beside it; the plugin is initialised with an iOS client ID only (`:38`), and `docs/owner-setup/android-sign-in-and-push.md` is parked. `native/push.ts:10` reports push unavailable off iOS, the server accepts only `platform: 'ios'` (`routes/push.ts:27`), there is no FCM sender and no `google-services.json`. The setter push sheet has no platform guard (`setter/live/PushSettings.tsx:37-48`): on Android it would call `register()` with no Firebase app. With emailed codes off, an Android build cannot sign in at all.
Fix: the parked owner steps, then: web client ID on Android in `social.ts`, an FCM sender beside `apns.ts`, `platform: 'android'` in the schema and tables, and the Android guard in `PushSettings.tsx`.

### native-ready-21 (medium, defect): the Android project is not set up for a store build (not shipped)
- `android/app/build.gradle:13-17`: `defaultConfig` sets no `targetSdkVersion`; `variables.gradle` defines 37 but nothing reads it, so the target falls back to the minimum (26) and Play will refuse the upload.
- `:16-17`: `versionCode 1`, `versionName "1.0"`, with no way to bump them.
- No `signingConfigs` for release; `android/.gitignore` has the keystore lines commented out, so a keystore dropped there would be committed.
- `AndroidManifest.xml:40`: only `INTERNET`. No location permissions (the geolocation plugin declares none), no `POST_NOTIFICATIONS`, no camera, so check-in and the setter camera cannot work.
- `:27` `minifyEnabled true` with an empty `proguard-rules.pro`: not verified that the hand-registered `VektPrintPlugin` survives shrinking.
- No Play listing work: data safety form, in-app and web account deletion link (Play requires a web URL for deletion), screenshots.
Fix: add the target line, permissions, a signing config read from a git-ignored properties file, and a `versionCode` from the same counter as iOS; then a release build on a real phone.

### native-ready-22 (low, defect): the store privacy label is thinner than the data
`PrivacyInfo.xcprivacy` declares email, name, user ID, precise location and other user content. It leaves out fitness data (climbing logs and sessions are exercise data), body measurements (height and reach), photos or videos (setter media, and beta clips once R2 is on) and the device push token. The App Store Connect answers in `docs/testflight.md` §3 match the file, so they are thin too.
Fix: add the missing types to the manifest and the App Privacy answers in the same pass as findings 1 and 14.

### native-ready-23 (low, defect): Apple token revocation depends on a best-effort step with no trace
`native/social.ts:61` posts the authorization code after sign-in and swallows any failure; `auth.ts` `appleCode` logs and returns 204 when the exchange fails. If it failed, `routes/privacy.ts:53-70` finds no refresh token at deletion and revokes nothing, and (finding 4) the log line is not kept. Apple asks for revocation on deletion.
Fix: keep the logs (finding 4) and retry the code post once on the next app start while the code is still valid (five minutes), or surface a count in `/admin/reports`.

### native-ready-24 (low, defect): prototypes and a test page ship in production
`apps/web/src/router.tsx:351-352`: `/lab/world` and `/lab/halftone-map` have no `import.meta.env.DEV` gate, unlike the three routes around them, so they open on vektclimb.com and in the app. The checked-out `dist/assets` also holds `DnaSpike` and `MasteryProto` chunks, so the dev gate on those routes is not removing their code. They are separate lazy chunks (first load is not affected) but they are in the app bundle. `apps/web/public/locate.html` (a location test page) is served at `/locate.html`. Not shipped work; listed once.
Fix: put the two lab routes behind the same DEV gate and move the lazy imports inside it; delete or move `locate.html`.

### native-ready-25 (low, defect): CI never builds the app
`.github/workflows/checks.yml` runs typecheck, unit tests and four E2E specs against the dev server. It never runs `vite build`, the `ios`/`android` modes, or `wrangler deploy --dry-run`, so a change that breaks the production or native bundle (for example the comment-anchored regexes in `vite.config.ts:11-15` no longer matching `index.html`) is found at archive time.
Fix: add `npm run build` and `vite build --mode ios` (no `cap sync`) to the checks job.

## Not shipped (listed once)
`apps/web/src/lab`, `/mastery-proto`, `/dna-spike`, `docs/prototypes`. See native-ready-24 for the two lab routes that are reachable and the chunks that reach the bundle.

## What is missing to ship Android (summary)
Owner: Google Cloud Android client (debug, release and Play signing fingerprints), a Firebase project and `google-services.json`, an FCM service account as a worker secret, a release keystore, a Play Console account and listing (data safety, deletion URL, content rating).
Code: findings 20 and 21, plus deep links (16), Keystore token storage (15), and a first run on a real phone: back button over open sheets, keyboard resize, safe areas with edge-to-edge on, haptics, the print plugin.

## Could not verify
- Whether APNs delivery works from the worker (STATUS: never proven on a phone), and which secrets are set on the live worker.
- Anything in App Store Connect: capabilities on the App ID, the privacy answers, whether Apple's ITMS-90683 warning is gone.
- Real-device behaviour: download links, Google sign-in end to end, the setter camera, the Watch app.
- Android: nothing was built; the shrinking and permission points are from reading the Gradle and manifest files.

## Dropped
Nothing above the cap. Smaller notes folded into findings: `turnOnNative` never removes its two listeners (`PushSettings.tsx:42-43`); the web manifest has no `id`/`scope`; `aps-environment` is `development` in the repo (Xcode switches it on export, so not a finding); the always-location purpose string exists only to quiet Apple's warning.
