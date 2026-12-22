# Fix brief W2-api-1

11 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## be-data-3 (medium, effort S)
**Account purge leaves setter push devices and the setter link behind**

- File: `apps/worker/src/purge.ts:19`
- What goes wrong: OWN_TABLES has no setter_push_subs or setter_push_prefs, and setter_staff.user_id is never cleared. A setter deletes their account: their push endpoints and APNs tokens stay stored under their id after the 30-day purge, and setter/notify.ts:84-86 keeps pushing setter notices to that device from the moment of delete, because the staff row still points at the id.
- Suggested fix: In the purge batch: DELETE FROM setter_push_subs / setter_push_prefs WHERE user_id = ?, and UPDATE setter_staff SET user_id = NULL WHERE user_id = ?. On POST /api/me/privacy/delete, remove the setter push subs right away.
- Second reader's note: OWN_TABLES (purge.ts:19-24) has no setter_push_subs or setter_push_prefs; grep shows those tables are only touched in setter/notify.ts and setter/notices.ts. setter_staff.user_id (0035_setter.sql:17, no FK) is never nulled; the only writes are access.ts:58 and notices.ts:47. privacy.ts:39-50 sets deleted_at and drops sessions but leaves setter subs, and pushNotices (notify.ts:74-98) only checks s.user_id is not null, so pushes keep going. Needs a setter who also has a player row (the delete route uses requirePlayer), which is the normal case for staff who climb. No FK blocks the purge itself.

## sec-routes-17 (low, effort S)
**Latent: magic-link sends and staging passcode tries are not rate limited**

- File: `apps/worker/src/auth.ts:376`
- What goes wrong: OTP_PATHS covers the two emailed-code routes only. /api/auth/sign-in/magic-link is served (auth.ts:38) with no D1 limit, so once the EMAIL binding exists anyone can mail sign-in links to any address without limit. /api/auth/dev on staging (auth.ts:513-520) compares the passcode with no attempt count. And 10 sign-in tries per email per 10 minutes (auth.ts:375) lets anyone who knows an address keep its owner from signing in by code. All three are off in production today: no EMAIL binding, and dev sign-in is 404.
- Suggested fix: Add the magic-link path to OTP_PATHS with the send limits; count /api/auth/dev attempts per IP as previewLogin does.
- Second reader's note: Real and latent: OTP_PATHS (auth.ts:375-378) lists only the two email-otp paths, /sign-in/magic-link is a served route (auth.ts:38) gated on EMAIL and EMAIL_FROM (auth.ts:63), and devSignIn (auth.ts:513-520) compares the passcode with no attempt count. wrangler.jsonc has no send_email/EMAIL binding, so magic link and emailed codes are off in production. Caveat: auth.ts sets no rateLimit option, but Better Auth and its magic-link plugin may apply their own in-memory default limits; I did not verify the library defaults, so 'no limit' should read 'no D1 limit'.

## sec-platform-3 (low, effort S)
**Codeless sign-in as any email is gated only by one plain variable (ENVIRONMENT=development)**

- File: `apps/worker/src/auth.ts:69`
- What goes wrong: On staging /api/auth/dev needs a secret passcode and only lets @vekt.test in; in 'development' it needs nothing and accepts any address, creating the user as emailVerified. A deploy against the live database with ENVIRONMENT=development (a --var, a copied config, a future env block) lets anyone POST {email: an owner's or head setter's address} and be that person. Same family: 'preview' and the console-logged emailOtp (auth.ts:64,66) are on for any value that is not exactly 'production', so a typo opens them. Needs an operator mistake; nothing else has to be wrong.
- Suggested fix: Make development also require something a live deploy cannot have by accident: refuse unless AUTH_URL is unset or its host is localhost/127.0.0.1, or require a DEV_SIGNIN_KEY secret. Turn the !== 'production' tests into explicit allowlists of environment names.
- Second reader's note: The code is as described: auth.ts:69 turns on codeless sign-in for ENVIRONMENT === 'development' with no other condition, devSignIn (auth.ts:513-526) then accepts any email, and devSession creates the user as emailVerified: true (auth.ts:117). auth.ts:64 and :66 use !== 'production' tests. Lowered from medium because nothing in the repo can put 'development' on a deploy: wrangler.jsonc:43 pins 'production', the staging config pins 'staging', neither deploy script passes --var, and .dev.vars is not used by wrangler deploy. It takes a deliberate, wrong operator command. The typo half is slightly more real: docs/ship-checklist-2026-11-28.md:26 says PREVIEW_LOGIN_KEY is set on live, so any ENVIRONMENT value other than exactly 'production' would bring back the key-gated preview login and the console-logged emailed code.

## sec-platform-6 (low, effort S)
**No attempt limit on the staging passcode**

- File: `apps/worker/src/auth.ts:519`
- What goes wrong: previewLogin counts tries per IP (auth.ts:474-483) but devSignIn does not. Anyone can guess STAGING_PASSCODE on the staging site as fast as the Worker answers; a hit signs them in as any @vekt.test account, the staging setter admin included. Staging data only (separate D1, no Plastic token, no cron).
- Suggested fix: Reuse the preview_login_attempts insert-and-count (per IP) before the passcode compare in devSignIn.
- Second reader's note: devSignIn (auth.ts:513-526) goes from the body parse straight to safeEqual on the passcode with no attempt counter, while previewLogin (auth.ts:474-483) counts per IP in preview_login_attempts. It is a plain Hono route (index.ts:253), so the library's own limiter never sees it. Staging only: separate D1 and KV, no cron, no Plastic token (wrangler.staging.jsonc). How long guessing takes depends on the passcode's strength, which is not in the repo.

## sec-platform-7 (low, effort S)
**App Review login is a fixed 6-digit code that can be guessed if left set**

- File: `apps/worker/src/auth.ts:130`
- What goes wrong: For REVIEW_LOGIN_EMAIL the code never changes; the only brake is 10 sign-in tries per email per 10 minutes (auth.ts:375). That is 1,440 guesses a day against a million codes: about even odds within a year for as long as both secrets stay set. The prize is the review account only. Applies only while emailed codes are on (EMAIL binding); whether the secrets are set on live cannot be checked from the repo.
- Suggested fix: Add 'unset or rotate REVIEW_LOGIN_CODE after each review' to docs/testflight.md as a checklist step, and add a daily cap on sign-in tries for the review address.
- Second reader's note: reviewCode (auth.ts:130-135) returns the same fixed 6 digits on every send for the review address. The library's cap is 3 wrong tries per issued code (email-otp/otp-token.mjs:59), but a resend re-arms it and 5 sends per 10 minutes are allowed, so the binding limit is the D1 cap of 10 sign-in tries per email per 10 minutes (auth.ts:375): 1,440 guesses a day, roughly 40% over a year. The prize is the review climber account only, and it applies only once the EMAIL binding exists (auth.ts:66; wrangler.jsonc has no email binding today). Half the proposed fix already exists: docs/testflight.md:160 says to rotate REVIEW_LOGIN_CODE after each review. Only the daily cap would be new.

## sec-platform-15 (low, effort S)
**Unused magic-link route has no D1 rate limit and goes live the day email is bound**

- File: `apps/worker/src/auth.ts:207`
- What goes wrong: The magic-link plugin and its two allowlisted routes (auth.ts:38-39) turn on under the same EMAIL/EMAIL_FROM condition as emailed codes, but the web app never calls them (no 'magic-link' reference in apps/web/src) and OTP_PATHS (auth.ts:376-379) has no entry for /api/auth/sign-in/magic-link. Once the email binding exists, anyone can POST that route in a loop and send sign-in emails to any address with no D1 limit (any in-memory library limit is NOT VERIFIED). Latent today.
- Suggested fix: Remove the magicLink plugin and its two ROUTES entries, or add the route to OTP_PATHS with the send-email and send-ip limits.
- Second reader's note: The magicLink plugin (auth.ts:207-221) turns on under the same EMAIL and EMAIL_FROM test (auth.ts:63), ROUTES allows both of its paths (auth.ts:38-39), OTP_PATHS has no entry for /api/auth/sign-in/magic-link, and apps/web/src never calls it (only a test fixture mentions magicLink). The library's own limiter does not rescue it: it is 5 per 60 seconds keyed by IP and path, not by recipient (magic-link/index.mjs:213-218), kept in a per-isolate in-memory Map (api/rate-limiter/index.mjs:6), and on only when NODE_ENV is 'production' (context/create-context.mjs:172), which the repo does not establish for the Worker. Latent until email is bound.

## sec-platform-14 (low, effort S)
**https://localhost is a trusted origin for web clients too**

- File: `apps/worker/src/auth.ts:172`
- What goes wrong: The Android app's origin is in Better Auth's trustedOrigins (auth.ts:172) and in originCheck (auth.ts:367) for every client, so a callbackURL of https://localhost/... is accepted on the website's sign-in calls and a page served at https://localhost on a person's own machine passes the origin check (without their cookies, because of SameSite). No direct exploit found; it widens the trusted set for no need on the web.
- Suggested fix: Not urgent. If tightened: accept the native origins only on requests that carry a bearer token and no cookie.
- Second reader's note: True as stated: NATIVE_ORIGINS (auth.ts:24) is in trustedOrigins (auth.ts:172) and in originCheck's allowed list (auth.ts:367) for every client. I could not build an attack either: a page at https://localhost is cross-site to vektclimb.com, so Lax cookies are not sent on its POSTs; nativeCors never sets Allow-Credentials (auth.ts:337-360); and sign-in itself needs an allowed Origin, so an outsider cannot start a flow with a localhost callbackURL. Informational; the bottom of the low band.

## be-perf-20 (low, effort S)
**The inbox loads wall and region names for every gym on every request**

- File: `apps/worker/src/inbox/items.ts:74`
- What goes wrong: allUnitNames runs 1 + 2 queries per gym (7 with three gyms) on each GET /api/me/inbox, which the bell fires on every signed-in map open, to name a handful of lost walls. The whole inbox read is about 25-30 D1 queries.
- Suggested fix: Look up only the unit ids that the lost-wall and bounty rows returned (one IN query), as the push sweep already avoids by loading names once.
- Second reader's note: routes/inbox.ts:34 passes no unitNames, so items.ts:351 falls back to allUnitNames (74-78): one gyms read plus walls and regions per gym (crew.ts:89-93), 7 queries with three gyms, on every inbox read. The bell (inbox/InboxBell.tsx:11) fires it when signed in. The '25-30 queries' total is overstated: the main reads share one Promise.all and the social reads are one batch; closer to 15.

## be-data-9 (low, effort S)
**A retried weekly close can pay two people for one podium place or one held wall**

- File: `apps/worker/src/league.ts:57`
- What goes wrong: The podium and hold ledger ids are `${ref}:${userId}` (:57-60, :71-74). closeWeek pays, then ranks, then writes results; if the results batch fails the week stays open and the next tick recomputes from GymRoom.standingsAt, which reads sets live now and holds released by wall-clock now (gym-room.ts:703, :203). A set stripped or a hold released between the two runs changes who is first, and both climbers keep the XP.
- Suggested fix: Use the ref alone as the ledger id (one row per place and per wall), as the climb bounty's full reward does (bounties.ts:204).
- Second reader's note: league.ts:56-59 and :71-74 use `${ref}:${p.userId}` as the ledger id with INSERT OR IGNORE, so a re-run that names a different user for the same place or wall inserts a second row. standingsAt (gym-room.ts:698-706) rebuilds from loadContext, which sees only sets live now and holds released as of now (:203), so the answer can differ between runs. Requires the results batch (league.ts:97) to fail after the payouts and a set or hold change before the retry. Narrow; divisions are also paused for climbers.

## sec-spray-feed-11 (low, effort S)
**Account purge leaves other players' session and milestone reactions that carry the deleted player's id**

- File: `apps/worker/src/purge.ts:110`
- What goes wrong: A deleted player is purged after 30 days. Reactions on their ascents, banners and FAs go, but reactions with target_type session or milestone stay, and their target_id begins with the purged user id, so the id outlives the account.
- Suggested fix: Also delete reactions WHERE target_type IN ('session','milestone') AND target_id > ?1 || ':' AND target_id < ?1 || ';' (the range inbox/items.ts already uses).
- Second reader's note: purge.ts:110-116 is the only reactions delete: by user_id, or target_type ascent/banner/fa. Session ids are '${userId}:${gym}:${day}' (packages/shared/src/feed.ts:19) and milestone ids start with the user id (feedReactions.ts:17), so other players' reactions on the purged player's sessions and milestones remain with the purged id inside target_id.

## be-data-2 (low, effort S)
**Account purge leaves reactions on the purged player's sessions and milestones**

- File: `apps/worker/src/purge.ts:110`
- What goes wrong: The purge deletes reactions targeting the player's ascents, banners and FAs only. routes/feedReactions.ts:58 also writes target_type 'session' and 'milestone', whose target_id starts with the author's user id ({userId}:{gym}:{day}). After a player is purged, every reaction others left on their sessions stays forever and still contains the deleted player's id.
- Suggested fix: Add to the first purge statement: OR (target_type IN ('session','milestone') AND target_id > ?1 || ':' AND target_id < ?1 || ';'), the same range test inbox/items.ts:152 uses.
- Second reader's note: purge.ts:108-113 deletes reactions by the player and those targeting their ascents, banners and FAs only. feedReactions.ts:58 writes target_type 'session' and 'milestone' with target_id starting with the author's id, and nothing in the purge batch removes them (reactions has no FK on target_id). The rows stay with the purged id embedded. Downgraded to low: it is leftover data, the id is an opaque string after the user row is gone, the feed is paused for climbers without ?extras=1, and nothing shows the rows.

