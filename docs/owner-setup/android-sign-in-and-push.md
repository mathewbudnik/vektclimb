# Owner setup: Google sign-in and push on Android (parked)

Parked 2026-12-09. These steps are for the owner to do by hand, signed in to their own Google account. Claude does not create these accounts or projects. Once they're done, the code work is item K16 in `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`.

The Android app id is `com.vektclimb.app` (in `apps/web/android/app/build.gradle`).

## 1. Google sign-in on Android

Done in Google Cloud Console, in the **same project** as the web sign-in client the worker already uses (`GOOGLE_CLIENT_ID`).

1. Open APIs & Services → Credentials → Create credentials → OAuth client ID.
2. Application type: **Android**. Package name: `com.vektclimb.app`.
3. SHA-1: one Android client for each key that signs a build you'll install:
   - **Debug** (this Mac): `08:18:ED:77:1E:60:25:AC:09:F0:60:BF:FF:51:1A:70:DC:10:8B:14`. Re-check it with `./gradlew signingReport` in `apps/web/android`.
   - **Release**: from the release key, once there is one.
   - **Play App Signing**: Play Console → App integrity → App signing key certificate, once the app is on Play.
4. No secret to copy. The Android client only proves the app may ask Google. The app passes the **web** client ID (the existing one) to the sign-in sheet.
5. If the consent screen is in Testing, add the Google accounts that will test under Audience → Test users.
6. Changes can take a few hours to reach phones.

When this is done, tell the build session. The code change is small: pass the web client ID on Android in `apps/web/src/native/social.ts`, and show the Google button on Android.

## 2. Push on Android (Firebase Cloud Messaging)

1. Open console.firebase.google.com and create a project (or add Firebase to the same Google Cloud project).
2. Add an **Android app** with package `com.vektclimb.app`.
3. Download `google-services.json`. Hand it to the build session; it goes in `apps/web/android/app/`. It identifies the app and is not a secret, but keep it out of chat.
4. Project settings → Service accounts → Generate new private key. This **is** a secret. Don't paste it anywhere. It becomes a worker secret (`wrangler secret put`), set by you, so the worker can send pushes through the FCM HTTP v1 API.
5. Firebase's free (Spark) plan covers FCM; nothing here needs billing.

When this is done, the code work is: register the token on Android (the worker accepts only `platform: 'ios'` today, in `apps/worker/src/routes/push.ts`), send through FCM beside APNs, and open the right screen from a tapped push.
