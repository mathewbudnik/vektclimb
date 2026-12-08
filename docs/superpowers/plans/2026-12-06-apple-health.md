# Apple Health Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the iOS app, write each VEKT gym session to Apple Health as an indoor Climbing workout, and show Health's heart rate on your own session page, behind an opt-in switch.

**Architecture:** A local Capacitor plugin in the App target (`VektHealth`, Swift) does the HealthKit calls. Web code in `apps/web/src/health/` decides which sessions are due (pure functions), keeps an on-device ledger in `@capacitor/preferences`, and renders the switch and the heart-rate row. The worker only adds the check-in window (`seenFrom`/`seenTo`) to `/api/me/sessions`.

**Tech Stack:** Capacitor 9, Swift/HealthKit, React 19, vitest, Hono + D1.

**Spec:** `docs/superpowers/specs/2026-12-06-apple-health-design.md`

## Global Constraints

- Health data (status, ledger, heart rate) never goes to the worker. No `fetch` carries it.
- No HealthKit prompt at launch: `requestAuthorization` runs only from the switch.
- Every Health import is dynamic and behind `isNative()`; the web build loads none of it.
- Minimum window 10 minutes; due 60 minutes after end; backfill cut-off `since − 24 h`.
- Sync id `vekt:{userId}:{gym}:{day}`; the version starts at 1 and goes up by 1 on each changed window.
- Don't edit the log sheet, wall sheet, Map HUD, Crew or Settings, except the one Settings Section insert in the last task.

## Review Focus

- A session with no check-in and a single send: no workout (window 0 min). Test in Task 2.
- A session that grows after it was written: rewritten with version 2, not a second workout. Test in Task 2.
- A session that shrinks (an ascent deleted): the window changes, so version 2 with the smaller window. Test in Task 2.
- Signed out (401 from `/api/me`): the sync does nothing and doesn't throw. Test in Task 3.
- Two sync runs overlapping (start + foreground at once): one write per session. A single in-flight promise guard, tested in Task 3.

---

### Task 1: Worker: check-in window on `/api/me/sessions`

**Files:**
- Modify: `packages/shared/src/api.ts` (`SessionSchema`: `seenFrom: z.number().optional()`, `seenTo: z.number().optional()`)
- Modify: `apps/worker/src/routes/sessions.ts` (one query on `visits` for the window, keyed `{slug}|{local_day}` like the tries)
- Test: `apps/worker/test/sessions-route.test.ts`

- [ ] Test `it('adds the check-in window when there was a visit')`: insert `visits (user, 'sst', day, first, last)`; expect `seenFrom === first`, `seenTo === last` on that session, and both `undefined` on a session with no visit.
- [ ] Run `npx vitest run test/sessions-route.test.ts` in `apps/worker`: FAIL.
- [ ] Implement; run: PASS. Typecheck `npm run typecheck -w @vekt/worker`.
- [ ] Commit `feat(sessions): check-in window on /api/me/sessions for Apple Health`.

### Task 2: Pure rules (`apps/web/src/health/rules.ts`)

**Interfaces — Produces:**
- `type Ledger = { on: boolean; since: number; written: Record<string, { start: number; end: number; version: number }> }`
- `const EMPTY_LEDGER: Ledger`
- `windowOf(s: Pick<PlayerSession,'start'|'end'|'seenFrom'|'seenTo'>): { start: number; end: number }`
- `syncIdOf(userId: string, gym: string, day: string): string`
- `type Due = { syncId: string; start: number; end: number; version: number; gym: GymSlug }`
- `dueWorkouts(sessions: PlayerSession[], userId: string, ledger: Ledger, now: number): Due[]`
- `heartWindow(d: Pick<SessionDetail,'id'|'startAt'|'minutes'|'climbs'>, ledger: Ledger): { start: number; end: number } | null` (ledger window by sync id from `parseSessionId(d.id)`, else min/max of `startAt`, climb `at`, `startAt + minutes·60000`; null under 10 min)

- [ ] Tests in `rules.test.ts`: window uses visit when wider; one-send no-visit day is skipped; due only when `now − end ≥ 60 min`; skipped when `end < since − 24h`; skipped when `on` is false; unchanged written session not due; grown session due with version 2; shrunk session due with version 2; `heartWindow` prefers the ledger.
- [ ] Run, FAIL; implement; PASS.
- [ ] Commit `feat(health): rules for which sessions go to Apple Health`.

### Task 3: Bridge + sync runner (`bridge.ts`, `sync.ts`)

**Interfaces — Produces:**
- `bridge.ts`: `type HealthStatus = 'unavailable'|'notDetermined'|'authorized'|'denied'`; `healthStatus(): Promise<HealthStatus>` ('unavailable' on the web); `requestHealth(): Promise<HealthStatus>`; `saveWorkout(w: Due & { brand: string }): Promise<void>`; `heartRate(w: {start,end}): Promise<{ avg?: number; max?: number }>`. `registerPlugin('VektHealth')` from `@capacitor/core`, only reached behind `isNative()`.
- `ledger.ts`: `readLedger(): Promise<Ledger>`, `writeLedger(l: Ledger): Promise<void>` (Preferences key `vekt.health`).
- `sync.ts`: `syncHealth(now?: number): Promise<number>` (count written; one in-flight run shared); `installHealthSync(): void` (start + `visibilitychange` visible; no-op on the web); `setHealthOn(on: boolean): Promise<HealthStatus>` (on: request, then `since = now` only the first time it's switched on, run a sync).
- [ ] Tests in `sync.test.ts` with mocked bridge/ledger/fetch: writes due sessions and records versions; 401 on `/api/me` → 0, no throw; status not 'authorized' → 0; two concurrent calls → one save per session; brand is the gym name.
- [ ] Run, FAIL; implement; PASS. Wire `installHealthSync()` in `main.tsx` after the shim.
- [ ] Commit `feat(health): sync VEKT sessions to Apple Health on the phone`.

### Task 4: Swift plugin + project files

**Files:** Create `apps/web/ios/App/App/VektHealthPlugin.swift`; modify `CapacitorView.swift` (register), `App.entitlements`, `Info.plist` (both usage strings, spec §3), `App.xcodeproj/project.pbxproj` (file + `HealthKit.framework`).

- `CAPBridgedPlugin`, `jsName = "VektHealth"`, methods `status`, `requestAuthorization`, `saveWorkout`, `heartRate` as in spec §3. Times are JS ms; `Date(timeIntervalSince1970: ms/1000)`.
- [ ] `xcodebuild -project apps/web/ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -configuration Debug build`: BUILD SUCCEEDED.
- [ ] Commit `feat(ios): VektHealth plugin writes climbing workouts and reads heart rate`.

### Task 5: Switch + heart-rate row

**Files:** Create `apps/web/src/health/HealthSettings.tsx`, `HeartRateRow.tsx` (+ tests); modify `apps/web/src/sessions/SessionPage.tsx` (one `<HeartRateRow detail={detail} />` under the stats, own session only).

- Copy from spec §5. Denied note: "Health access is off for VEKT. Turn it on in the Health app: Sharing → Apps → VEKT." Row text: "Heart rate" / "avg 132 · max 171 bpm".
- [ ] Tests: on the web `HealthSettings` renders nothing; status 'denied' shows the note; toggling on calls `setHealthOn(true)`; `HeartRateRow` renders nothing off-native, nothing with no samples, the row with samples.
- [ ] Commit `feat(health): Apple Health switch and heart rate on your session page`.

### Task 6: Settings insert (separable)

- [ ] `<Section title="Apple Health"><HealthSettings /></Section>` after Notifications in `apps/web/src/screens/Settings.tsx`, only when `isNative()` (the component also hides itself). Coordinate with `strava-pass-rest`.
- [ ] Commit `feat(settings): Apple Health row`.

### Task 7: Verify and hand over

- [ ] `npm run typecheck` and `npm test` at the root.
- [ ] Browser (dev server, 390 px): Settings has no Health row, no Health chunk loaded, console clean.
- [ ] Simulator: local worker, sign in, seed a session ≥ 60 min old, turn the switch on, allow, see the Climbing workout in Health; add a heart-rate sample in Health and see the row. Screenshots.
- [ ] Docs: spec §6 status, iOS spec §6/§10 owner to-do, `docs/STATUS.md`.
