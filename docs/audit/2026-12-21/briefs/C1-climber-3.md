# Fix brief C1-climber-3

17 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## fe-climber-7 (medium, effort M)
**No error boundary and no styled error page; a sheet chunk that fails to load stays failed**

- File: `apps/web/src/mapfirst/registry.ts:25`
- What goes wrong: A: any throw while rendering a sheet is caught only by the router's root boundary (router.tsx:365 sets no defaultErrorComponent), which replaces the whole app, map included, with TanStack's unstyled 'Something went wrong' text and no Reload. B: an installed web app or tab left open across a deploy, or signal dropping before the idle warm-up: the sheet's import rejects, React.lazy caches the rejection, and that sheet throws on every open until a full reload (public/sw.js caches nothing). Route chunks reload themselves once in this case; the registry's sheets do not.
- Suggested fix: Set defaultErrorComponent to a PlainPage with 'Reload' and 'Open the map'. Wrap RouteSheet in SheetHost.tsx:133 in an error boundary keyed by the sheet key that shows 'Couldn't open this. Try again' in a GlassSheet. Make the registry build a new lazy after a failed warm, and reload once on vite:preloadError.
- Second reader's note: Traced. The only class boundary in src is profile/dna/ClimberDna.tsx:37; there is no errorComponent, defaultErrorComponent or vite:preloadError listener anywhere. TanStack's Matches.tsx:104-121 wraps everything in its global CatchBoundary with the stock ErrorComponent, so a throw in any sheet (drawn inside Root via MapScreen) replaces the whole app with the unstyled default. registry.ts:25 builds one React.lazy per sheet; preloadSheets swallows a failed warm, the next open runs the lazy's loader once, and if that import rejects React caches the rejection, so every later open throws until reload. public/sw.js not opened, so the 'caches nothing' clause is the finder's. Most likely trigger is signal dropping before the idle warm-up finishes.

## fe-climber-2 (medium, effort S)
**Sign-out leaves the last player's data in the query cache; per-player queries are not keyed by player**

- File: `apps/web/src/mapfirst/sheets/SettingsSheet.tsx:254`
- What goes wrong: Player A signs out in Settings. Only the email query is removed and /api/me refreshed (session.ts:14-15 removes my-climbs, projects and spray on a 401). The map keeps drawing A's sent marks because screens/Map.tsx:492 uses sent.data with no signed-in check and a disabled query still returns cached data. Player B then signs in by email code or the native Apple/Google sheet (no page reload): the You sheet, Sessions and Inbox first paint A's cached rows under keys ['profile'], ['sessions'], ['weeks'], ['inbox', gym], ['sent', gym], ['progress'], and keep them if B's fetch fails.
- Suggested fix: On sign-out, on account delete and whenever me.data.id changes, remove every query except ['gym', *] and ['auth-providers'] (or qc.clear() then refetch me). Guard sentOnMap with signedIn as the filter already is, and reset the map log's localSent on a player change.
- Second reader's note: Traced. No qc.clear, no reload, and the only removeQueries on sign-out are ACCOUNT_EMAIL_KEY (SettingsSheet.tsx:254) and my-climbs, projects, spray on a 401 (session.ts:14-16). Keys ['sent',gym], ['profile'], ['sessions'], ['weeks'], ['progress'], ['inbox',gym] carry no player id. Map.tsx:492 builds sentOnMap from sent.data with no signedIn guard, and a disabled query still returns cached data, so A's ticks stay drawn after sign-out (Map.tsx:747, 754). Email-code and native sign-in only call refresh() (Onboarding.tsx:288-289, 402-403). Qualifier: main.tsx:15 uses default gcTime, so the unobserved profile, sessions and inbox entries are dropped about 5 minutes after their sheet closes; the ['sent', gym] entry is always observed by the map and is the durable part.

## fe-climber-21 (medium, effort S)
**A sign-out that fails still closes Settings as if it worked**

- File: `apps/web/src/mapfirst/sheets/SettingsSheet.tsx:248`
- What goes wrong: No signal or a 5xx. Tap Sign out. The handler is try { await signOut() } finally { ...; onSignedOut() } with no catch, so the row says 'Signing out', then the sheet closes with no message. The session cookie is still valid: the next person on a shared phone is signed in as the first. The rejected promise is also unhandled.
- Suggested fix: Catch the error, keep the sheet open and show 'Couldn't sign out. Try again.' as screens/Restore.tsx does for its own sign-out. Call onSignedOut only on success.
- Second reader's note: Traced. SettingsSheet.tsx:250-258 is try { await signOut() } finally { removeQueries; await refresh(); setBusy(false); onSignedOut() } with no catch. post() throws ApiError on a non-OK answer and fetch throws on no network (session.ts:60-70). SheetRow passes onTap straight to onClick (sheetKit.tsx:310), so the rejection is unhandled. In Settings onSignedOut is onClose (SettingsSheet.tsx:86), so the sheet closes with no message while the cookie is still valid. Second call site you/MapFirstAccount.tsx:32 passes a no-op, so there the row just resets to 'Sign out' with no message.

## native-ready-11 (medium, effort S)
**Setter push is not released at sign-out, account deletion or purge**

- File: `apps/web/src/native/push.ts:101`
- What goes wrong: A setter turns on setter push in the app (never climber push) and signs out, or hands the phone on. releaseNativePush returns at once because no climber token is saved, so the device stays registered with APNs and the setter_push_subs row stays; the next person on that phone gets the setter's notices. On the server, purge.ts (table list at line 19) never removes setter_push_subs, setter_push_prefs or setter_staff.user_id, and setter/notify.ts:84-86 sends without checking the account is deleted.
- Suggested fix: Release the setter token at sign-out too; add the two tables to the purge and null setter_staff.user_id; skip deleted accounts in pushNotices.
- Second reader's note: native/push.ts:99-101 returns when no climber token is saved, and nothing else in the sign-out path touches the setter list. purge.ts OWN_TABLES (lines 19-24) and the batch (through line 196) never touch setter_push_subs or setter_push_prefs, and migration 0046 gives those tables no foreign key to cascade. setter/notify.ts:82-97 sends to every sub of setter_staff.user_id with no deleted check. Narrowing: when climber push is also on, sign-out does call push.unregister(), which stops delivery on that device; the gap is the setter-only case and the leftover rows after deletion.

## fe-climber-14 (low, effort S)
**Escape while typing a comment pops the page or closes the sheet and drops the draft**

- File: `apps/web/src/mapfirst/SheetHost.tsx:121`
- What goes wrong: Desktop: typing in the climb comments box or an inbox reply and pressing Escape (also used to cancel IME input). None of the Escape handlers (here, climbsheet/ClimbSheet.tsx:349, you/SheetPages.tsx:113, settings/sheetStack.tsx:38) checks e.isComposing or whether focus is in a text field with text, so the page pops or the sheet closes and the text is gone.
- Suggested fix: In those handlers return when e.isComposing; when the target is a textarea or input holding text, blur it first and only close on the next Escape.
- Second reader's note: Traced. None of the Escape handlers look at the event target or isComposing: SheetHost.tsx:121, ClimbSheet.tsx:349, SheetPages.tsx:113, sheetStack.tsx:38, feed/glass/parts.tsx:292. grep for isComposing in src finds nothing, and no composer stops Escape itself. Desktop only. The IME part depends on the browser (Chrome reports key 'Process' during composition, so it mostly bites in Safari and Firefox).

## fe-perf-9 (low, effort S)
**The idle preload fetches sheets the climber cannot open**

- File: `apps/web/src/mapfirst/registry.ts:54`
- What goes wrong: preloadSheets (called from router.tsx:185) warms all nine sheet chunks for everyone. The feed is parked in the live build, and a signed-out visitor cannot open inbox, projects, session or settings. A first-time visitor on mobile data downloads the feed sheet and its cards for nothing, and until fe-perf-1 is fixed each of the nine is re-checked on every later open.
- Suggested fix: Skip the feed sheet when PARKED.feed, and warm the signed-in sheets only once /api/me shows someone is signed in.
- Second reader's note: registry.ts:54-56 warms all nine sheets with no condition, and router.tsx:185 calls it at idle for every climber path. The feed is parked on live (parked.ts: extras off unless ?extras=1; router.tsx:276 redirects /feed home), yet dist has a FeedSheet-rr0Jw3Gq.js chunk that Map's loader fetches with its own dependency list. Idle-time only, so it never delays the map; the cost is wasted data for a first visit and extra revalidations later.

## native-ready-10 (low, effort S)
**No build or version is visible in the app or sent to the server**

- File: `apps/web/src/mapfirst/sheets/SettingsSheet.tsx:174`
- What goes wrong: A tester reports a bug from TestFlight build 9 while the worker has since been redeployed. Nothing in Settings shows a build, requests carry none, and the three version numbers (1.0, 1.0, 0.0.1) never change, so the report cannot be tied to a commit on either side.
- Suggested fix: Inject VITE_BUILD (short SHA plus the native build number) at build time, show it as a muted line under About and legal, and send it as an x-vekt-build header from native/shim.ts. The Settings line is a small visible addition.
- Second reader's note: No VITE_BUILD, build header, App.getInfo or version string anywhere in apps/web/src, vite.config.ts or the worker; SettingsSheet.tsx ends at About and legal with no build line. Real gap for tying tester reports to a commit, but lowered to low: nothing misbehaves for a user, and adding the Settings line is a visible change the owner should okay.

## native-ready-23 (low, effort S)
**Apple token revocation at deletion depends on a best-effort step that leaves no trace**

- File: `apps/web/src/native/social.ts:61`
- What goes wrong: The post of Apple's authorization code after sign-in fails (network blip, Apple refusing the exchange). The client swallows it and the server logs and returns 204. At deletion apps/worker/src/routes/privacy.ts:53 finds no refresh token and revokes nothing, and the log line is not kept (native-ready-4). Apple asks for revocation when an account is deleted.
- Suggested fix: Keep the logs (native-ready-4) and retry the code post once while the code is still valid, or surface a count of Apple accounts without a refresh token on /admin/reports.
- Second reader's note: native/social.ts:61 posts the Apple authorization code with `.catch(() => {})`, and routes/privacy.ts:53-61 revokes only when account.refresh_token is present, returning silently otherwise. I did not read the server's /api/auth/apple/code handler, so the '204 and a log line' detail is taken from the finder; the client-side swallow and the silent skip at deletion are verified.

## style-22 (low, effort S)
**Two old-look dialogs still appear in the map-first app**

- File: `apps/web/src/push/PushAskSheet.tsx:45`
- What goes wrong: The push ask (opened from screens/Map.tsx:942 after the tick screen, in both modes) is bg-tile with a hairline border, no grabber, and a bg-fg/40 scrim, which is a light-grey veil on a dark app. gym/GymFirstRun.tsx:49 in glass mode borrows the sheet's class but is not a GlassSheet (no grabber, no drag).
- Suggested fix: Render both through GlassSheet with the kit's scrim.
- Second reader's note: Code is as described. push/PushAskSheet.tsx:38-45 is a bg-fg/40 scrim (a light veil: --fg is #F2F2F3) over a bg-tile section with border-hair-strong and no grabber; gym/GymFirstRun.tsx:48-49 in glass mode is a plain div with the .vekt-glass-sheet class, not a GlassSheet (no grabber, no drag). Reachability: GymFirstRun is mounted at router.tsx:207 for everyone. The push ask is rendered unconditionally at screens/Map.tsx:942 but only fires after a tick moment, and pendingTick is set only when gameOn (Map.tsx:265), so it can appear at Silver Street and never at Memorial or Katy. Whether the map-first quick-log path at Silver Street still ends in TickMoment needs one browser check (log a send at SST signed in with push not yet granted).

## sec-platform-13 (low, effort S)
**Test and prototype pages are reachable on the live site (not shipped features)**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: /lab/world and /lab/halftone-map are registered in production (router.tsx:351-352; the other lab, mastery-proto and dna-spike routes are DEV-only), and apps/web/public/locate.html (a location test page that asks for the phone's position) ships as a static file. Anyone who types the address gets an unpolished page on vektclimb.com. They are lazy chunks, so they do not weigh on first load.
- Suggested fix: Put the two lab routes behind import.meta.env.DEV like their neighbours; move locate.html out of public/.
- Second reader's note: router.tsx:351-352 register /lab/world and /lab/halftone-map with no import.meta.env.DEV test, unlike lines 349, 350 and 353. router.tsx:189 only strips the app shell for /lab/ paths; it does not redirect in production. apps/web/public/locate.html ships as a static file; it is marked noindex and its own comment says nothing is saved or sent. Both lab screens are lazy chunks (router.tsx:71-72), so first load is not heavier. Polish and housekeeping, not a security hole.

## fe-climber-17 (low, effort S)
**Sheet paths still carry the old pages' lazy route components, which are never drawn**

- File: `apps/web/src/router.tsx:309`
- What goes wrong: /profile, /climb/$id, /session/$id, /climber/$id, /inbox, /projects, /lists, /lists/$id, /gym/$slug, /settings and /settings/delete keep their lazyRouteComponent, while the map-first shell does not render the outlet on these paths. As I understand the router (not confirmed in its source), it fetches the matched route's chunk on navigation and on intent preload, so the first tap on a climb downloads the old ClimbScreen chunk on gym signal for nothing.
- Suggested fix: When mapFirstOn(), register those routes with component: () => null.
- Second reader's note: Confirmed in the router source: router-core/src/load-client.ts:46 calls route.options.component.preload() while loading a match, and lazyRouteComponent sets .preload to the import (react-router/src/lazyRouteComponent.tsx:84). So /climb/$id, /session/$id, /climber/$id, /inbox, /projects, /lists, /lists/$id, /gym/$slug, /settings and /settings/delete each fetch their old page chunk on navigation or intent preload though the shell never draws the outlet there. Correction: /profile is not affected (its component is an arrow wrapper with no .preload, router.tsx:309) and /you returns null. The sheet still opens at once because SheetHost reads s.location; the cost is wasted bytes.

## fe-climber-18 (low, effort S)
**Two lab prototypes open in production**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: /lab/world and /lab/halftone-map have no import.meta.env.DEV guard, unlike /mastery-proto, /dna-spike and /lab/preview/$name next to them. Anyone with the address opens an unfinished prototype on the live site. They are lazy chunks and no live file imports from lab/, so there is no bundle cost until opened.
- Suggested fix: Wrap both routes in the same DEV guard.
- Second reader's note: Traced. router.tsx:351-352 register /lab/world and /lab/halftone-map with no import.meta.env.DEV guard, unlike the three routes around them; the Shell lets /lab/ paths through bare (router.tsx Shell early return), and neither lab file gates itself on DEV. Both are lazyRouteComponent chunks (router.tsx:71-72) and no non-lab file imports from lab/, so no bundle cost until opened.

## fe-perf-13 (low, effort S)
**Two lab prototypes are reachable on the live site (not shipped work)**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: /lab/world and /lab/halftone-map are registered in every build, unlike /mastery-proto, /dna-spike and /lab/preview/*, which are behind import.meta.env.DEV. Anyone who types the address on vektclimb.com gets a throwaway prototype. They are lazy chunks, so they do not weigh on the first load; lab/world/sst-gym.json (111 KB) rides only in those chunks. Listed once as not shipped; not reviewed further.
- Suggested fix: Gate both routes with import.meta.env.DEV, which also drops their chunks and the JSON from the production build.
- Second reader's note: router.tsx:351-352 register /lab/world and /lab/halftone-map with no DEV guard, and the Shell passes /lab/ paths straight to the outlet (router.tsx:189). dist has HalftoneMap-*.js (137 KB), World-*.js and sst-gym-*.js (104 KB); the entry chunk names sst-gym only in the lazy dependency list for those two lab chunks, so it is not in the first load, as the finder says. Addition: gating a route is not enough to drop its chunk. MasteryProto-*.js (38 KB) and DnaSpike-*.js are in the production dist even though their routes are DEV-gated, because the lazy(() => import(...)) at router.tsx:68 and :94 are unconditional. Gate the imports too.

## style-23 (low, effort S)
**Two prototype routes are reachable in production**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: /lab/world and /lab/halftone-map have no import.meta.env.DEV guard, unlike /mastery-proto, /dna-spike and /lab/preview around them. Typing the address on the live site opens a prototype with mock data. They are lazy chunks, so first load is not affected. Separately, ?mapfirst=0 still brings back the whole old app (tab bar, old pages) in production.
- Suggested fix: Wrap the two routes in the DEV check; decide whether ?mapfirst=0 should still work on the live build.
- Second reader's note: router.tsx:351-352 register /lab/world and /lab/halftone-map with no import.meta.env.DEV guard, while lines 349, 350 and 353 are guarded, and neither lab component gates itself (no DEV/PROD check in lab/world/World.tsx or lab/halftone-map/HalftoneMap.tsx). Both are lazyRouteComponent chunks (router.tsx:71-72), so first load is unaffected. ?mapfirst=0 is also real: map/mapFirst.ts:9-18 honors and stores it on any build, bringing back the old app.

## motion-17 (low, effort S)
**Two lab prototypes are routed in production**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: Anyone who opens /lab/world or /lab/halftone-map on the live site gets a prototype: the two routes have no DEV gate (the three round them do). They are lazy chunks, so the first load is not heavier, and no shipped file imports from lab/. The MasteryProto and DnaSpike lazy imports (:68, :94) sit outside the DEV check, so their chunks are probably still built and never loaded.
- Suggested fix: Gate both routes with import.meta.env.DEV and move the two lazy imports inside the same check.
- Second reader's note: router.tsx:351-352 registers /lab/world and /lab/halftone-map with no import.meta.env.DEV gate, while :349, :350 and :353 are gated; :189 also treats /lab/ paths as shell-less. Both are lazyRouteComponent chunks (:71-72), so they do not weigh on first load. The lazy() consts at :68 and :94 sit outside the DEV check; whether their chunks are still emitted depends on the bundler and was not checked (no build run). Not a motion issue, but real.

## native-ready-24 (low, effort S)
**Two lab prototypes and a test page are reachable in production**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: /lab/world and /lab/halftone-map have no import.meta.env.DEV gate, unlike the routes around them, so they open on the live site and in the app. The checked-out dist/assets also holds DnaSpike and MasteryProto chunks, so the dev gate on those routes is not removing their code. All are separate lazy chunks (first load unaffected) but ship in the app bundle. apps/web/public/locate.html, a location test page, is served at /locate.html. Not shipped work; listed once.
- Suggested fix: Put the two lab routes and the lazy imports behind the same DEV gate; delete or move locate.html.
- Second reader's note: router.tsx:351-352 register /lab/world and /lab/halftone-map with no import.meta.env.DEV gate, unlike lines 349, 350 and 353. The checked-out apps/web/dist/assets contains DnaSpike, MasteryProto, World and HalftoneMap chunks: the module-scope lazy() calls at router.tsx:68 and 94 keep those imports alive even though their routes are dev-only. apps/web/public/locate.html exists and is served as a static file.

## hygiene-9 (low, effort S)
**Two lab prototypes are open on the live site**

- File: `apps/web/src/router.tsx:351`
- What goes wrong: Anyone opening vektclimb.com/lab/world or /lab/halftone-map gets a throwaway prototype with no app shell. Lines 349, 350 and 353 gate the other prototypes behind import.meta.env.DEV; these two are not. 19 lab files (about 7,100 lines) are built and shipped as lazy chunks. They are not in the first load.
- Suggested fix: Wrap both routes in the same `import.meta.env.DEV ? [...] : []` as their neighbors, so the lab folder drops out of the production build.
- Second reader's note: router.tsx:351-352 register /lab/world and /lab/halftone-map with no import.meta.env.DEV gate, while 349, 350 and 353 are gated; both are lazyRouteComponent imports (router.tsx:71-72) so they build as separate chunks and are not in first load. router.tsx:189 gives /lab/ paths no app shell. No shipped (non-lab) file imports from src/lab, so gating them does drop lab/world and lab/halftone-map from the build. Lab has 31 files, not 19. Harmless prototypes reachable only by typed URL: low, not medium.

