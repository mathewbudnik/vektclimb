# VEKT Android

The build needs JDK 21 (a Capacitor plugin sets Kotlin jvmToolchain(21)) and ANDROID_HOME. Then, from apps/web: `npm run build:android`, and `./gradlew assembleDebug` here.

A release build must run a fresh `npm run build:android` (with no CAP_ANDROID_LOCAL set) right before `assembleRelease`, so the synced config has no cleartext.
