# Apple Watch session mode — plan

Spec: `docs/superpowers/specs/2026-12-06-apple-watch-session-design.md`.

1. **Watch sources** in `apps/web/ios/App/VEKTWatch/`: `VEKTWatchApp.swift` (entry), `WorkoutManager.swift` (session + builder + delegates), `ContentView.swift` (Start / Live / Summary), `Format.swift` (elapsed, bpm, kcal), `Info.plist`, `VEKTWatch.entitlements`, `Assets.xcassets` (AppIcon 1024). → verify: files compile in step 2.
2. **Target in `project.pbxproj`**: new `VEKTWatch` native target (Sources, Frameworks, Resources, Debug/Release configs with `SDKROOT = watchos`, `WATCHOS_DEPLOYMENT_TARGET = 10.0`), plus on `App` only an Embed Watch Content copy phase and a target dependency. Shared scheme `VEKTWatch.xcscheme`. → verify: `xcodebuild -scheme VEKTWatch -sdk watchsimulator build` and `xcodebuild -scheme App -destination 'generic/platform=iOS Simulator' build` both succeed.
3. **Paired simulators** (needs the watchOS runtime): create an iPhone + Apple Watch pair (not the booted shared iPhone), install the iOS app (with the Watch app embedded) and the Watch app, start a workout, see heart rate, end it, open Health on the phone. → verify: screenshots in `docs/screenshots/watch/`.
4. **Write the result of the §4 permission question into the spec**, tell the phone session.
5. **PR** into main, not merged; owner to-do from spec §5 in the body; send the PR number to the main session.
