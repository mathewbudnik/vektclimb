# Audit 2026-12-21: security of user content (spray, feed, comments, reports, blocks, uploads)

Read-only pass. Nothing was run; no network, no dev server, no tests. All paths are under
`/Users/mathewbudnik/vektclimb/.claude/worktrees/audit-1221`.

## What I read

Read in full:
- `apps/worker/src/spray/routes.ts`, `image.ts`, `body.ts`, `photoSql.ts`, `problems.ts`, `social.ts`, `leaderboard.ts`, `history.ts`, `holds.ts`
- `apps/worker/src/moderation.ts`, `blocks.ts`, `comments.ts`, `beta.ts`, `purge.ts`, `index.ts` (route table, cron)
- `apps/worker/src/routes/beta.ts`, `blocks.ts`, `climbComments.ts`, `reports.ts`, `sessionDetail.ts`, `feedReactions.ts`, `reactions.ts`, `follows.ts`, `sessionPrivacy.ts`, `feed.ts`, `lists.ts`, `recap.ts`, `climber.ts`
- `apps/worker/src/feed/audience.ts`, `visible.ts`, `person.ts`, `reactions.ts`, `suggest.ts`, `together.ts`
- `apps/worker/src/setter/media.ts` (the other upload path)
- Shared schemas for the text rules: `packages/shared/src/feed.ts` (CommentBodySchema), `sprayProblems.ts` (textProblem, hasLink), `api.ts` (ReportSchema), `setterData.ts` (csvCell, isMenuUrl), `beta.ts`, `spray.ts` limits

Read in part (route list, gates, limits, privacy and block handling by grep and targeted ranges):
- `apps/worker/src/spray/lists.ts` (lines 1-254 in full, the rest by route and gate), `browse.ts`, `reset.ts`
- `apps/worker/src/feed/sessions.ts`, `milestones.ts`, `night.ts`, `raids.ts`, `week.ts`, `sets.ts`
- `apps/worker/src/auth.ts` (requireOwner, refuseIfSuspended, DisplayName only), `routes/gymPage.ts` (staffAt, gym posts), `routes/climb.ts` (sendersFor), `inbox/items.ts` (comment items)
- Web app sinks: every `dangerouslySetInnerHTML`, `innerHTML`, `srcDoc`, `href={...}`, `window.open`, `location.assign`, `url(${...})` under `apps/web/src`; `returnTo` in `screens/Onboarding.tsx`; where comment bodies render

Not read: `routes/crew.ts`, `routes/gym.ts`, `routes/league.ts`, `routes/tags.ts`, `routes/ratings.ts`, `routes/export.ts`, `routes/push.ts`, the setter side apart from media, the web app screens themselves, any test file, `.dev.vars`.

## What is solid (checked, no finding)

- **Spray wall photos** (`spray/routes.ts:265-328`, `image.ts`): staff gate before a byte is read, 4 MB stream cap that ignores Content-Length, magic-byte and structure check, type must match header, EXIF/GPS stripped from JPEG and PNG, WebP with metadata refused, size limits, 10 uploads per gym per hour enforced inside the insert. Served with `nosniff`, `default-src 'none'; sandbox`, draft photos to staff only, retired walls 404.
- **Spray problems, logs, likes, votes, comments, lists**: every write is one batch behind a gate row with an hourly cap; ownership is in the WHERE of each write; one visibility rule (`problemVisibleSql`) covers drafts, hidden, holds, blocks both ways and the viewer's own reports, and the page, browse, counts, lists, reports and leaderboard all use it. I found no way to read, edit or delete another player's problem, log, comment or list.
- **Private sessions**: honored in the feed, milestones, night card, session page, climber page, climb senders, spray activity list, spray leaderboard and the inbox.
- **Blocks**: both directions, applied in spray, beta clips, session page, comments, follow lists, public lists, inbox. Blocking ends follows both ways.
- **Admin reports**: `requireOwner` (email on the server-side owner list, 404 otherwise) on both admin routes.
- **Stored XSS**: no route. The web app renders user text only as React text. The two raw-HTML sinks that take data (`setter/day/Brackets.tsx:169`, staff names) escape it; the auto-report page is in a script-less sandboxed iframe; gym menu links must be `https:` with a dotted host; CSV cells neutralize formulas. `returnTo` only accepts in-app paths.
- **Signed media URLs** (beta and setter): HMAC with a per-feature key, expiry checked, constant-time verify, `nosniff` and CSP `sandbox` on the bytes.
- No secret found committed in the files I read.

## Findings

### sec-spray-feed-1 (medium, defect) Spray activity list shows private-account and suspended climbers
`apps/worker/src/spray/social.ts:502`. The activity query selects only `p.show_name` and filters deleted accounts and characters. The header of the file says it follows the rules `routes/climb.ts` uses for a climb's senders, but `routes/climb.ts:197` also drops `private_account = 1` and suspended players (`closed`), and the spray leaderboard drops private accounts (`spray/leaderboard.ts:35`).
Scenario: B turns on Private account. B sends a spray problem. Any signed-in climber opening that problem's activity sees B's name, the day, flash or send, and the number of tries. The legal copy (`apps/web/src/legal/copy.ts:37`) says that with Private account on others "see only your name". A suspended player's sends show the same way.
Fix: select `(p.private_account = 1 OR coalesce(p.suspended_until, 0) > now) AS closed` and skip those rows for everyone but the player, as `sendersFor` does.

### sec-spray-feed-2 (medium, defect) After a review, the same reporters can never hide the item again, even when its content changed
`apps/worker/src/routes/reports.ts:144-158` and `:173-179`. A repeat report from the same player is answered `ok` and changes nothing (only a climb refreshes). The hold needs 3 reporters whose report is newer than `reviewed_at`.
Scenario: three climbers report a public list (or a spray list, a player name, a crew name). The owner picks Remove: the list is renamed "Untitled list" and made private (`:341`). The author renames it back to the same text and makes it public again. The three earlier reporters report it again: each gets `ok`, nothing is stored, the count stays 0, and the list stays up for everyone else until three new people report it. The same holds for a spray comment the author edits after a "keep" review (`spray/social.ts` PATCH `/comments/:id`).
Fix: when a repeat report arrives and the item's last review is newer than the reporter's report, update that report's `created_at`, `reason` and `note` (the climb branch already does this), inside the same daily limit.

### sec-spray-feed-3 (medium, defect) A suspended player's comments and sessions stay visible
Suspension hides beta clips (`beta.ts:55`), public lists (`routes/lists.ts:35`), the climber page (`routes/climber.ts:38`), climb senders (`routes/climb.ts:197`) and inbox items, but not:
- climb comments: `apps/worker/src/routes/climbComments.ts:20-25` (VISIBLE has no suspension test)
- spray comments: `apps/worker/src/spray/photoSql.ts:29-33`
- session comments: `apps/worker/src/routes/sessionDetail.ts:87-108`
- the session page and feed cards of the suspended player (`feed/visible.ts:20-25`)
Scenario: the owner suspends a climber forever for harassing comments after removing one reported comment. Their other comments on climbs and spray problems stay on screen for everyone; each needs its own three reports or its own removal.
Fix: add `(p.suspended_until IS NULL OR p.suspended_until <= now)` to the three comment visibility texts (the author still sees their own), and decide whether the session page should follow.

### sec-spray-feed-4 (medium, defect) One comment can fill many screens: no limit on lines or stacked marks in session and climb comments
`packages/shared/src/feed.ts:217-224`. `CommentBodySchema` only refuses the embedding bidi controls and requires one visible character. It allows up to 500 newlines, long runs of combining marks, U+200E/U+200F/U+061C, other control characters, and links. Spray text (`sprayProblems.ts:47-56`) refuses all of those except newlines. The web app draws bodies with `whitespace-pre-line` (`apps/web/src/climbsheet/pages.tsx:137`, `climb/ClimbComments.tsx:114`, `inbox/Thread.tsx:33`).
Scenario: a climber posts "a\n" 250 times on a popular climb: the comment is about 250 lines tall and pushes every other comment off the climb sheet. A body of 500 combining marks draws a column that overlaps the rows above and below. Spray comments and spray descriptions also have no line-count cap.
Fix: validate session and climb comments with `textProblem('comment', …)` and add one rule to it: at most N line breaks (and no run of 3 or more).

### sec-spray-feed-5 (medium, design-choice) "Private account" promises more than it does
`apps/web/src/legal/copy.ts:37` says that with Private account on, other climbers "see only your name". The K10 plan made the switch cover the profile page only, and the Settings note says so (`apps/web/src/mapfirst/sheets/SettingsSheet.tsx:326`). In practice the code is mixed: the climber page, climb senders and spray leaderboard hide a private account; the session page (`routes/sessionDetail.ts:41-85`), feed cards, milestones, public lists and the spray activity list (finding 1) do not.
Scenario: a climber reads the privacy text, turns the switch on, and their sessions with every send still open for any signed-in climber at `/api/sessions/<id>/<gym>/<day>`.
Owner's choice: either change the legal sentence to match the Settings note, or make the switch hide sessions, milestones and lists from non-followers/non-crew.

### sec-spray-feed-6 (medium, design-choice) Three accounts can hide any name, comment, clip or problem; reports need no sight of the target
`apps/worker/src/routes/reports.ts:79-92` and `:181-193`. For `player`, `crew`, `fa`, `comment`, `climb_comment`, `clip` and `gym_post` the only check is that the id exists. There is no account-age rule, a blocked player can report the person who blocked them, and a suspended player can still report (`:125` has no `refuseIfSuspended`).
Scenario: one person makes three accounts (Google, Apple, email code), finishes the profile on each, and reports a rival's player id. The rival's name reads "A climber" everywhere, they take no new followers and their climber page 404s, until the owner reviews it. The same works on a gym's staff post.
Owner's choice: keep as is (review undoes it and burns those reporters), or require an account older than N days / with a logged send to count toward the hold, and refuse reports from suspended accounts.

### sec-spray-feed-7 (medium, defect, dormant until R2 is on) Beta clip uploads have no rate limit or storage cap
`apps/worker/src/routes/beta.ts:93-137`. One clip per climber per climb, up to 100 MB each (`packages/shared/src/beta.ts:5`), no hourly or daily limit, no per-player total. The bytes are not checked to be a video and the duration is whatever the query string says (`:109`).
Scenario (once the `BETA` bucket is bound; it is commented out in `wrangler.jsonc:24` today): one signed-in account uploads 100 MB to each live climb at a gym, a few hundred climbs, tens of GB, and can re-upload each in a loop to burn R2 writes. The poster route (`:141`) is the same at 300 KB.
Fix before turning R2 on: count uploads per player per hour inside the insert (as the spray photo route does) and cap a player's total clips or bytes.

### sec-spray-feed-8 (low, defect) A session page loads every comment, with no page size
`apps/worker/src/routes/sessionDetail.ts:87-108`. No LIMIT; climb and spray comments page at 20-30.
Scenario: each account can post 30 comments an hour on one session; after a day of that the page and `commentCounts` (`feed/reactions.ts:46-70`) read hundreds of rows and names on every open.
Fix: keyset paging like `climbComments.ts`, or a hard cap of comments per session.

### sec-spray-feed-9 (low, defect) Two uploads of the same clip at once leave an orphaned video in R2
`apps/worker/src/routes/beta.ts:115-136`. `previous` is read before the long body upload. Two overlapping PUTs for the same climb both read the same `previous`; the second upsert replaces the first's row id, and nobody deletes the first's object.
Fix: after the upsert, delete by what the upsert replaced (`RETURNING` the old id), not by the earlier read. Dormant until R2 is on.

### sec-spray-feed-10 (low, defect) Follow, block, reaction and feed-reaction writes have no rate limit
`apps/worker/src/routes/follows.ts:12`, `blocks.ts:25`, `reactions.ts:18`, `feedReactions.ts:26`. Rows cannot grow without bound (each is unique per pair), but a feed-reaction toggle runs the whole session-page visibility read (about a dozen statements) each time, so a looped toggle is cheap load on D1.
Fix: an hourly cap in the insert, as comments have.

### sec-spray-feed-11 (low, defect) Purge leaves other players' reactions that carry the deleted player's id
`apps/worker/src/purge.ts:109-116`. Reactions on the purged player's sends, banners and FAs are deleted, but reactions with `target_type` `session` or `milestone` are not, and their `target_id` starts with the deleted player's user id.
Fix: also delete `WHERE target_type IN ('session','milestone') AND target_id > ?1 || ':' AND target_id < ?1 || ';'` (the range `inbox/items.ts` already uses).

### sec-spray-feed-12 (low, defect) A signed clip link keeps working after the clip is held, reported or its author is blocked
`apps/worker/src/routes/beta.ts:200-213`. The media route checks only the signature and that the row exists. A link is good for 60 to 70 minutes.
Fix: also refuse when an open `moderation_holds` row exists for the clip, unless the request is the owner's review link (give that one its own kind in the signature).

### sec-spray-feed-13 (low, defect) Recap card SVG is served from the app's own origin with no sandbox
`apps/worker/src/routes/recap.ts:22-31`. `image/svg+xml` with no `X-Content-Type-Options` and no CSP, opened as a document by the links at `apps/web/src/map/WallSheet.tsx:995` and `profile/TrophyCase.tsx:67`. The player's name and the wall name are escaped today (`recap/card.ts:37`), so this is hardening: one missed escape would be script on the app origin.
Fix: add `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `X-Content-Type-Options: nosniff`.

### sec-spray-feed-14 (low, defect) Deleting a session comment leaves its reports and hold behind
`apps/worker/src/routes/sessionDetail.ts:250` hard-deletes the row; reports and an open hold on it stay (the beta clip delete cleans both up, `routes/beta.ts:163-164`). The owner's review page then lists an item with an empty label until someone resolves it.
Fix: delete `reports` and `moderation_holds` for that comment in the same batch.

## Not shipped / out of scope seen in passing
- `apps/web/src/lab/halftone-map/aceternity/liquid-glass.tsx:171` uses `dangerouslySetInnerHTML` with a locally built SVG filter string (no user data). It is a duplicate of `design/aceternity/liquid-glass.tsx`. Prototype folder; not assessed for bundle weight.
- Beta clips and setter media are off in production (no R2 binding), so findings 7, 9 and 12 cannot be hit today.

## Dropped
Nothing of substance. Considered and not reported: client-chosen ids answering `id_taken` (an existence oracle on random UUIDs), like counts including blocked players, PNG `tIME` chunk kept on staff wall photos, the owner's review list being unpaged (owner only).
