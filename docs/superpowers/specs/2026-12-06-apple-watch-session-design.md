# Apple Watch session mode — design

2026-12-06. Branch `claude/apple-watch-mode-694d28`. Follows the Apple Health design (`2026-12-06-apple-health-design.md`, §7) and the iOS app spec (`2026-12-06-ios-app-store-design.md`).

Sources checked today: the HealthKit headers in the watchOS 27.2 Simulator SDK (Xcode 27.2): `HKWorkoutSession initWithHealthStore:configuration:error:` and `associatedWorkoutBuilder` (watchOS 5+), `prepare` / `startActivityWithDate:` / `end` (watchOS 5+), `HKLiveWorkoutDataSource` (watchOS 5+), `HKLiveWorkoutBuilderDelegate workoutBuilder:didCollectDataOfTypes:`, `HKWorkoutBuilder beginCollection / endCollection / finishWorkout`.

## 1. What it does

A climber opens VEKT on their Apple Watch, taps **Start climbing**, climbs, and taps **End**. The Watch records a live indoor **Climbing** workout: the real start and end, heart rate and active energy, measured by the Watch. It lands in Apple Health (and the Fitness rings) like any Watch workout.

- **Why:** the phone-written workout (Health design §4) is a guess at the window with no heart rate. A climber who wears a Watch gets the real thing, and the session page's heart-rate row (§7) then has samples to show.
- **Live screen:** elapsed time, heart rate (bpm), active energy (kcal). Nothing else.
- **Non-goals now:** logging sends from the wrist (later phase), pause/resume, mirroring the session to the phone, talking to the worker, the gym name on the workout, complications, a Watch-only app.
- **Anti-goals:** a Health prompt at Watch app launch (it is asked on the first Start tap), any network call from the Watch, Health data reaching the worker or ads.

## 2. Approaches

| Approach | Trade-off |
|---|---|
| **Native SwiftUI watchOS app target, embedded in the iOS app (picked)** | About 200 lines of Swift: `HKWorkoutSession` + `HKLiveWorkoutBuilder` is the only API that keeps the Watch measuring heart rate and energy at workout rate in the background. One more target in `App.xcodeproj`. |
| Start the workout on the phone (`HKWorkoutSession` on iOS 26+) | The phone has no heart-rate sensor; it still needs a Watch to measure. More moving parts (mirroring) for no gain in this phase. |
| Tell climbers to use Apple's Workout app (Climbing) | Zero code, but no VEKT presence on the wrist and no path to logging sends from it later. The dedupe rule in §4 still covers it. |

## 3. The Watch app

**Target `VEKTWatch`** in `apps/web/ios/App/App.xcodeproj`, sources in `apps/web/ios/App/VEKTWatch/`.

- Single-target watchOS app (SwiftUI `@main App`), `SDKROOT = watchos`, `WATCHOS_DEPLOYMENT_TARGET = 10.0`, bundle id `com.vektclimb.app.watchkitapp`, `WKCompanionAppBundleIdentifier = com.vektclimb.app`, `WKApplication = YES`, `WKBackgroundModes = [workout-processing]`.
  - **watchOS 10 (my call):** watchOS 10 pairs with iOS 17 and later. The phone app's iOS 16 floor stays; an iOS 16 phone just doesn't get the Watch app.
- Entitlements `VEKTWatch.entitlements`: `com.apple.developer.healthkit` true, `com.apple.developer.healthkit.access` empty.
- Info.plist: `NSHealthShareUsageDescription` = "VEKT shows your heart rate and energy while you climb. It stays on your Watch and in Apple Health." `NSHealthUpdateUsageDescription` = "VEKT saves each climbing session you start on your Watch to Apple Health as a climbing workout."
- Embedded in the iOS app by an **Embed Watch Content** copy phase (`$(CONTENTS_FOLDER_PATH)/Watch`) and a target dependency on `App`. Those two entries are the only edits to the App target in `project.pbxproj`; everything else is new objects for `VEKTWatch`. The pbxproj stays `objectVersion = 60` with explicit file references, so it rebases cleanly over the Health PR's edits.
- App icon: the VEKT 1024 px icon from the iOS asset catalog, single size (Xcode generates the rest).

**Workout code (`WorkoutManager.swift`)**, an `ObservableObject` on the main actor:

| Step | Does |
|---|---|
| Start tap | `requestAuthorization(toShare: [workout, activeEnergyBurned, heartRate], read: [heartRate, activeEnergyBurned])` (the sheet shows only the first time). Then `HKWorkoutConfiguration(activityType: .climbing, locationType: .indoor)`, `HKWorkoutSession(healthStore:configuration:)`, `builder = session.associatedWorkoutBuilder()`, `builder.dataSource = HKLiveWorkoutDataSource(healthStore:workoutConfiguration:)`. Metadata `HKMetadataKeyIndoorWorkout: true`, `vekt.source: "watch"` (§4). `session.startActivity(with: now)`, `builder.beginCollection(at: now)` |
| Live | `HKLiveWorkoutBuilderDelegate.didCollectDataOfTypes`: heart rate = `statistics(for: .heartRate).mostRecentQuantity()` in count/min; energy = `sumQuantity()` in kcal. Elapsed time from `builder.elapsedTime(at:)` in a `TimelineView(.periodic(by: 1))` |
| End tap | `session.end()`. On the delegate's `.ended` state: `builder.endCollection(at: date)`, `builder.finishWorkout()`. Then a summary (duration, avg heart rate, kcal) and **Done** back to Start |
| Failure | `didFailWithError` or a refused permission shows one line ("Health access is off for VEKT. Turn it on in Settings → Health on your iPhone.") and returns to Start |

Screens (SwiftUI, system font, black background, the one indigo on the Start button only):

```
 Start              Live                 Summary
 ┌────────────┐     ┌────────────┐      ┌────────────┐
 │  VEKT      │     │ 0:12:48    │      │ Saved to   │
 │            │     │ ♥ 132 bpm  │      │ Health     │
 │ [ Start    │     │ 84 kcal    │      │ 42 min     │
 │  climbing ]│     │            │      │ avg 128 bpm│
 │            │     │  [ End ]   │      │ [ Done ]   │
 └────────────┘     └────────────┘      └────────────┘
```

## 4. How the Watch workout and the phone workout meet

One gym visit must be one workout in Health. The Watch's is the better one (real start, end, heart rate, energy), so **the Watch wins** and the phone stands down.

**Watch side (this branch):** every Watch workout carries metadata `vekt.source = "watch"`. It never sets `HKMetadataKeySyncIdentifier`: the Watch doesn't know the user, gym or day, and a later phone rewrite with the same sync id would replace the workout that holds the heart rate.

**Phone side (`claude/apple-health-315d21`, `src/health/` + `VektHealthPlugin.swift`):**

1. **Skip:** before writing a session window `[start, end]`, query `HKWorkoutType` workouts with `activityType == .climbing` whose interval overlaps the window. If any of them has no `vekt:` sync identifier (a VEKT Watch workout, `vekt.source == "watch"`, or Apple's own Workout app Climbing workout, or any other app's), don't write. Ledger: `written[syncId] = { start, end, version, skipped: 'watch' }`.
2. **Retract:** if the phone already wrote the session and a matching non-phone climbing workout appears later (the Watch syncs late, or the climber started it after the phone's 60-minute write), delete the phone's own workout (`HKHealthStore.delete` on the sample found by its sync id; the app may delete what it wrote) and mark the ledger the same way. Check on every run, for sessions in the ledger from the last 48 hours.
3. **Overlap:** any overlap counts. A Watch workout shorter than the VEKT window still wins: two workouts for one visit is the worse outcome.
4. **Permission:** to see workouts the phone didn't write, the phone must ask to **read** `HKObjectType.workoutType()` too (`read: [heartRate, workoutType]`). Whether a workout saved by the embedded Watch target counts as the phone app's own (same app family, readable with share-only access) is not settled by the headers; it is checked in the paired simulators on this branch (§6) and the result is written here. Asking for read either way is the safe choice, and the usage string already covers reading.
5. **Heart rate row (§7 of the Health design):** unchanged. It reads heart rate samples in the window; Watch samples are there either way.

Message sent to the phone session with this rule on 2026-12-06. Built there in mathewbudnik/vektclimb#38 (`5b60763`, fix `a553302`): any climbing workout whose sync id does not start with `vekt:` wins, so the Watch must never set a `vekt:` sync id (it sets none).

## 5. Owner to-do (Apple account)

| Step | Who |
|---|---|
| Register App ID `com.vektclimb.app.watchkitapp` (explicit) with the **HealthKit** capability | 👤 owner |
| HealthKit capability also on `com.vektclimb.app` (Health PR) | 👤 owner |
| Signing team on the `VEKTWatch` target (Automatic), a watchOS provisioning profile | 👤 owner |
| App Store Connect: the Watch app ships inside the iOS build; add Watch screenshots (one size, e.g. 46 mm) and mention HealthKit in the review notes | 👤 owner |
| TestFlight on a real Watch: start, climb 10 min, end, see it in Fitness | 👤 owner |

## 6. Testing

- Build: `xcodebuild -scheme VEKTWatch -destination 'generic/platform=watchOS Simulator'` and the App scheme for the iOS Simulator (the embed must not break it).
- Unit: the pure parts (elapsed-time formatting, bpm/kcal formatting) in a small test target if cheap; otherwise covered by the simulator check.
- Paired watchOS + iOS Simulator: start on the Watch, wait for heart rate, end, see the summary, then the Climbing workout in the phone's Health app (Browse → Activity → Workouts). Screenshots of each. If Health sync between paired simulators doesn't happen, say so plainly.

## 7. Left to the builder

- Exact SwiftUI layout and copy on the three screens, within §3.
- Whether the summary's avg heart rate comes from the builder's statistics (yes, `averageQuantity()`) or a query.
