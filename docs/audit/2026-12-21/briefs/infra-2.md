# Fix brief infra-2

12 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## be-perf-4 (medium, effort S)
**Hashed JS and CSS files are re-checked with the server on every app open (no _headers file)**

- File: `apps/worker/wrangler.jsonc:7`
- What goes wrong: No _headers file exists in apps/web/public or anywhere in the repo. Cloudflare serves static assets with Cache-Control: public, max-age=0, must-revalidate by default, so each open of the site or installed PWA sends a conditional request per /assets/*-hash chunk and waits for a 304 before using it. Not verified on the live site (no network calls allowed); the native shells load bundled files and are not affected.
- Suggested fix: Add apps/web/public/_headers with: /assets/* then Cache-Control: public, max-age=31536000, immutable. Leave index.html on the default. Check one /assets/ response header after the next deploy.
- Second reader's note: No _headers file exists anywhere in the repo (find returned nothing) and wrangler.jsonc assets block sends only /api/* to the Worker, so static files get Cloudflare's default revalidate-every-time header; sw.js does no asset caching. The live header itself was not checked: curl -I on one /assets/*.js chunk settles it. WARNING on the fix: apps/web/public/assets/ holds unhashed files (helix-mini, sprites) that Vite copies into the same /assets/ folder as the hashed chunks. A blanket '/assets/* immutable' rule would pin those unhashed files for a year. The rule must target only hashed names or those public files must move first.

## fe-perf-1 (medium, effort S)
**Hashed JS and CSS are re-checked with the server on every open (no _headers file)**

- File: `apps/worker/wrangler.jsonc:6`
- What goes wrong: apps/web/public has no _headers file, and Cloudflare serves Worker static assets with 'Cache-Control: public, max-age=0, must-revalidate' by default; the service worker caches nothing by design. A climber opening the app a second time sends a conditional request for the entry chunk, each vendor chunk (react, tanstack, motion, gsap, zod), the stylesheet and then the nine idle-preloaded sheet chunks, and waits for each 304 before the file is used. On gym Wi-Fi that is a round trip per file before the map starts. Same for the mini-helix frames and halftone photos.
- Suggested fix: Add apps/web/public/_headers with a long immutable Cache-Control for Vite's hashed files. Careful: public/assets/helix-mini and public/assets/sprites also sit under /assets/ and are not hashed, so move them out of /assets/ first or give them their own shorter rule. Leave index.html at max-age 0. Needs a deploy to take effect (owner's yes).
- Second reader's note: Repo side is settled: no _headers in apps/web/public or in the built apps/web/dist; wrangler.jsonc run_worker_first is only /api/*, so the Worker cannot add headers to assets; public/sw.js has no fetch handler and caches nothing. The max-age=0, must-revalidate default is Cloudflare's documented behavior for Worker static assets; I did not check live response headers (no network allowed). Two corrections: (1) it is worse in count than stated: the production-flag build in apps/web/dist/index.html modulepreloads 72 JS chunks plus 4 stylesheets, so each open revalidates about 76 files before the idle sheet preloads; (2) it is milder per file than stated: over HTTP/2 the 304s run in parallel, so the cost is roughly one or two extra round trips plus header overhead, not one round trip per file in sequence. The fix warning about unhashed files under /assets/ (helix-mini, sprites) is correct and matters. Native apps load from disk and are not affected.

## hygiene-5 (low, effort S)
**multi-gym-fixes.spec.ts:22 and :50 fail from a hard-coded origin and test legacy-only UI**

- File: `apps/web/e2e/multi-gym-fixes.spec.ts:8`
- What goes wrong: `stateAt` hard-codes origin `http://localhost:4173`. On any other port the stored gym is not applied, the app shows Silver Street, and `[data-gym-missing]` (line 25) or the Memorial replay (line 67) never appears. Both tests also assert things the live shell never draws: the bell in the old map header (screens/Map.tsx:1000, after the map-first return at 959) and the since-last-visit replay (Map.tsx:873, `gameOn && !mapFirst`). The test is wrong, not the app.
- Suggested fix: Build the origin from the project's baseURL (a `test.use(({ baseURL }) => ...)` fixture). If either still fails on 4173, trace it before touching app code. Move the file into the legacy project from hygiene-1.
- Second reader's note: Partly right, cause wrong. multi-gym-fixes.spec.ts:8 does hard-code http://localhost:4173, but playwright.config.ts:10,15,28 hard-codes the same port with --strictPort, so on any run the config allows the origin matches and cannot be why the two tests fail. The real cause of the standing failures (STATUS:14) is not shown by reading; run them alone with a trace. True parts: line 26 asserts the inbox bell from the old header (Map.tsx:1000, after the map-first return at 959) and line 50's test needs SinceLastVisit (Map.tsx:873, `gameOn && !mapFirst`), so both cover legacy-only UI. Also note [data-gym-missing] exists only in GymPage.tsx:248, CrewSettings.tsx:171 and Tv.tsx:261, so line 25's expectation depends on which screen '/' renders. Test hygiene only: low.

## be-perf-15 (low, effort S)
**Early-fetch preloads the app never uses: /state at game-off gyms and /api/me when signed out**

- File: `apps/web/index.html:31`
- What goes wrong: The page always preloads /api/gyms/:slug/state, but Map.tsx:115 only reads live state when the game is on. At Memorial and Katy each open wastes a Worker + Durable Object request (and wakes that gym's room, see be-perf-8), and the browser logs an unused-preload warning. /api/me is preloaded for signed-out visitors too and answers 401.
- Suggested fix: Skip the /state preload for game-off gyms (inline the same build-time list) and skip /api/me when there is no sign of a session.
- Second reader's note: index.html:30 always preloads /api/me, /api/gyms/:g and /api/gyms/:g/state on '/'. Map.tsx:115 only uses live state when gameOn, so at Memorial and Katy the /state preload is unused and wakes the room (routes/gym.ts:487 has no game check). /api/me is preloaded signed out too. Caveat on the fix: no localStorage sign-in marker was found and the session cookie is likely HttpOnly, so skipping /api/me when signed out needs a new client-side hint; the game-off half is the easy part.

## fe-perf-2 (low, effort S)
**First paint waits on a render-blocking Google Fonts stylesheet**

- File: `apps/web/index.html:81`
- What goes wrong: The cross-origin stylesheet link in the head blocks rendering until fonts.googleapis.com answers (display=swap only covers the font file it then points to). On slow or filtered Wi-Fi, or with Google blocked, the page stays blank until that request answers or times out even though the app's own files have arrived. The same font is already in the repo (@fontsource-variable/bricolage-grotesque) and is bundled for the phone builds via src/native/fonts.ts.
- Suggested fix: Load the bundled font on the web build too (the same CSS import the native build uses, or a preloaded woff2) and remove the three Google link tags and the nativeHtml stripping for them. Same typeface, so no change in look.
- Second reader's note: apps/web/index.html:81 has the cross-origin Google Fonts stylesheet in the head and the built dist/index.html keeps it; only the ios/android modes strip it (vite.config.ts nativeHtml). A pending head stylesheet does block first paint and the module script's run. The bundled font is real: src/native/fonts.ts imports @fontsource-variable/bricolage-grotesque and the web dist already emits bricolage-grotesque-latin-standard-normal-*.woff2 (131 KB). Severity lowered: on a normal network the fonts CSS answers well before the 72 app chunks arrive, so it costs nothing visible; the blank-page case needs Google to be slow or blocked, which is an edge case.

## fe-perf-10 (low, effort S)
**Deep links to a sheet skip the early API calls**

- File: `apps/web/index.html:25`
- What goes wrong: The inline preload of /api/me, /api/gyms/:g and /state only runs when the path is exactly '/'. Map-first draws the map for every sheet path too (router.tsx:180), so a tapped push notification or shared link to /inbox, /you or /climb/x starts the map's three API calls only after the JS has downloaded and run.
- Suggested fix: Run the preload for the sheet paths as well (the same short list as mapfirst/routes.ts) and extend earlyFetch.test.ts to cover them.
- Second reader's note: index.html:25 runs the three preloads only when location.pathname === '/', while router.tsx:180 draws the same MapScreen for every sheet path (sheetOf), so /inbox, /you, /climb/x start those calls only after the JS runs. src/earlyFetch.test.ts exists to extend. Scope note: web only; the native builds strip this script (vite.config.ts), so a tapped push in the iOS/Android app is unaffected.

## responsive-a11y-11 (low, effort S)
**Every screen has the same page title**

- File: `apps/web/index.html:83`
- What goes wrong: <title>VEKT</title> is the only title; nothing in src sets document.title (grep: no hits). Browser tabs, history entries and a screen reader's page name say "VEKT" for the map, a climb, Settings, the setter's Assignment and a spray wall alike, so two open tabs or a Back list cannot be told apart.
- Suggested fix: Set document.title from the route; the sheet headers and SetterShell's title prop already hold the words ("Yellow V3 · VEKT", "Assignment · VEKT setter").
- Second reader's note: index.html has the only <title> (line 82, not 83) and grep for document.title in apps/web/src returns nothing. Matters only for the web build (tabs, history, screen-reader page name); invisible in the Capacitor apps.

## native-ready-22 (low, effort S)
**The store privacy label is thinner than the data collected**

- File: `apps/web/ios/App/App/PrivacyInfo.xcprivacy:21`
- What goes wrong: The manifest declares email, name, user ID, precise location and other user content. It omits fitness data (climbing logs and sessions), body measurements (height and reach), photos or videos (setter media, and beta clips once R2 is on) and the device push token. The App Store Connect answers in docs/testflight.md match the file, so they are thin too.
- Suggested fix: Add the missing data types to the manifest and the App Privacy answers in the same pass as native-ready-1 and native-ready-14.
- Second reader's note: PrivacyInfo.xcprivacy declares exactly five collected types: email, name, user ID, precise location, other user content. No fitness, health/body, photos-or-videos or device-ID entries, while the app stores climbing logs, height and reach, setter media and APNs tokens.

## native-ready-18 (low, effort S)
**The hold-shape model is not part of the app builds**

- File: `apps/web/package.json:12`
- What goes wrong: Only the root deploy script fetches the model (package.json:16); build:ios and build:android do not, and the folder is git-ignored. The app loads the model from its own origin (spray/holdDetector.ts:89), so 'tap a hold to get its shape' in the spray hold editor works in the app only if that worktree deployed first; otherwise it silently finds nothing. When present it adds the model and runtime to the app's size. Not verified that module workers load from capacitor:// at all.
- Suggested fix: Decide which: run `npm run hold-model` inside build:ios/build:android, or load the model from API_BASE in the app.
- Second reader's note: apps/web/package.json:12-13 (build:ios, build:android) never run hold-model; only the root deploy scripts do (package.json:15-16). .gitignore:25 ignores apps/web/public/hold-model/, and spray/holdDetector.ts:89 loads from location.origin, which is the app bundle on native. So the feature is present in an app build only if that worktree fetched the model earlier. Lowered to low: one helper in the spray hold editor quietly does nothing. Whether module workers load from capacitor:// at all needs a device.

## fe-perf-11 (low, effort S)
**About 10 MB of unreferenced images ship in the build and inside both phone apps**

- File: `apps/web/public/tex/grade-plates-sprite.png:`
- What goes wrong: Nothing under apps/web/src or apps/worker/src refers to /tex/ (4.0 MB) or /assets/sprites/ (6.1 MB); the '-light' halftone photos and several others are unused, and paper-grain.png exists twice. Vite copies public/ into dist, so every deploy uploads them and cap sync puts them inside the iOS and Android apps, making the store download larger. No cost on a web page load.
- Suggested fix: Move them out of public/ (to docs or a design folder) once the owner confirms nothing outside the repo links to them. Also remove the stray tracked backup apps/web/src/map/wallTops.ts.bak (not bundled).
- Second reader's note: No file under apps/web/src, apps/worker/src or packages references /tex/, assets/sprites or a -light.jpg; index.html and the public html files do not either. public/tex is 3.9 MB and public/assets/sprites 6.1 MB, both copied into apps/web/dist (dist/tex is there). paper-grain.png exists in public/tex and public/print. public/halftone/README.md itself says the remaining -light files are unused. src/map/wallTops.ts.bak is tracked. No page-load cost; it is upload size and app-store size only.

## sec-platform-1 (low, effort M)
**App shell and static files are served with no security headers (no CSP, frame, referrer, nosniff, HSTS)**

- File: `apps/worker/wrangler.jsonc:10`
- What goes wrong: The Worker only runs for /api/*; HTML, JS and static files come straight from the assets binding and there is no _headers file in apps/web/public. Any script-injection bug in the app (it renders other people's names, comments, FA and crew names) runs uncontained and can call every /api route as the signed-in person. The page can also be framed by any site (limited impact: Lax cookies are not sent in a cross-site frame). HSTS may be added by the zone; not checkable from the repo.
- Suggested fix: Add apps/web/public/_headers: a CSP (default-src 'self'; hashes for the three inline scripts in index.html; style-src/font-src for Google Fonts; connect-src 'self' wss:; frame-ancestors 'none'; what the hold-model runtime needs), X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, HSTS. Ship the CSP report-only first.
- Second reader's note: No _headers or _redirects file is tracked anywhere, and wrangler.jsonc:7-11 sends only /api/* to the Worker, so the HTML and JS get no CSP, frame or referrer header from the repo. Rated low rather than medium: it is defense in depth and I found no injection to contain. The only raw-HTML sinks in shipped code are setter/day/Brackets.tsx:169 (names escaped by plain() at :159, attributes double-quoted) and liquid-glass.tsx:171 (app-built SVG). Framing has little effect because cookies are SameSite=Lax (auth.ts:199). Correction for the fix: index.html has four inline scripts (lines 8, 13, 23, 44), not three. Not checkable from code: whether Cloudflare's asset server or the zone already adds nosniff or HSTS; reading the live response headers would settle that.

## sec-platform-4 (low, effort S)
**Live API and database also answer on workers.dev and per-version preview addresses**

- File: `apps/worker/wrangler.jsonc:37`
- What goes wrong: workers_dev and preview_urls are both true. index.html only forwards the page off workers.dev with a client script; the API on those hosts is fully live with the production D1, KV and secrets, and originCheck accepts each host's own origin. Each uploaded version keeps a <version>-vektclimb.dailylab.workers.dev address running that old code against today's data, so a bug fixed on main stays usable through an older version by anyone with an account; version ids are written in docs/STATUS.md:8 and commit messages. NOT VERIFIED: Cloudflare has not always issued preview addresses for Workers with a Durable Object; if that still holds only the workers.dev alias (current code) is exposed. Either way these hosts sit outside any WAF or rate rules on the vektclimb.com zone.
- Suggested fix: Set preview_urls to false; and either workers_dev false, or a first middleware that 404s /api/* when the request host is not vektclimb.com (the native apps call vektclimb.com, so they keep working).
- Second reader's note: Confirmed for the workers.dev alias only. wrangler.jsonc:37-38 has workers_dev and preview_urls true; index.html:8-11 forwards only the page, by script; originCheck (auth.ts:364-370) allows the request's own origin, so /api/* on vektclimb.dailylab.workers.dev is fully live against production D1 and KV. That alias runs the current code with the same auth, and the app's rate limits are in D1, so the real exposure is only that it sits outside any zone WAF rules (none are visible in the repo). That is low, not medium. The old-version half is unverified: the Worker has a Durable Object (wrangler.jsonc:30) and no version-prefixed workers.dev address appears anywhere in the repo or git log. Check that would settle it: after a `wrangler versions upload`, see whether a preview URL is printed and answers /api/health. The wrangler comment at line 32 shows workers.dev was left on by choice for version previews.

