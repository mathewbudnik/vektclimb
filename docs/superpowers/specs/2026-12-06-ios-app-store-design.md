# VEKT on the App Store (iOS) — design

2026-12-06. Owner unparked store work on 2026-12-06; this pulls App Store forward. Android later (Play's closed test needs 12 testers for 14 days).

Sources checked today: Apple App Review Guidelines (last updated 2026-10-16) and Apple's "Offering account deletion in your app" page; Capacitor docs (v9.1.0 is current, SPM is the iOS default since v8); Better Auth 1.7.27 source as installed (`bearer`, `email-otp`, Apple and Google ID-token verification).

## 1. Architecture

**Capacitor 9, iOS project at `apps/web/ios/`, config at `apps/web/capacitor.config.ts`.**

- The web app *is* the app: the plugins' JS is imported by web code, so their npm packages belong in `@vekt/web` anyway. A separate `apps/ios` workspace would only add a package that re-exports `apps/web/dist`.
- `webDir: 'dist'`: the Vite build is bundled into the app (no `server.url`, so no live-website wrapper, guideline 4.2). The WebView's origin is `capacitor://localhost`.
- Swift Package Manager, no CocoaPods.
- Bundle ID `com.vektclimb.app` (owner can change it before the App ID exists). Display name VEKT. iOS 16 minimum (Capacitor 9's floor; check `ios/App` after `cap add`).
- Native plugins are dynamically imported behind `Capacitor.isNativePlatform()`, so the web first load doesn't grow.

## 2. API from the bundled app

One module, `apps/web/src/native/shim.ts`, imported first in `main.tsx`. On the web it does nothing. In the app it:

- **wraps `window.fetch`**: a request to a path starting `/api/` goes to `API_BASE + path`, with `credentials: 'omit'` and `Authorization: Bearer <token>` when signed in. Any `set-auth-token` response header is saved as the new token. A `/api/auth/sign-out` clears it. No call site changes, which matters because most call sites are in files other sessions own.
- **wraps `WebSocket`**: `ws(s)://localhost/api/...` becomes `wss://vektclimb.com/api/...` (the live feed is public, no auth).
- `API_BASE` is `https://vektclimb.com`. A build-time `VITE_API_BASE` overrides it, for the simulator against a local `wrangler dev` on `http://localhost:8787`.
- The token is kept in `@capacitor/preferences` (UserDefaults, which is app-sandboxed). Moving it to the Keychain is a follow-up, not a review blocker.
- `index.html`'s preload links use relative `/api` URLs, which miss in the app. They are harmless (the fetches just don't reuse them).

## 3. Auth

The web keeps the httpOnly cookie. The app uses Better Auth's `bearer()` plugin: the session token travels in `Authorization`, and sign-in answers carry `set-auth-token`.

Worker changes (`apps/worker/src/auth.ts`, `index.ts`):

- `bearer()` plugin.
- CORS on `/api/*` for the origin `capacitor://localhost` only: allows `Authorization` and `content-type`, exposes `set-auth-token`, answers preflight `OPTIONS`.
- `originCheck` and `trustedOrigins` also accept `capacitor://localhost`.
- `/api/auth/preview` passes `set-auth-token` through, so the local simulator can sign in.
- `GET /api/auth/providers` also reports `apple` and `emailOtp`.

| Way in | App | Web | Needs |
|---|---|---|---|
| **Sign in with Apple** (required by 4.8 because Google exists) | Native sheet (`@capgo/capacitor-social-login`), then `POST /api/auth/sign-in/social {provider:'apple', idToken:{token, nonce}}`. The audience is `[APPLE_SERVICES_ID, bundle ID]`. | Later (the redirect flow needs a Services ID) | `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_APP_BUNDLE_ID` |
| **Google** | Native sheet (same plugin), then `signIn.social({provider:'google', idToken})`. The audience is `[web client, iOS client]`; Better Auth accepts a list. | Unchanged redirect | `GOOGLE_IOS_CLIENT_ID` (new; the web ones already exist) |
| **Emailed 6-digit code** | Better Auth `emailOTP` plugin: `POST /api/auth/email-otp/send-verification-otp {email, type:'sign-in'}`, then `POST /api/auth/sign-in/email-otp {email, otp}` | Same screen | `EMAIL` (Cloudflare Email Sending) + `EMAIL_FROM` |
| Preview login | Local and simulator only (`ENVIRONMENT != production`) | Same | test key |

Rules:

- **4.8:** in the app, Google is shown only when Apple is also on. If Apple is off, the app shows the emailed code only. The equivalent option must collect just name and email, and must let people hide their email: Apple's private relay does that.
- **Sign in with Apple revocation:** Apple's deletion page says apps "should use the Sign in with Apple REST API to revoke user tokens." The app sends the native sheet's `authorizationCode` along with the ID token. The worker exchanges it once, stores the refresh token on the `account` row (Better Auth already has the column), and calls `https://appleid.apple.com/auth/revoke` when the account is deleted (at deletion, not at the 30-day purge). This only runs when the Apple secrets exist.
- **App Review demo account (2.1):** the `REVIEW_LOGIN_EMAIL` and `REVIEW_LOGIN_CODE` secrets. Sending a code to that address stores that fixed code instead of a random one and sends nothing. The owner puts both in App Store Connect's review notes. When unset, there's no back door.
- The new auth routes are added to the `ROUTES` allowlist; every other email-OTP route stays 404.

## 4. Native push

- **App:** `@capacitor/push-notifications`. It asks for permission at the same moment the web asks (the existing `PushAskSheet` policy), registers, and posts the APNs device token to a new `POST /api/push/native {token, platform:'ios'}`. `releasePush()` on sign-out posts `/api/push/native/release`. `NotificationSettings` and `PushAskSheet` show native state, never "Add to Home Screen".
- **Worker:** a new table `native_push_tokens(token PK, player_id, platform, created_at)` (migration 0032, **local only**). `push/send` fans out to web subscriptions *and* native tokens, using the same composed message and the same prefs. APNs is called directly: an ES256 JWT signed with WebCrypto and `POST https://api.push.apple.com/3/device/<token>`. Secrets: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_TOPIC`, `APNS_ENV`. When unset, native sends are skipped.
- **Risk:** APNs only speaks HTTP/2. Nothing confirms that a Worker's outbound `fetch` negotiates HTTP/2 (`@fivesheepco/cloudflare-apns2` relies on it, untested). It needs a one-push spike with the owner's key. Fallback: FCM HTTP v1 (`@capacitor-firebase/messaging`), which needs a Firebase project.
- **Testing here:** the client side with `xcrun simctl push`. Real delivery isn't verified until the owner's key exists.

## 5. Native feel (4.2) and web-only dead ends

| Item | Plan |
|---|---|
| Browser chrome | None (Capacitor WebView). `contentInset: never`; the app already uses `viewport-fit=cover` and safe-area insets — check in the simulator |
| Status bar | `@capacitor/status-bar`, following light/dark |
| Launch screen | Indigo storyboard with the tick, from `apps/web/public/icons/` |
| Haptics | `@capacitor/haptics`: a light impact on log and tick, from the shim's helper `nativeHaptic()`. Hooked where we own the file; the `log/*` hooks are listed for the owner session |
| Keyboard | `@capacitor/keyboard` `resize: 'body'`; check that the sign-in code field stays visible |
| Offline | The shell is bundled, so the app always opens. Fonts are bundled (Chivo from npm instead of the Google Fonts CSS, app build only). A failed `/api` fetch shows the existing error states; the log queue already holds sends offline |
| Google sign-in redirect | Replaced in the app by the native sheet |
| "Add to Home Screen" | Hidden in the app |
| `/api/me/export` download | In the app, opens the export in `@capacitor/browser` (SFSafariViewController) with a one-time bearer handoff — or hidden in the app, with the web link noted. Decide in the plan |
| External links (`target=_blank`, `mailto:`) | Opened in `@capacitor/browser` or by the system |
| Back swipe | `allowsBackForwardNavigationGestures` on, plus the in-app back buttons |
| Location | `navigator.geolocation` works in WKWebView once `NSLocationWhenInUseUsageDescription` is set. `permissions.query({name:'geolocation'})` may throw in the WebView: the shim polyfills it to `prompt` (we don't own `log/*`) |

## 6. Compliance checklist

Status: ✅ in place, 🔨 built in this branch, 👤 owner to-do, ⚠️ risk.

| Item | Status | Notes |
|---|---|---|
| Account deletion in the app (5.1.1(v)) | ✅ + 🔨 | `/settings/delete` exists (30-day purge, restore). Add the Apple token revocation. Deletion is a whole-record purge, not deactivation |
| Privacy policy link in the app (5.1.1(i)) | ✅ | Settings links to `/privacy` and `/terms` (bundled, works offline). 👤 Privacy policy URL `https://vektclimb.com/privacy` in App Store Connect |
| Published contact (1.2) | 🔨 | Add "Contact us" (`vektclimb@gmail.com`, already in `legal/copy.ts`) to Settings. 👤 Support URL in App Store Connect |
| UGC: filter (1.2) | ✅ | Names, crew names and FA names go through `moderation.ts` (`isClean`, script mixing). No free text otherwise yet. ⚠️ The feed or comments, when they land, must use the same filter |
| UGC: report (1.2) | ✅ | `safety/ReportSheet`, admin queue `/admin/reports` |
| UGC: block (1.2) | ✅ | `safety/PersonMenu`, `/api/blocks` |
| 18+ | ✅ | Birth-year gate (0015). 👤 Age rating questionnaire: user-generated content, unrestricted web access = no |
| Privacy manifest `PrivacyInfo.xcprivacy` | 🔨 | NSPrivacyTracking false; UserDefaults `CA92.1` (Preferences); collected types: email, name, user ID, coarse/precise location (app functionality, linked, not tracking), other user content |
| App Privacy "nutrition label" | 👤 | Answers drafted in §8 |
| Location strings | 🔨 | `NSLocationWhenInUseUsageDescription`: "VEKT checks you're at the gym when you check in, so your sends count for territory." Only when-in-use |
| Notifications | 🔨 | Asked in context after the first send, never at launch |
| Sign in with Apple (4.8) | 🔨 + 👤 | Built behind secrets; see §3 |
| Demo account (2.1) | 🔨 + 👤 | Review login; see §3. Review notes must say the map works anywhere and the check-in needs the gym |
| No web-only dead ends | 🔨 | §5 |
| Minimum functionality (4.2) | 🔨 | Bundled shell, native sign-in sheets, push, haptics, status bar, launch screen, safe areas, offline open |
| Export compliance | 👤 | `ITSAppUsesNonExemptEncryption = NO` (HTTPS only) in Info.plist 🔨 |
| Email code sending | 👤 | Cloudflare Email Sending isn't set up live: `magicLink:false` |
| Apple Health (5.1.3, 2.5.1) | 🔨 + 👤 | Opt-in switch in Settings, workouts written, heart rate and climbing workouts read, on the phone only; spec `2026-12-06-apple-health-design.md`. 👤 HealthKit capability on the App ID, HealthKit mentioned in the review notes, a privacy policy line |

## 7. Store assets

- **App icon:** the 1024 px icon from `apps/web/public/icons/` (the white launch tick on indigo, merged in PR #17). Rendered with no alpha into `ios/App/App/Assets.xcassets/AppIcon.appiconset` (single-size 1024 asset, as Xcode 15+ allows).
- **Launch screen:** indigo background + the tick, via the storyboard.
- **Screenshots (6.9" 1320×2868 required; 6.5" optional):** 1) Map with crowned walls, 2) Log a climb (hold colors), 3) the tick moment, 4) Divisions/league, 5) You (Climber DNA), 6) Crew map. Taken from the simulator with real gym data — 👤 the owner picks the final set.

## 8. App Privacy answers (draft for the owner)

Data linked to the user, none used for tracking:

- **Contact Info:** email address, used for app functionality (sign-in).
- **Identifiers:** user ID, for app functionality.
- **User Content:** "other user content" (names, crew names, sends, reactions), for app functionality.
- **Location:** precise location, for app functionality (the check-in). It is sent only at check-in and log time, and checked against the gym. ⚠️ Confirm in `checkin.ts` whether the coordinates are stored or only the verdict. If only the verdict is kept, the label still counts it as collected (it is sent to the server).
- **Usage Data:** none. There is no analytics SDK.
- **Diagnostics:** none.

## 9. What can't be verified here (and why)

- Sign in with Apple, native Google, real APNs delivery from the worker and code email all need the owner's Apple and Google accounts or secrets. The server side gets unit tests; the client side is checked in the simulator up to the native call.
- Verified in the simulator (2026-12-06, iPhone 18 Pro Max, iOS 27.2, local worker): cold launch and splash, gym picker, emailed-code sign-in (bearer token), one native location prompt and check-in, log a climb (wall taken, +25 XP), Divisions with Report/Block, You, Settings (export link, privacy, terms, contact), keyboard, offline open ("Signal lost", still signed in), the push prompt, an APNs device token saved to `/api/push/native` (ad-hoc signed simulator build), banners in foreground and background via `simctl push`, a tap opening its in-app path, and account deletion (push released first, then deleted).
- Not verified: Don't Allow on the map's push ask sheet in the simulator (unit-tested); the map shows "Still loading the map" with no timeout while requests hang (follow-up).

## 10. Owner to-do (outside this branch)

1. **Apple Developer:**
   - Make the App ID `com.vektclimb.app` with the capabilities Sign in with Apple, Push Notifications and HealthKit (the Apple Health branch needs HealthKit, or device builds won't provision).
   - Make a Services ID for web Sign in with Apple (optional now).
   - Make a Sign in with Apple key (.p8) and an APNs key (.p8). One key can do both.
2. **App Store Connect:**
   - Create the app record and set privacy policy URL `https://vektclimb.com/privacy` and a support URL.
   - Answer the age rating and App Privacy questions (§8).
   - Write review notes with the demo login. Say that Apple Health is optional, off by default, turned on in Settings, and that it saves gym sessions as climbing workouts, shows heart rate on the session page, and reads climbing workouts only so a session the Apple Watch already recorded isn't saved twice.
   - Privacy policy: add a line that VEKT saves sessions to Apple Health and reads heart rate and climbing workouts only when the climber turns it on, and that Health data stays on the phone and is never sent to VEKT or used for ads. It's in `legal/copy.ts`, so it needs a new `TERMS_VERSION`.
3. **Google Cloud:** an iOS OAuth client for the bundle ID. Put its reversed client ID into `Info.plist`; that ID is not a secret.
4. **Worker secrets (`wrangler secret put`):**
   - Apple: `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_APP_BUNDLE_ID`.
   - Google: `GOOGLE_IOS_CLIENT_ID`.
   - APNs: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_TOPIC`.
   - Review login: `REVIEW_LOGIN_EMAIL`, `REVIEW_LOGIN_CODE`.
   - Email: the `EMAIL` binding and `EMAIL_FROM`.
5. **Release:**
   - Remote D1 migrations 0031 (OTP limiter) and 0032 (native push tokens), then deploy, both with the owner's yes.
   - Then the APNs spike (one push).
6. **Notes from the final review:**
   - The review login needs the `EMAIL` binding and `EMAIL_FROM` live in production; without them the emailed-code routes are off.
   - Register the `EMAIL_FROM` domain under Apple's "Sign in with Apple for Email Communication", or codes to Hide My Email addresses are dropped.
   - `APNS_ENV=production` for TestFlight and the App Store; a debug Xcode build's device token then fails and is dropped. That is expected.
   - Google iOS client: set `GOOGLE_IOS_CLIENT_ID` and `VITE_GOOGLE_IOS_CLIENT_ID`, and replace the `TODO-owner-reversed-ios-client-id` URL scheme in `Info.plist`, all together. Setting the client ID without the scheme crashes the Google button.
   - Unset or rotate `REVIEW_LOGIN_CODE` after each review.
7. **Xcode:** set the signing team. Then archive, run a TestFlight upload, and submit (owner's yes).
