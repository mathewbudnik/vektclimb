# VEKT iOS App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** VEKT runs as a Capacitor 9 iOS app that bundles the web build, signs in with bearer tokens, has native push wiring and passes the App Review checklist.

**Architecture:** `apps/web/capacitor.config.ts` + `apps/web/ios/` (SPM). One shim (`apps/web/src/native/shim.ts`) imported first in `main.tsx` rewrites `/api` fetches and the live WebSocket to the API base and carries the bearer token. The worker gains CORS for `capacitor://localhost`, Better Auth `bearer()`, `emailOTP`, Apple, and APNs sending behind secrets.

**Tech Stack:** Capacitor 9.1 (`@capacitor/core|cli|ios`, `preferences`, `push-notifications`, `status-bar`, `keyboard`, `haptics`, `browser`, `splash-screen`), `@capgo/capacitor-social-login` 9, Better Auth 1.7.27, Hono, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-ios-app-store-design.md`

## Global Constraints

- **Native origin:** `capacitor://localhost`. **Bundle ID:** `com.vektclimb.app`. **Display name:** `VEKT`.
- **API base:** `https://vektclimb.com`. Override with `VITE_API_BASE` at build time (local: `http://localhost:8787`).
- **Token header** in responses is `set-auth-token`. The token is stored under the Preferences key `vekt.authToken`.
- **Bundle size:** web code must not import Capacitor plugins statically outside `src/native/`. `@capacitor/core` (small) may be static.
- **Files owned by other sessions:** don't edit `styles/tokens.css`, `design/*`, `log/*`, worker log routes, `screens/Profile.tsx`, `profile/*`, `sessions/*`.
- **Secrets:** none in the repo. New secrets are optional `Env` fields. A feature is off while its secret is unset.
- **Migrations:** only 0028, applied locally only.
- **Commits:** end every commit with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **An expired or revoked token in the app:** `/api/me` returns 401, so the app shows signed-out and does not loop. The shim test `drops token on 401 from /api/me` covers this (Task 2).
2. **Absolute URLs, non-`/api` paths and assets:** the shim never rewrites these. Test `leaves non-api urls alone` (Task 2).
3. **A web browser on vektclimb.com:** the cookie flow, CORS and the origin check are unchanged. Test `same-origin web request has no CORS headers and still passes originCheck` (Task 1).
4. **A foreign origin sending a bearer token:** it gets no CORS allowance. Test `other origins get no allow-origin` (Task 1).
5. **The review login code when the secrets are unset:** the fixed code must not work. Test `review code ignored when REVIEW_LOGIN_* unset` (Task 3).

---

### Task 1: Worker serves the native app (CORS, origin, bearer)

**Files:** Modify `apps/worker/src/auth.ts`, `apps/worker/src/index.ts`. Test `apps/worker/test/native-auth.test.ts`. Use the existing tests' app/DB harness; look at `test/auth*.test.ts` for how a test env is built.

**Produces:**
- `NATIVE_ORIGIN = 'capacitor://localhost'`, exported from `auth.ts`.
- A CORS middleware on `/api/*`.
- `bearer()` in plugins.
- `trustedOrigins: [url, NATIVE_ORIGIN]`.
- `originCheck` accepts `NATIVE_ORIGIN`.
- `previewLogin` copies `set-auth-token` onto its response.

- [ ] **Tests:**
  - `OPTIONS /api/log` with Origin `capacitor://localhost` → 204, with `access-control-allow-origin: capacitor://localhost`, allow-headers including `authorization`, and expose-headers including `set-auth-token`.
  - `other origins get no allow-origin`.
  - `same-origin web request has no CORS headers and still passes originCheck`.
  - A `POST` with Origin `capacitor://localhost` passes `originCheck`.
  - Preview login, then `GET /api/me` with only `Authorization: Bearer <set-auth-token>` → 200.
- [ ] Run `npm test -w apps/worker -- native-auth`. It should fail.
- [ ] Implement. Then `npm test -w apps/worker` and `npm run typecheck -w apps/worker` should pass.
- [ ] Commit `feat(worker): serve the iOS app: CORS, bearer tokens, native origin`.

### Task 2: Native shim in the web app

**Files:**
- Create `apps/web/src/native/platform.ts`: `isNative(): boolean`, `API_BASE: string`.
- Create `apps/web/src/native/token.ts`: `getToken(): string | null` (sync, from memory), `loadToken(): Promise<void>`, `setToken(t: string | null): Promise<void>`, backed by `@capacitor/preferences` via dynamic import.
- Create `apps/web/src/native/shim.ts`: `installShim(opts: { fetch: typeof fetch; WebSocket: typeof WebSocket; base: string; token: TokenStore }): { fetch; WebSocket }`, pure for tests, and `installNativeShim(): Promise<void>`.
- Modify `apps/web/src/main.tsx`: `await installNativeShim()` before render, only when `isNative()`.
- Test `apps/web/src/native/shim.test.ts`.

**Produces:** the native app's `fetch('/api/x')` goes to `${API_BASE}/api/x`. The `WebSocket` rewrite turns `ws(s)://<location.host>/api/...` into `${wss base}/api/...`. `navigator.permissions.query({name:'geolocation'})` falls back to `{state:'prompt'}` when it throws.

- [ ] **Tests (vitest, with fake fetch and WebSocket):**
  - Rewrites `/api/me` → `https://vektclimb.com/api/me` with `credentials:'omit'` and the `Authorization` header when a token is set.
  - Stores `set-auth-token` from a response.
  - `drops token on 401 from /api/me`.
  - Clears the token after `POST /api/auth/sign-out`.
  - `leaves non-api urls alone` (absolute https URL, `/assets/x.js`).
  - Accepts a `Request` object input.
  - The WebSocket URL rewrite (`ws://localhost/api/gyms/sst/live` → `wss://vektclimb.com/api/gyms/sst/live`, and `http://localhost:8787` → `ws://localhost:8787`).
- [ ] Fail, implement, pass. Then `npm run typecheck -w apps/web`.
- [ ] Commit `feat(web): native shim sends /api calls to the API with a bearer token`.

### Task 3: Sign-in methods on the worker (email code, review login, Apple, Google iOS)

**Files:**
- Modify `apps/worker/src/auth.ts`, `apps/worker/src/index.ts` (`Env`), `packages/shared` (`ProvidersSchema`) and `apps/worker/.dev.vars.example`.
- Test `apps/worker/test/sign-in-methods.test.ts`.

**Produces:**
- `enabled(env)` returns `{ google, magicLink, preview, apple, emailOtp }`.
  - `apple` is on when `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` and `APPLE_APP_BUNDLE_ID` are all set.
  - `emailOtp` is on when `EMAIL` and `EMAIL_FROM` are set, or when `ENVIRONMENT !== 'production'` (dev: the code is logged to the console).
- `ROUTES` adds:
  - `/email-otp/send-verification-otp` POST
  - `/sign-in/email-otp` POST
- `emailOTP` options:
  - `otpLength: 6`, `expiresIn: 600`, `disableSignUp: false`.
  - `sendVerificationOTP` emails "Your VEKT code is 123456. It expires in 10 minutes."
  - `generateOTP({email})` returns `REVIEW_LOGIN_CODE` when the email equals `REVIEW_LOGIN_EMAIL` (case-insensitive) and both are set. In that case nothing is sent.
- Apple social provider:
  - `clientSecret` is an ES256 JWT built with WebCrypto from the key (`appleClientSecret(env, now)` in `apps/worker/src/apple.ts`, valid 1 h, cached per isolate).
  - `audience: [APPLE_CLIENT_ID, APPLE_APP_BUNDLE_ID]`.
- Google `clientId: GOOGLE_IOS_CLIENT_ID ? [GOOGLE_CLIENT_ID, GOOGLE_IOS_CLIENT_ID] : GOOGLE_CLIENT_ID`.
- `apps/worker/src/apple.ts` also exports:
  - `exchangeAppleCode(env, code): Promise<string | null>` (refresh token).
  - `revokeApple(env, refreshToken): Promise<void>`.
- `POST /api/auth/apple/code {code}` (requireUser) stores the refresh token in `account.refreshToken` for the `apple` provider row.
- The delete-account route calls `revokeApple` when an Apple account with a refresh token exists. It is best effort and is logged on failure.

- [ ] **Tests:**
  - Providers report `emailOtp: true` in a test env, and `apple: false` without the secrets.
  - Full code sign-in: send → read the code from the captured `EMAIL.send` → sign in → `set-auth-token` present → `/api/me` 401 → profile flow unaffected.
  - Review login works with the fixed code and sends no email.
  - `review code ignored when REVIEW_LOGIN_* unset`.
  - Other email-OTP routes (`/email-otp/verify-email`) return 404.
  - `appleClientSecret` produces a JWT whose header is `{alg:'ES256', kid}` and whose claims are `iss=team`, `aud=https://appleid.apple.com` and `sub=client`. Generate a P-256 test key in the test.
  - `revokeApple` POSTs form fields `client_id`, `client_secret`, `token`, `token_type_hint=refresh_token` to `https://appleid.apple.com/auth/revoke` (stubbed fetch).
- [ ] Fail, implement, pass. Run the worker tests and the typecheck for all workspaces.
- [ ] Commit `feat(worker): emailed code, review login, Sign in with Apple, Google iOS client`.

### Task 4: Sign-in screen in the app

**Files:**
- Modify `apps/web/src/session.ts`: add `sendEmailCode(email)`, `signInWithCode(email, code)`, `nativeSocialSignIn(provider: 'apple' | 'google')`.
- Modify `apps/web/src/screens/Onboarding.tsx`: add the code UI and the native buttons.
- Create `apps/web/src/native/social.ts`, which dynamically imports `@capgo/capacitor-social-login`. On Apple success it also POSTs `/api/auth/apple/code`.
- Test `apps/web/src/native/social.test.ts`, for the pure helper `visibleProviders(p: Providers, native: boolean)`.

**Rules:**
- In native: Apple first (black button, "Continue with Apple"). Google only if `apple` is on. Then "Email me a code".
- On the web: Google (redirect, as today), then "Email me a code".
- The preview login stays wherever `preview` is on.
- After sign-in: `refreshMe()`, then the existing onboarding steps.
- The code field uses `inputMode="numeric"` and `autoComplete="one-time-code"`.

- [ ] **Tests for `visibleProviders`:**
  - native + `apple:false, google:true` → `['emailOtp']`
  - native + all on → `['apple', 'google', 'emailOtp']`
  - web → `['google', 'emailOtp']`
- [ ] Implement. Run the web tests and the typecheck.
- [ ] Commit `feat(web): native sign-in: Apple, Google sheet and emailed code`.

### Task 5: Native push

**Files:**
- Create `apps/worker/migrations/0028_native_push.sql`: `native_push_tokens(token TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, platform TEXT NOT NULL CHECK (platform IN ('ios')), created_at INTEGER NOT NULL)` plus an index on `player_id`.
- Create `apps/worker/src/push/apns.ts`: `apnsJwt(env, now)` and `sendApns(env, token, payload): Promise<'ok' | 'gone' | 'error'>`. A 410, or a 400 `BadDeviceToken`, returns `'gone'`.
- Modify `apps/worker/src/routes/push.ts`: `POST /native {token, platform}` and `POST /native/release {token}`.
- Modify the push send path in `push/*`: native tokens get the same composed message; `'gone'` deletes the row.
- Modify `purge.ts` and `export.ts` to include the table. Check where `push_subscriptions` is handled and mirror it.
- Web: create `apps/web/src/native/push.ts` with `nativePushState()`, `enableNativePush()` and `releaseNativePush()`. Modify `push/usePush.ts`, `push/NotificationSettings.tsx` and `push/PushAskSheet.tsx` so that in native they use those and never render `InstallSteps`.
- Tests: `apps/worker/test/native-push.test.ts`.

- [ ] **Tests:**
  - Register and release a token, scoped to the player.
  - The sender fans out to native tokens when the APNS secrets are set, and skips them when unset (stub `fetch`).
  - A 410 deletes the token.
  - `apnsJwt` header is `{alg:'ES256', kid}` and its claims are `{iss: team, iat}`.
  - The purge removes the player's tokens.
- [ ] `npm run db:migrate:local` succeeds. Then run the tests and the typecheck.
- [ ] Commit `feat: native iOS push tokens and APNs sender (off until keys exist)`.

### Task 6: Capacitor iOS project + native feel

**Files:**
- `apps/web/package.json`: add the deps and the scripts:
  - `"build:ios": "vite build --mode ios && cap sync ios"`
  - `"ios:local": "VITE_API_BASE=http://localhost:8787 npm run build:ios"`
- Create `apps/web/capacitor.config.ts`:
  - `appId`, `appName`, `webDir: 'dist'`
  - `ios.contentInset: 'never'`
  - `plugins.Keyboard.resize: 'body'`
  - `SplashScreen`: indigo, auto-hide
  - `SocialLogin` providers
- Generate `apps/web/ios/` with `npx cap add ios --packagemanager SPM`.
- `ios/App/App/Info.plist`: add `NSLocationWhenInUseUsageDescription` (copy from spec §6), `ITSAppUsesNonExemptEncryption=false`, `UIBackgroundModes [remote-notification]` and the Google URL scheme placeholder.
- Create `ios/App/App/PrivacyInfo.xcprivacy` (spec §6) and add it to the target's Copy Bundle Resources.
- `App.entitlements`: Sign in with Apple and `aps-environment development`.
- `AppDelegate.swift`: push token forwarding, per the Capacitor push docs.
- Icon: 1024 px, no alpha, from `apps/web/public/icons/` → `AppIcon.appiconset`. Launch storyboard: indigo + tick.
- `apps/web/index.html`: the Google Fonts `<link>` stays on the web. The app build bundles Chivo via `@fontsource/chivo` imported in `native/shim.ts`. Use a Vite `--mode ios` transform to drop the remote font link and the preload script.
- Create `apps/web/src/native/feel.ts`:
  - Status bar style follows `data-theme`.
  - `nativeHaptic(kind: 'light' | 'success')`.
  - A click handler for `a[target=_blank]`, `mailto:` and absolute http links opens them in `@capacitor/browser` or the system.
  - Back-swipe enabled through config.
- `screens/Settings.tsx`:
  - Add "Contact us" (`mailto:vektclimb@gmail.com`).
  - In native, the data export opens `https://vektclimb.com/settings` in the browser. The export stays web-only.
- Tests: `apps/web/src/native/feel.test.ts` covers the link classifier `externalHref(a: HTMLAnchorElement): string | null`.

- [ ] `npm run ios:local` builds and syncs.
- [ ] `xcodebuild -project apps/web/ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -configuration Debug build` succeeds.
- [ ] The web build has no Capacitor plugin code in the entry chunk: check that `grep -l SocialLogin dist/assets/index-*.js` is empty.
- [ ] Commit in two parts: the generated project first, then the feel layer.

### Task 7: Verify in the iOS Simulator

- [ ] Run a local worker on port 8787 with throwaway `--var` secrets, `ENVIRONMENT:development` and `AUTH_URL:http://localhost:8787`, persisting to a scratchpad D1. Apply local migrations and import the SST snapshot (`npm run snapshot:import` or the tools the other sessions used).
- [ ] Open the simulator panel (attach), build, then launch.
- [ ] Click through and take screenshots:
  - sign-in: preview, then the emailed code, with the code read from the worker log
  - onboarding
  - the map
  - log a climb
  - Divisions
  - You
  - Settings
  - delete the account (test account)
  - safe areas (notch / home indicator)
  - the keyboard on the code field
  - airplane mode: relaunch, the app opens and shows the offline state
  - `xcrun simctl push` with a sample payload
- [ ] Fix what the check finds and re-check.

### Task 8: Land

- [ ] Run `npm test` and `npm run typecheck` at the root.
- [ ] Run `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json` if they changed.
- [ ] Update `docs/STATUS.md` (In progress row) and commit.
- [ ] Push the branch. Open a PR listing:
  - the owner's to-dos (spec §10)
  - files other sessions own that need a follow-up (`log/*` haptics on log)
  - the `package-lock.json` conflict risk
