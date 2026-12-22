# VEKT on TestFlight

Written 2026-12-06 for the first beta: 5–20 climbers from Momentum Silver Street.

The design and the App Review checklist are in `docs/superpowers/specs/2026-12-06-ios-app-store-design.md` (§6, §10). This page is the run sheet: what's already checked in the repo, the text to paste into App Store Connect, and the owner's steps in order.

**Owner calls (2026-12-06):**
- Not enrolled in the Apple Developer Program yet.
- Sign-in will be Apple plus emailed codes.
- The first build includes Apple Watch mode (PR #35). That PR conflicts with `main` in `project.pbxproj` (Apple Health landed first). Its session was asked to merge `main` in. **Archive only after PR #35 is merged.**

---

## 1. Sign-in: the first blocker

vektclimb.com reports `{"google":true,"apple":false,"emailOtp":false}` today. The app shows Google only when Apple is also on, so **a build uploaded today has no way to sign in.** Two things fix it:

| Turns on | Needs | Used by |
|---|---|---|
| Sign in with Apple | The five `APPLE_*` worker secrets (step B4) | Climbers |
| Emailed 6-digit code | Cloudflare Email Sending on vektclimb.com, then the `EMAIL` binding and `EMAIL_FROM` on the worker (step B5) | Climbers, and the App Review login (`REVIEW_LOGIN_*`) |

External testers (an invite link for climbers) need **Beta App Review**, and Beta App Review needs a demo login. The demo login is an emailed code, so email codes have to be live before climbers can get the link.

Google in the app: the iOS client exists since 2026-12-19 ("VEKT iOS" in the VEKT project on Google Cloud). The worker that accepts it is live (`0a0f1de9`). Climbers who signed up on the web with Google can use an emailed code to the same address, and reach the same account. Sign in with Apple also lands on the same account when they share their real email (Apple verifies it, and Better Auth links verified emails by default). With **Hide My Email**, Apple gives a relay address, so they get a new, separate account. Try both with your own account before inviting climbers.

**On the web too:** turning on email sending also shows the emailed-code form on vektclimb.com (and enables the web sign-in-link route). Apple stays app-only: the web sign-in screen never shows an Apple button.

---

## 2. Part A: what's checked in the repo

| Item | State |
|---|---|
| Bundle ID | `com.vektclimb.app` in `capacitor.config.ts` and in both build configs |
| Watch (per PR #35, not built here) | `com.vektclimb.app.watchkitapp`, `WKCompanionAppBundleIdentifier` = `com.vektclimb.app`, HealthKit entitlement, embedded in the App target ("Embed Watch Content" + target dependency), so archiving App ships the Watch app |
| Version / build | `MARKETING_VERSION 1.0`. **Every upload needs a higher build number:** no hand bumps. `npm run build:ios` runs `tools/ios-build-number.sh`, which sets `CURRENT_PROJECT_VERSION` on the App and the Watch to the commit count (`git rev-list --count HEAD`), so it only goes up. The change it makes to `project.pbxproj` needs no commit: undo it after archiving (step 7). `DEVELOPMENT_TEAM` is in the project for all four configs |
| Entitlements (`App/App.entitlements`) | `aps-environment` (Xcode switches it to production when it exports for TestFlight), Sign in with Apple, HealthKit. No Associated Domains: none are used |
| Info.plist usage strings | Location (when in use), Health share, Health update. No camera, photos or microphone: beta video is hidden until R2 |
| Export compliance | `ITSAppUsesNonExemptEncryption = NO` (HTTPS only), so App Store Connect won't ask per build |
| Privacy manifest | `App/PrivacyInfo.xcprivacy` is in the built app. Tracking is off. UserDefaults uses reason CA92.1. Collected: email, name, user ID, precise location, other user content, all linked, for app functionality, not tracking. Health data never leaves the phone, so it isn't "collected" |
| App icon | 1024 px, no alpha, single-size asset. Watch has its own |
| Launch screen | Indigo storyboard with the tick |
| API base | The bundle calls `https://vektclimb.com` (no `localhost` in `dist/`) |
| Release build | Builds clean with `-configuration Release` for the simulator. Launched on iPhone 18 Pro Max against live vektclimb.com: Silver Street map with crews holding walls (`docs/screenshots/testflight/release-map.png`), signed-out You with the DNA helix (`release-you-signed-out.png`). Sign in shows "Sign-in isn't open yet" (`release-signin-closed.png`): that's §1 |
| Haptics | Not in the app yet: the buttons call `navigator.vibrate`, which iOS doesn't have, and the native haptic helper isn't hooked up. Testers can judge button feel, not buzz |
| Google client | Set 2026-12-19 in `apps/web/.env.ios`, `Info.plist` (reversed) and `apps/worker/wrangler.jsonc`; `src/native/googleClient.test.ts` checks the three agree. Builds 1 to 3 have no Google button |
| Permission messages | Location (both keys), camera, microphone and Health. Build 4 got Apple's ITMS-90683 warning: the location library contains code for always-on location, so Apple wants that message too, though VEKT only asks for "while using". Camera and microphone are for the setter photo and video buttons. Fixed in build 5 (uploaded 2026-12-19); whether Apple's warning is gone isn't confirmed yet |

Build the bundle the upload uses from an up-to-date `main` (the build number is the commit count, so an old checkout gives a number TestFlight already has), from the repo root, then open Xcode:

```bash
cd apps/web && npm run build:ios
```

```bash
open apps/web/ios/App/App.xcodeproj
```

Never upload an `npm run ios:local` build: it points at `localhost:8787`.

---

## 3. App Store Connect text (ready to paste)

**App name:** VEKT
**Primary category:** Health & Fitness. **Secondary:** Sports.
**Privacy policy URL:** `https://vektclimb.com/privacy`
**Support URL / marketing URL:** `https://vektclimb.com`
**Feedback email (TestFlight → Test Information):** `vektclimb@gmail.com`

**Beta app description:**

> VEKT turns your bouldering gym into a map you play on. Log a send at Momentum Silver Street and the wall is yours until someone climbs it better. Your crew, your weekly division and your Climber DNA all grow from the climbs you log. This beta is for a small group of Silver Street climbers.

**What to test (this build):**

> Thanks for testing VEKT. Please try:
> 1. Sign in with Apple, or with a code sent to your email.
> 2. Check in at Silver Street (allow location once), then log a few sends. Does the wall turn yours on the map?
> 3. Hold a wall: does it stay yours, and do you get a notification when someone takes it?
> 4. Your You page: does the 3D DNA helix show up and feel right? Tap it.
> 5. Buttons: anything that feels slow, off, or too small for chalky fingers.
> 6. Optional: turn on Apple Health in Settings and log a session. Does it show up as a climbing workout? If you have an Apple Watch, try starting a session on it.
> Send feedback with a screenshot (take one in the app and TestFlight asks), or email vektclimb@gmail.com.

Known unknown, for you rather than testers: whether push reaches a real phone from the worker hasn't been proven yet (APNs needs HTTP/2; spec §4). The first wall-taken push is the test.

**Beta App Review → Sign-in information:**
- Sign-in required: yes.
- User name: the address you set as `REVIEW_LOGIN_EMAIL` (for example `review@vektclimb.com`; it never receives mail).
- Password: the 6 digits you set as `REVIEW_LOGIN_CODE`.

**Beta App Review → Review notes:**

> VEKT is a climbing game for indoor bouldering gyms. To sign in: tap You, then Sign in. Enter the email above in the Email field and tap "Email me a code". Then enter the 6-digit code above in the Code field and tap "Sign in". No email is sent to this address.
> The map, logging and leagues work anywhere. The gym check-in needs you to be inside Momentum Silver Street (Houston), so outside the gym it will say you're not at the gym; that's expected.
> Apple Health is optional and off by default. Turn it on in Settings. It saves gym sessions as climbing workouts, shows heart rate on the session page, and reads climbing workouts only so a session an Apple Watch already recorded isn't saved twice. Health data stays on the phone.
> The Apple Watch app starts a climbing workout from the watch and shows heart rate live.
> Account deletion: Settings → Delete account.
> VEKT is for adults (18+); sign-up asks for a birth year.

**Age rating:** answer the questionnaire as it is: user-generated content yes (names, crew names, feed), unrestricted web access no, no gambling or mature themes. Then set the rating to **18+**: if the answers land lower, use the questionnaire's option to choose a higher age rating.

**App Privacy (the "nutrition label"):** spec §8. Contact info (email), identifiers (user ID), user content (other), location (precise). All linked to the user, app functionality only, no tracking. No usage data, no diagnostics.

---

## 4. Part B: owner steps, in order

Claude walks through these live, one at a time. **Secret values never go in chat, the repo or a doc.** Each secret is typed into Terminal at the `wrangler` prompt by you.

1. **Enroll in the Apple Developer Program** at developer.apple.com/programs ($99/yr, individual or organization). Approval can take a day or two. Nothing below works until it's approved.

2. **App IDs.** At developer.apple.com → Certificates, IDs & Profiles → Identifiers, make `com.vektclimb.app` (explicit) with **Push Notifications, Sign in with Apple, HealthKit**. Make `com.vektclimb.app.watchkitapp` with **HealthKit**. (Xcode's automatic signing can make these too. Check afterwards that the three capabilities are ticked.)

3. **Signing in Xcode.** After PR #35 is merged, open `apps/web/ios/App/App.xcodeproj` from a checkout of the latest `main` (Claude makes a fresh worktree for this). For the **App** target and the **VEKTWatch** target: Signing & Capabilities → tick "Automatically manage signing" → Team = your team. Plug in your iPhone and run once to check it installs. Setting the team edits `project.pbxproj` (the Team ID isn't secret), so Claude commits it and opens a small PR.

4. **One key for Apple sign-in and push.** Keys → + → tick **Apple Push Notifications service** and **Sign in with Apple** (configure it with `com.vektclimb.app` as primary App ID). Download the `.p8` once and keep it out of the repo. Note the Key ID and your Team ID (top right of the portal). Then, from `apps/worker`, run each line and paste the value at the prompt:

   Values to type at each prompt: `APPLE_APP_BUNDLE_ID`, `APPLE_CLIENT_ID` and `APNS_TOPIC` are `com.vektclimb.app` (`APPLE_CLIENT_ID` changes to a Services ID only if web Apple sign-in comes later). `APNS_TEAM_ID` and `APNS_KEY_ID` are the same Team ID and Key ID. `APNS_ENV` is `production`, because TestFlight uses Apple's production push servers. The two private keys are read straight from the `.p8` file. The worker accepts the whole file as downloaded, header lines included.

   ```bash
   cd apps/worker
   npx wrangler secret put APPLE_TEAM_ID
   npx wrangler secret put APPLE_KEY_ID
   npx wrangler secret put APPLE_PRIVATE_KEY < ~/Downloads/AuthKey_XXXX.p8
   npx wrangler secret put APPLE_APP_BUNDLE_ID
   npx wrangler secret put APPLE_CLIENT_ID
   npx wrangler secret put APNS_TEAM_ID
   npx wrangler secret put APNS_KEY_ID
   npx wrangler secret put APNS_PRIVATE_KEY < ~/Downloads/AuthKey_XXXX.p8
   npx wrangler secret put APNS_TOPIC
   npx wrangler secret put APNS_ENV
   ```

   Check: `curl -s https://vektclimb.com/api/auth/providers` shows `"apple":true`.

5. **Emailed codes.**
   - Cloudflare dashboard → Compute → Email Service → Email Sending → **Onboard Domain** → `vektclimb.com`. It adds SPF, DKIM and DMARC records.
   - Then Claude opens a small PR adding `"send_email": [{ "name": "EMAIL" }]` to `apps/worker/wrangler.jsonc` and `EMAIL_FROM` (e.g. `VEKT <code@vektclimb.com>`). It's kept out of the repo until the domain is onboarded, because a deploy with the binding but no sending domain would turn email codes on and then fail to send.
   - Set the review login:
     ```bash
     npx wrangler secret put REVIEW_LOGIN_EMAIL
     npx wrangler secret put REVIEW_LOGIN_CODE
     ```
     The code must be exactly 6 digits.
   - The main session merges the PR and runs `npm run deploy` with your yes.
   - Check: providers shows `"emailOtp":true`, and a code reaches your own inbox.
   - In the developer portal → Services → Sign in with Apple for Email Communication, register `vektclimb.com` and the `EMAIL_FROM` address. Otherwise codes to Hide My Email addresses are dropped.

6. **Create the app in App Store Connect.** appstoreconnect.apple.com → Apps → + → New App: iOS, name VEKT, language English (U.S.), bundle ID `com.vektclimb.app`, SKU `vekt-ios`, full access. Paste the privacy policy URL, age rating and App Privacy answers from §3.

7. **Archive and upload.** In Xcode: run `npm run build:ios` first. Then pick "Any iOS Device (arm64)" as destination → Product → Archive → Organizer → Distribute App → **TestFlight & App Store** → Upload. Processing takes 10–30 minutes; App Store Connect emails you when it's done. After archiving, put the build number back so the checkout stays clean: `git checkout -- apps/web/ios/App/App.xcodeproj/project.pbxproj`.

8. **Internal testing (you first).** TestFlight tab → Internal Testing → + group "Owner" → add yourself → install the TestFlight app on your iPhone and accept. Check sign-in, check-in at the gym, a send, a push.

9. **External testers (the climbers).** TestFlight → External Testing → + group "Silver Street" → add the build → fill Test Information from §3 (description, what to test, feedback email, sign-in info, review notes) → Submit for Beta App Review (usually under a day). Once approved, turn on the **Public Link** (cap it at 20) and share it, or invite by email.

After each review: rotate `REVIEW_LOGIN_CODE` (`npx wrangler secret put REVIEW_LOGIN_CODE`).

---

## 5. Later, not needed for the beta

- Google sign-in in the app: a full sign-in on a real iPhone, with build 4 (uploaded 2026-12-19) or later.
- Web Sign in with Apple: a Services ID, then `APPLE_CLIENT_ID` = that Services ID.
- Beta video: stays hidden until R2 is enabled.
- Store screenshots (6.9", spec §7): only for the public App Store, not TestFlight.
