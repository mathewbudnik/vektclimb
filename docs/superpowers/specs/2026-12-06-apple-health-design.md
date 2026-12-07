# Apple Health — design

2026-12-06. Branch `claude/apple-health-315d21`. Follows the iOS app spec (`2026-12-06-ios-app-store-design.md`).

Sources checked today: the HealthKit headers in the iOS 27.2 SDK (Xcode): `HKMetadataKeySyncIdentifier` / `HKMetadataKeySyncVersion` (iOS 11+), `HKWorkoutBuilder` (iOS 12+), `HKWorkoutActivityTypeClimbing = 9`, `authorizationStatusForType:`, `NSHealthUpdateUsageDescription` for writing. Capacitor plugins: `capacitor-health` (mley) is read-only per its docs; no maintained plugin was found that saves a climbing workout with a sync identifier.

## 1. What it does

A climber who turns on **Apple Health** in Settings gets each VEKT gym session saved to Health as a **Climbing** workout (indoor), with its start, end and duration. Nothing else.

- **Why:** climbers who use Health or Fitness want their gym time to show up next to their runs and rides, the way Strava's sessions do.
- **Active energy is left out.** An honest number needs heart rate or at least body mass. VEKT has neither without reading Health, and a bouldering session is mostly rest, so a flat MET guess would be wrong by a lot.
- **Heart rate (owner: build now, 2026-12-06):** on your own session page, in the app, the average and max heart rate Health holds for that session's window. Read on the phone, shown on the phone, never sent anywhere. Only climbers whose Watch (or strap) recorded heart rate see it.
- **Non-goals now:** an Apple Watch app (owner: build now, but on its own branch after this PR, §7), Android Health Connect, deleting a workout when its session's climbs are all deleted, writing calories.
- **Anti-goals:** a Health prompt at launch, any Health data reaching the worker, ads or analytics on Health data.

## 2. Approaches

| Approach | Trade-off |
|---|---|
| **Local Capacitor plugin in the app target (picked)** | About 120 lines of Swift we own: `HKWorkoutBuilder` with `.climbing`, the sync identifier for replace-on-rewrite, write-only permission. No third-party code touches Health data. |
| A published plugin (`capacitor-health`, Capgo's) | Less Swift, but the one with docs is read-only and asks for wide read sets; an unknown package would handle health data and would need a full read. |
| Write from the worker | Impossible: HealthKit is on-device only. |

## 3. Native bridge (`apps/web/ios/App/App/VektHealthPlugin.swift`)

Registered in `VektBridgeViewController.capacitorDidLoad` with `bridge?.registerPluginInstance(VektHealthPlugin())`. JS name `VektHealth`.

| Method | Does |
|---|---|
| `status()` | `{ status: 'unavailable' \| 'notDetermined' \| 'authorized' \| 'denied' }`, from `HKHealthStore.isHealthDataAvailable()` and `authorizationStatus(for: HKObjectType.workoutType())` (share status is readable, unlike read status) |
| `requestAuthorization()` | `requestAuthorization(toShare: [workoutType], read: [heartRate, workoutType])`, then answers `status()` |
| `heartRate({ start, end })` | `HKStatisticsQuery` on `.heartRate` with `.discreteAverage` and `.discreteMax` in the window: `{ avg, max }` in bpm (rounded), or `{}` when Health has none. HealthKit hides whether read access was denied, so "none" and "denied" look the same |
| `saveWorkout({ syncId, version, start, end, brand })` | `HKWorkoutBuilder` (activity `.climbing`, location `.indoor`), metadata `HKMetadataKeyIndoorWorkout: true`, `HKMetadataKeyWorkoutBrandName: brand` (the gym name), `HKMetadataKeySyncIdentifier: syncId`, `HKMetadataKeySyncVersion: version`; `beginCollection(start)`, `endCollection(end)`, `finishWorkout`. Times are ms since epoch |
| `overlappingWorkouts({ start, end })` | `HKSampleQuery` on workouts, activity `.climbing`, any that overlap the window, from any app: `{ workouts: [{ start, end, syncId? }] }`. Empty when read access is refused |
| `deleteWorkout({ syncId })` | `deleteObjects` for workouts with that sync id **and** `HKSource.default()` (VEKT's own only; HealthKit never lets an app delete another app's samples) |

Saving again with the same `syncId` and a higher `version` replaces the earlier workout (HealthKit header). That is how a session that grows after it was written gets corrected.

Project files:

- `App.entitlements`: `com.apple.developer.healthkit` true, `com.apple.developer.healthkit.access` empty array (no clinical records).
- `Info.plist`: `NSHealthUpdateUsageDescription` = "VEKT saves each gym session to Apple Health as a climbing workout. It only does this after you turn it on in Settings." `NSHealthShareUsageDescription` = "VEKT reads your heart rate during a gym session to show it on that session's page, and your climbing workouts so a session your Watch already recorded isn't saved twice. It stays on your phone." 
- `PrivacyInfo.xcprivacy`: unchanged. Health data never leaves the phone, so it isn't "collected" in Apple's sense. HealthKit isn't a required-reason API.
- `project.pbxproj`: the new Swift file in the App group and Sources phase. HealthKit links through Swift's module autolinking, so no framework entry is needed.

## 4. When a session is written (`apps/web/src/health/`)

A VEKT session is derived: one climber, one gym, one gym-local day (`/api/me/sessions`). It has no end event, so the phone decides.

- **Time window:** start = earlier of the first send and the gym check-in's first sighting; end = later of the last send and the check-in's last sighting. `/api/me/sessions` gains two optional fields per session, `seenFrom` and `seenTo`, read from `visits` (worker change; the session page already reads the same row).
- **Too short:** under 10 minutes (the session page's `MIN_VISIT_MINUTES`) is skipped. A one-send day with no check-in writes nothing.
- **Over:** a session is written once its end is at least 60 minutes ago. If the climber comes back the same day, the window grows and the workout is rewritten with a higher version.
- **From when:** only sessions that end within 24 hours before the climber turned it on, and after. No 12-week backfill.
- **Runs:** at app start, each time the app comes to the foreground, and right after the switch is turned on. Native only, signed-in only (a 401 ends the run quietly).
- **Ledger:** on the phone (`@capacitor/preferences`), key `vekt.health`: `{ on, since, written: { [syncId]: { start, end, version } } }`. A session is rewritten only when its window changed; the version goes up by one each time.
- **Sync id:** `vekt:{userId}:{gym}:{day}`, so two accounts on one phone never replace each other's workouts. `userId` comes from `/api/me`.
- **Gym name:** from the gym list the app already has, else the slug.

- **Another climbing workout wins (agreed with the Watch session, 2026-12-06):** a climbing workout in Health whose sync id doesn't start with `vekt:` (the VEKT Watch app, Apple's Workout app, any other app) has the real heart rate and energy. Before writing a due session, the sync asks Health for climbing workouts overlapping its window; if one of those exists, VEKT writes nothing and marks the ledger entry `skipped: 'watch'`. On each run it also re-checks its own workouts from the last 48 hours and deletes any that such a workout now overlaps (the Watch workout often syncs after the phone already wrote one). The contract with the Watch app: its workouts must never carry a sync id starting with `vekt:`, or the phone would treat them as its own.

Turning it off stops writing. Workouts already in Health stay; the climber can delete them in Health. Nothing about Health is sent to the worker: the switch, the ledger and the status live only on the phone.

## 5. The switch (`HealthSettings.tsx`)

Rendered only in the app, and only when `status !== 'unavailable'`. Uses the shared `Switch` from `push/NotificationSettings.tsx` unchanged.

```
Apple Health
  Save sessions to Apple Health          (o )
  Each gym session goes into Health as a climbing workout with its start and end.
  Your heart rate from Health shows on your session pages. It stays on this phone.
```

- Turning it on asks HealthKit (the system sheet) the first time. Never at launch.
- Denied: the switch stays off with "Health access is off for VEKT. Turn it on in Settings: Privacy & Security, Health, VEKT."
- Settings is restyled by the Strava-pass session, so the switch is its own component and the Settings insert is one Section after Notifications, in its own last commit.

## 6. App Store

| Item | Status |
|---|---|
| HealthKit entitlement + both usage strings | 🔨 this branch, checked in the Simulator (the sheet shows both strings) |
| Clear opt-in, no prompt at launch | 🔨 Settings switch; the sheet only appeared after the tap |
| Health data not sent off the device, not used for ads (5.1.3) | 🔨 by design; nothing in §4 posts it |
| HealthKit capability on the App ID | 👤 owner: a device or TestFlight build won't provision without it |
| App Privacy answers | 👤 owner: no change. Health data is processed only on the phone, so it isn't "collected" |
| App Store Connect: HealthKit is mentioned in the description or review notes | 👤 owner (review checks for it) |
| Privacy policy line about Health | 👤 owner: `legal/copy.ts` changes need a new `TERMS_VERSION` |

## 7. Heart rate on the session page, and the Watch

- **Heart rate (this branch):** `SessionPage` shows one row, "Heart rate (Apple Health) · 132 avg · 171 max bpm", on your own session, in the app, with the switch on, when Health has samples in the window. The window is the one written to Health (ledger), else computed from the page's own start, minutes and climb times. No row otherwise. Calories stay out: Watch energy is already in Health under the Watch, and copying it into VEKT's workout would count it twice.
- **Apple Watch session mode (owner: now; own branch after this PR):** a watchOS app that starts and ends a live `HKWorkoutSession` (heart rate and energy recorded by the Watch, the climber's real start and end) and maybe logs sends from the wrist. A separate Xcode target, its own UI and its own review; days of work.

## 8. Testing

- Unit (vitest): the due-session rule, window, short skip, version bump, `since` cut-off, the switch's states (mocked bridge).
- Worker unit: `seenFrom`/`seenTo` present with a visit, absent without.
- Browser: the web build shows no Health row and loads no Health code.
- iOS Simulator: turn on, allow in the HealthKit sheet, log a session against a local worker, see the Climbing workout in the Health app. Screenshots.

**Checked 2026-12-06** (iPhone 18 Pro Max Simulator, iOS 27.2, local worker, screenshots in `docs/screenshots/apple-health/`):

1. Web build at 390 px: Settings has no Apple Health row and no Health code loads (`0-web-settings-no-health.jpg`).
2. App: the switch is off and nothing was asked at launch (`1-settings-off.png`).
3. Turning it on opens the HealthKit sheet with both usage strings (`2-healthkit-sheet.png`); after Allow the switch stays on (`3-settings-on.png`).
4. A seeded 6:13–7:28 PM session at Silver Street was written at once: the ledger holds version 1 with that window, and Health shows a 1 hr 15 min Climbing workout from VEKT (`4-health-workout.png`).
5. A 142 bpm reading added in Health at 6:35 PM (`5-health-heart-sample.png`) shows on that session page as "142 avg · 142 max bpm" (`6-session-heart-rate.png`).

6. After the build that reads workouts, the sheet asks for Workouts read with the new string (`7-healthkit-sheet-workouts-read.png`).
7. Dedup: a Climbing workout added by hand in Health for 6:42–7:42 PM (standing in for a Watch workout) sat next to VEKT's (`8-dedup-before-two-workouts.png`). On the next foreground VEKT deleted its own workout and the ledger entry became `skipped: "watch"`; Health shows only the hand-added one (`9-dedup-after-vekt-retracted.png`).

Not checked: skip-before-write, where the other workout is already in Health when the session comes due (unit-tested only; the Simulator check covered the retract path), the version-2 rewrite in real HealthKit (unit-tested only), a real Watch's heart rate and workout, and the denied path on a device.
