# K22 First-run checklist and body size: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new account sees a short setup list at the top of the Feed tab, and each step ticks off as the climber does it. The four steps, in this order:
1. **Turn on notifications.** Done when any of the climber's browsers or phones has push on.
2. **Follow a friend.** Done when the climber follows at least one real climber.
3. **Log your first climb.** Done when the climber has any logged send that was not deleted.
4. **Invite a friend.** Done when the climber has shared or copied their invite link once.

The list has a **Hide** button that works on every device. It is shown only to accounts younger than 30 days, and it goes away by itself once all four steps are done.

Separately, a climber can enter an optional **height** and **reach** (arm span) in Settings. Only the climber sees them. They appear in the data export, are deleted with the account, and are checked strictly on the server.

**Architecture:**
- **No checklist table.** Three of the four steps are read from data that already exists, at read time, in **one statement**:
  - notifications: a `push_subscriptions` or `native_push_tokens` row;
  - follow: a K10 `follows` row whose followee is a real player that is not deleted;
  - first climb: an `ascents` row with `NOT_VOID`.
- **Three new nullable columns on `players`**, plus the two body columns (migration `0071_first_run.sql`):
  - `invited_at`: the invite step. Nothing in VEKT records an invite today, so this needs a stored fact.
  - `checklist_hidden_at`: Hide, and the latch for "all four done".
  - `height_cm` and `reach_cm`: whole centimetres, each with a `CHECK` that mirrors the shared schema.
- **Routes.** One new file, `apps/worker/src/routes/firstRun.ts`, mounted on `/api/me` beside the other `/api/me` sub-apps:
  - `GET /api/me/checklist`
  - `POST /api/me/checklist/hide`
  - `POST /api/me/checklist/invited`
  - `PUT /api/me/body`
- **Me and export.** `GET /api/me` gains `body: { heightCm, reachCm }` through its existing `players` read, so it costs no new statement. `GET /api/me/export` gains the four columns on `player`. Purge needs no change, because the columns live on the `players` row and purge deletes it.
- **Web.**
  - A router-free `ChecklistCard` (new, `apps/web/src/feed/Checklist.tsx`) sits above the Feed's view tabs. Its query key is `['feed', 'checklist']`, so the existing `FollowButton` invalidation of `['feed']` refetches it with no edit to `FollowButton`.
  - A `BodySizeForm` (new, `apps/web/src/settings/BodySize.tsx`) goes in one new Settings section, after "Your name".
  - `useShare().share` starts **returning** the `ShareResult` it already computes, so the invite row knows whether to tick.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests on the `sets-fixture` SQLite fixture with the preview sign-in helper from `me-route.test.ts`; web tests use `renderToStaticMarkup` and `vi.mock`), Playwright (mocked API).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 K22 (:696): "First-run checklist and body size. A short Home checklist (turn on notifications, follow a friend, log a first climb, invite a friend with a link); optional height and reach on the profile." Done when: "A new account sees the checklist and ticks it off as it goes". Waits on: nothing.
- §3 (:64): Kaya has "A 6-step setup checklist on Home: height and reach, notifications, follow friends, first climb, first beta video, invite a friend." Our status: "Onboarding exists (`/onboarding`) with a home-gym question … No checklist, no height or reach."
- §3 (:81): "the map is the home tab". §3 (:178): Kaya's profile has photo, username, grades, Home Gym and followers. Height is not listed as shown to others.
- §7.1 (:566-571): core screens stay game-free.

`docs/research/kaya/gap-check-2026-12-10.md`:
- :16 First-run checklist row. It cites research note 01 §B1 for the checklist and Kaya's public terms page for the invite wording, and it is marked **K22**.
- :26 Body size row. "Kaya's privacy policy says sign-up asks height; the features page says beta is organised by climber body measurements." It folds into "K22 (fields), K10 (profile shows them if shared), K20 (size filter)".
- :69 The exact 6-step list is in note 01, but the public page that states it was not found.

No Kaya server is called. The Kaya facts above come from the gap check and the spec's survey of public pages.

## What exists today (read before starting)

**There is no Home screen**
- `apps/web/src/screens/` has no `Home*`. The tab bar (`design/TabBar.tsx:8-14`) is Map (`/`), Divisions (`/stack`), Feed (`/feed`, **icon `home`**), You (`/profile`).
- The Feed (`screens/Feed.tsx`) is the list screen with the people-to-follow suggestions:
  - `FeedList` shows `Suggestions` under "You don't follow anyone yet" when the Following view is empty;
  - `UnderlineTabs` switches between Following, Crew and This gym;
  - the signed-in branch is `FeedScreen`'s last `else` (`:156-161`).
- The Map is a full-bleed canvas with sheets (`GymFirstRun`, `PushAskSheet`). A card there would fight the map.

**Push**
- Browser push: one row per browser in `push_subscriptions (id, user_id, endpoint, …)` (0019), indexed on `user_id`. iOS: `native_push_tokens (token, player_id, platform, created_at)` (0032), indexed on `player_id`.
- `GET /api/me` already counts both into `push.devices` (`routes/me.ts:65-68`).
- The web turns push on in Settings → Notifications (`push/NotificationSettings.tsx`, `usePush`). That component already explains each state that can't be switched on: `off`, `install-needed` (iPhone outside the Home Screen), `denied` and `unsupported`.
- `Map.tsx` asks once after a log (`PushAskSheet`, `push/askPolicy.ts`). The checklist must not add a second prompt.

**Follows (K10)**
- `follows (follower_id, followee_id, created_at)`, primary key `(follower_id, followee_id)` (0030).
- `POST /api/follows/:playerId` refuses characters, deleted players and blocks (`feed/audience.ts` `canFollow`).
- The web `FollowButton` (`feed/cards/parts.tsx`) invalidates `['feed']` after a follow.

**Sends**
- `ascents` rows are sends. A deleted send keeps its row and gains an `ascent_voids` row; `NOT_VOID` (`voids.ts`) filters it out.
- Attempts are `climb_tries`, not ascents.
- `void-audit.test.ts` fails for any new source file that reads `ascents` without `NOT_VOID`.

**Invites and sharing**
- There is no invite or referral feature. The only "invite" is the crew invite code (`CrewJoin.tsx`, `CrewSettings.tsx`), which is for crews, not for the app.
- Sharing exists:
  - `feed/share.ts` `shareSession({ title, url })` returns `'shared' | 'copied' | 'cancelled' | 'failed'`;
  - `feed/ShareNote.tsx` `useShare()` wraps it, but `share()` returns `void` today;
  - `ShareNote` renders "Link copied", or the link in a field to copy by hand.
- The best page to invite someone to is the inviter's K10 climber page, `/climber/<id>`. It needs a signed-in viewer. Signed out, it shows "Sign in to see this climber." and links to `/onboarding`, and onboarding always ends on `/`.
- `openClimber` (`routes/climber.ts:26`) returns the same 404 to others when the climber's name is hidden (`show_name = 0`) or they are suspended.

**Players**
- `players.created_at` defaults to `unixepoch('subsec') * 1000`, the **SQLite** clock. Vitest fake timers don't move it, so tests set it with an `UPDATE`.
- The row is created by `POST /api/me/profile` (name and birth year). `requirePlayer` refuses a player with no birth year (403) or a deleted one.
- `POST /api/me/profile` needs `displayName` and `birthYear` and calls `refuseIfSuspended`, so body size can't ride it.
- Soft delete (`routes/privacy.ts:44`) only sets `deleted_at`. Restore clears it. Purge (`purge.ts:174`) deletes the `players` row last.
- No worker query selects `players.*` or `SELECT *` (`grep -rn "SELECT \*\|p\.\*" apps/worker/src` is empty outside setter code), so new columns can't leak by accident. The privacy test keeps it that way.

**Settings is the profile edit screen**
- `screens/Settings.tsx`: the "Your name" section (`NameForm`, `:46-100`) is the only place a climber edits their profile after onboarding. The `Section` component (`:371`) gives the 15/600 heading and the 8 px band. `input` (`:27`) is the field style, and `action` and `vekt-cta` are the buttons.

**Migrations**
- The highest is `0070_gym_follows.sql`. Confirm `0071` is free with `ls apps/worker/migrations` and `git log --all --oneline -- 'apps/worker/migrations/0071*'` (empty on 2026-12-10).
- Follow 0058-0070: a plain SQL file, `--> statement-breakpoint` between statements, no journal entry. `migratedDb` in `test/d1.ts` applies every file.

## Rulings (each can be vetoed; each has one place in the code to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Where "Home" is | **The Feed tab**, above the view tabs (`UnderlineTabs`), for every view. No new tab, and the tab bar is untouched. | VEKT has no Home screen. Feed carries the `home` icon and already holds the follow suggestions, which is Kaya's Home in spirit. The Map is a full-bleed canvas with its own sheets. | A climber who never opens Feed never sees the list. Moving it is one element in a different screen, because the card is router-free. |
| Who sees it | Signed in with a finished profile, `checklist_hidden_at IS NULL`, and `players.created_at > now - 30 days` (`CHECKLIST_DAYS = 30` in `firstRun.ts`). | The done-when is about a **new** account. Without the age rule every pilot account would get the list on deploy at "3 of 4" at best, because `invited_at` is new. | Pilot accounts older than 30 days never see it. Raising the number is one constant. |
| How steps are known | Read live in one statement on each `GET /api/me/checklist` (SQL in Task 1). **Notifications:** any row in `push_subscriptions` or `native_push_tokens`, on any device. **Follow:** a `follows` row whose followee has `deleted_at IS NULL AND is_character = 0`. **First climb:** any `ascents` row with `NOT_VOID`, counting held sends, repeats and game-off sends; a `climb_tries` attempt doesn't count. **Invite:** `invited_at IS NOT NULL`. | No checklist table, and the ticks can't drift from the truth. | Before the latch, a step can un-tick: unfollow everyone, delete your only send, or turn push off on every device. That is honest, and it only matters inside 30 days. |
| All four done | The first read that finds all four done **and** shows the list writes `checklist_hidden_at = now` (guarded `WHERE checklist_hidden_at IS NULL`). It still answers `show: true` with four ticks, so the climber sees "4 of 4 done" once. Every later read answers `show: false`. | "Ticks it off as it goes" should include the last tick. The latch stops the list coming back if a step un-ticks later. | Focus refetch (TanStack default) can close it within seconds of the last tick. That is acceptable. |
| Hide | `POST /api/me/checklist/hide` sets `checklist_hidden_at = COALESCE(checklist_hidden_at, now)`. There is no un-hide in K22. Hide is always shown, including on the "4 of 4" state. | Stored server-side, it stays hidden after a reload and on every device. A climber who can't do a step (push `denied` or `unsupported`, no friends on VEKT) can always clear the list. | A climber who hides it by mistake can't bring it back. A Settings "Show setup list" row would be one `UPDATE … = NULL` later. |
| Invite | **Share your climber page.** The Invite row is a button that calls `useShare().share('Climb with me on VEKT', url)`. `url` comes from a pure `inviteUrl(meId, showName, { native, origin, apiBase })` in `feed/checklist.ts`, built the same way as `lists/copy.ts` `listShareUrl`: the base is `apiBase` (`API_BASE`) in the iOS and Android apps and `location.origin` in a browser, then `/climber/<id>` when `me.showName`, otherwise `/`. On `'shared'` or `'copied'`, the web posts `POST /api/me/checklist/invited` (`invited_at = COALESCE(invited_at, now)`) and refetches. `'cancelled'` and `'failed'` don't tick. `'failed'` shows the link to copy by hand through `ShareNote`. | There is no invite feature. Building referral codes or accept tracking is out of scope. The climber page is the one place a friend can follow you. A hidden name 404s there, so that climber shares the app's front page. | The tick means "I sent it", not "my friend joined". After sign-up a friend lands on `/`, not back on the inviter's page (onboarding has no return-to). A suspended inviter's page 404s for the friend, which is rare. Copying the link by hand after `'failed'` doesn't tick. |
| Notifications row | A link to `/settings`, which opens Settings with its Notifications section. No prompt is shown from the Feed. | `NotificationSettings` already handles `install-needed`, `denied` and `unsupported` with its own wording. One place to turn push on avoids a second prompt next to `PushAskSheet`. | One extra tap and a scroll. Adding `id="notifications"` and a `#notifications` anchor is a later one-line change. |
| Follow row | A button that switches the Feed to the Following view (`setView('following')`). With nobody followed, that view already shows "You don't follow anyone yet" and the suggestions. | No new screen; the suggestions are right below. | When there are no suggestions (a brand-new gym), the view is empty apart from the heading. The climber can still find people through climb pages and sessions. |
| First climb row | A link to `/` (the map, where logging starts). | Logging lives on the map. | None. |
| Copy (exact) | Heading `Get set up`. Count `<n> of 4 done` (no fraction, no percent, no bar). Rows: `Turn on notifications`, `Follow a friend`, `Log your first climb`, `Invite a friend`. Hide button `Hide` (`aria-label="Hide the setup list"`). Share title `Climb with me on VEKT`. Errors: `Couldn't hide it. Try again.` and `Couldn't save. Try again.` | Plain, game-free and specific. No "due", XP, streak or "unlock" wording. | None. |
| Card look | A plain section with the existing band (`border-b-8 border-tile`). It has the heading row (heading and count left, `Hide` right, as `TEXT_BUTTON`), then four rows split by hairlines (`border-t border-hair`, `min-h-14`). A done row shows `RemixIcon name="check"` and muted text, and is not a link or button. An open row shows an empty 20 px ring (`rounded-full border-2 border-hair-strong`) and is the link or button. No new tokens, icons or colours. | The Strava pass's rows and band. `design/` is not edited. | None. |
| Loading and errors | The card renders **nothing** while the checklist loads, when it fails, when `show` is false, and when the endpoint 404s (older server). | The Feed must never break or jump for a checklist. Existing e2e specs that open `/feed` get a default `{ show: false, … }` stub added to the shared feed mock (`e2e/crew.fixture.ts`, beside its `**/api/feed?*` route), so they make no unmocked request and keep their screenshots. | A climber on a flaky connection may miss the list for one visit. |
| Body size: units and bounds | Whole **centimetres** only: height 100-250, reach 100-280, each nullable. `BodySizeSchema = z.object({ heightCm: z.number().int().min(100).max(250).nullable(), reachCm: z.number().int().min(100).max(280).nullable() }).strict()`. `PUT /api/me/body` takes both keys every time, and `null` clears. The web turns a blank field into `null`, accepts only `^\d{1,3}$` after trimming, and otherwise shows the field's error without calling the server. | One storage unit. Strict input catches the unit mix-ups in Review Focus 4: `6` (feet) and `70` (inches) fall under 100, `180.5`, `-5`, `5'10` and `1e3` fail the digits rule, and `2500` is over the bound. The server refuses non-integers too, so a bad client can't store `180.5`. | Houston climbers think in feet and inches. The field note gives a worked example (`5 ft 10 in is 178 cm`). A feet-and-inches input is a web-only change later; storage stays in cm. |
| What "reach" means | **Arm span, fingertip to fingertip** (the ape-index measure). The label is `Reach (arm span)`, with the note `Fingertip to fingertip, arms out wide.` | Kaya pairs height with "reach (ape index)" (gap check :26), and K20's size filter compares against height. Standing reach would need another bound and confuse the comparison. | If K20 wants standing reach, that is a new column; this one keeps its meaning. |
| Body size: who sees it | **Only the climber.** It appears in `GET /api/me` (own), in the export, and in Settings. It is not on the K10 climber page, lists, the gym page, comments, the feed, league boards or the climb page. There is no Public toggle in K22. | The gap check says K10 shows it "if shared". A toggle means a new column, a switch, and K10 visibility rules (private account, hidden name, blocks) with their own tests. Nothing needs it until K20's size filter exists. Kaya's public pages say sign-up asks height and beta is organised by body size; they don't say others see your height. | Nobody sees anyone else's size until K20 decides how sharing works. |
| Body size: suspended and deleted | A suspended climber **can** save body size, because suspension only stops naming (`auth.ts:304`). A soft-deleted account can't (`requirePlayer` → 403 `deleted`). Restore keeps the values. Purge deletes them with the `players` row. | Body size is private and not a name. Restore should bring back what was there. | None. |
| Body size: where | Settings, one new `Section title="Height and reach"` directly after "Your name". Two fields and one Save, in the `NameForm` style. The note under them reads `Optional. Only you can see these.` | Settings is the only profile edit screen. One section keeps the change small. | None. |
| Body size is not a checklist step | The list has the spec's four steps. Height and reach are not a step. | The spec row lists body size apart from the checklist, and K22 doesn't make it public, so a step would push people to enter data nothing uses yet. Kaya's list has it as step one. | Fewer climbers fill it in before K20. Adding a fifth step is one `EXISTS`-free column read and one row. |
| Responses | All four new routes use `requirePlayer` and send `Cache-Control: private, no-store` with `Vary: Cookie`. `GET /api/me` keeps its existing `no-store` header; K22 adds `body` to it and does not touch the header. `GET /api/me/checklist` answers `{ show, done: { notifications, follow, climb, invite } }`. `hide` and `invited` answer `{ ok: true }` and are idempotent. `PUT /api/me/body` answers `{ heightCm, reachCm }` as stored, or `400 { error: 'invalid', field }`, where `field` is `heightCm`, `reachCm` or `body`. | K14 and K15 headers. | None. |
| Export and purge | Export: `player` gains `heightCm`, `reachCm`, `invitedAt` and `checklistHiddenAt`, all from the existing `players` read in the `Promise.all`. Purge: no code change, because the `players` row goes last. A purge test proves nothing remains. | "Purge and export cover any new data about a player." | None. |
| Statement budget | `GET /api/me/checklist`: `requirePlayer`'s reads, then **one** read. A write (the latch) happens at most once in an account's life. `hide`, `invited` and `body` each issue one `UPDATE`. `GET /api/me`: no new statement, only two columns on the existing `players` read. The Feed's own `GET /api/feed` is untouched. | The task's one-extra-statement budget for the Home read (Free plan, 50 per invocation). | None. |

## Global Constraints

- Done when (spec): a new account sees the checklist and ticks it off as it goes.
- **Shared surfaces, minimal edits:**
  - `screens/Feed.tsx` gets one import and one element.
  - `screens/Settings.tsx` gets one import and one `Section`.
  - `feed/ShareNote.tsx` `share()` returns its result. That is a signature widening, so existing callers are unchanged.
  - No edits under `apps/web/src/design/` (tokens, `TabBar`, icons), `apps/web/src/setter/` or `apps/worker/src/setter/`.
- Game-free, 18+, plain wording: no XP, territory, tier, scout, streak, unlock or "due" wording in any new string. Use the exact strings in Rulings.
- No other player's id, name or body size is in any new response. Body size never leaves the owner's own responses (`/api/me`, `/api/me/export`, `PUT /api/me/body`).
- Migration `0071_first_run.sql` is additive (four nullable columns). Remote D1 needs the owner's yes, and it must be applied **before** the worker deploy. No deploy, no push.
- No Kaya server calls. No paid services.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add its path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile` (then `--project=desktop`)

## Review Focus

Each has a test in the owning task; a reviewer should read these first.

1. **A brand-new account** (Task 1 `first-run-route.test.ts`, Task 2 `Checklist.test.tsx`):
   - A fresh preview player with no device, follow, send or invite gets `{ show: true, done: all false }`.
   - The card renders `0 of 4 done` and four open rows, with no `NaN`, `Infinity` or `%` anywhere in the markup.
   - A player with no `players` row (profile unfinished) gets 403 `profile_incomplete` and no card.
   - An account with `created_at` 31 days ago gets `show: false`.
2. **Out of order, and the last tick** (Task 1):
   - Log a send first, then invite, then follow, then subscribe push. Each read in between shows exactly the steps done so far.
   - The read that first sees all four answers `show: true` with four ticks and sets `checklist_hidden_at`. The next read answers `show: false`.
   - Before the latch, following a character or a deleted player does not tick Follow, and a send with an `ascent_voids` row does not tick First climb.
   - After the latch, deleting the only send doesn't bring the list back.
3. **Hide holds everywhere** (Tasks 1 and 3):
   - `POST …/hide` twice keeps the first time.
   - A second session (a second preview sign-in cookie for the same player, standing in for another device) gets `show: false`.
   - e2e: tap Hide, reload, and the card stays gone. A mocked 500 on hide keeps the card and shows `Couldn't hide it. Try again.`
4. **Body values: range, type and units** (Task 1 route, `packages/shared` `api.test.ts`, Task 2 `BodySize.test.tsx`):
   - The server answers 400 with the right `field` for `6`, `70`, `99`, `251`, `-5`, `180.5`, `"180"`, `1e9`, `true`, a missing key and an extra key. Nothing is written for any of them.
   - `100`, `250`, reach `280` and `null` are accepted, and `null` clears a stored value.
   - The web refuses `5'10`, `180.5`, `-5`, `1e3` and `６` (a full-width digit) before any request.
   - The CHECK constraint refuses a direct `UPDATE players SET height_cm = 6` in the fixture.
5. **Privacy and account data** (Task 1 `body-privacy.test.ts`, `export-route.test.ts`, `purge.test.ts`):
   - Player A saves height 187 and reach 239. Player B, who follows A and shares a gym, reads every endpoint that names or describes A: `/api/climbers/A`, `/api/feed?view=following`, `/api/me/following`, `/api/gyms/sst/page`, `/api/climbs/<id>`, `/api/climbs/<id>/comments` (A commented), `/api/lists/<A's public list>` and `/api/gyms/sst/league`. No response body matches `/heightCm|reachCm|height_cm|reach_cm/`, and the climber page contains neither `187` nor `239`. (Key names, not the words, because a tag like "reachy" is real climb data.)
   - A's own `/api/me` has `body: { heightCm: 187, reachCm: 239 }`.
   - A **suspended** A can still save and export body size, and the export's `player` has all four new fields.
   - A soft-deleted A gets 403 `deleted` from `PUT /api/me/body`. After restore the values are back.
   - After purge, no `players` row exists, so no height, reach or invite remains.

Also checked: `void-audit.test.ts` passes with `routes/firstRun.ts` using `NOT_VOID` (not added to `GAME_READERS`). Every new route's response has `private, no-store` (`GET /api/me` keeps its own `no-store`). Existing `MeSchema` fixtures parse with `body` defaulted to nulls.

---

### Task 1: Worker and shared: migration, the four routes, Me, export, privacy and purge tests

**Files:**
- Create: `apps/worker/migrations/0071_first_run.sql`, `apps/worker/src/routes/firstRun.ts`, `apps/worker/test/first-run-route.test.ts`, `apps/worker/test/body-privacy.test.ts`
- Modify:
  - worker: `apps/worker/src/index.ts` (mount `firstRunRoutes` on `/api/me`, beside `privacyRoutes` and `meRoutes`), `apps/worker/src/routes/me.ts` (the `privacy` players read gains `height_cm, reach_cm`; `Me.body`), `apps/worker/src/routes/export.ts` (the `me` read and `player` gain four fields), `apps/worker/src/db/schema.ts` (mirror the four columns on `players`);
  - shared: `packages/shared/src/api.ts` (`BODY_LIMITS`, `BodySizeSchema`, `ChecklistSchema`, `MeSchema.body`).
- Test, extend: `me-route.test.ts`, `export-route.test.ts`, `purge.test.ts`, `packages/shared/src/api.test.ts`.

**Interfaces:**
- Migration `0071_first_run.sql`:
  ```sql
  -- K22: the first-run list (invite sent, list hidden) and optional body size, whole centimetres, seen only by the player.
  ALTER TABLE `players` ADD `invited_at` integer;--> statement-breakpoint
  ALTER TABLE `players` ADD `checklist_hidden_at` integer;--> statement-breakpoint
  ALTER TABLE `players` ADD `height_cm` integer CHECK (`height_cm` IS NULL OR `height_cm` BETWEEN 100 AND 250);--> statement-breakpoint
  ALTER TABLE `players` ADD `reach_cm` integer CHECK (`reach_cm` IS NULL OR `reach_cm` BETWEEN 100 AND 280);
  ```
  SQLite allows a `CHECK` on `ADD COLUMN`. If local D1 (`wrangler d1 migrations apply --local`) refuses it, drop the two `CHECK`s, keep the zod rule as the only guard, say so in the commit body, and drop the CHECK test in Review Focus 4.
- `packages/shared/src/api.ts`, next to `MeSchema`:
  ```ts
  export const BODY_LIMITS = { height: { min: 100, max: 250 }, reach: { min: 100, max: 280 } } as const;
  /** PUT /api/me/body: whole centimetres; null clears. Both keys every time; nothing else. */
  export const BodySizeSchema = z.object({
    heightCm: z.number().int().min(BODY_LIMITS.height.min).max(BODY_LIMITS.height.max).nullable(),
    reachCm: z.number().int().min(BODY_LIMITS.reach.min).max(BODY_LIMITS.reach.max).nullable(),
  }).strict();
  export type BodySize = z.infer<typeof BodySizeSchema>;
  /** GET /api/me/checklist. */
  export const ChecklistSchema = z.object({
    show: z.boolean(),
    done: z.object({ notifications: z.boolean(), follow: z.boolean(), climb: z.boolean(), invite: z.boolean() }),
  });
  export type Checklist = z.infer<typeof ChecklistSchema>;
  ```
  `MeSchema` gains `body: z.object({ heightCm: z.number().int().nullable(), reachCm: z.number().int().nullable() }).default({ heightCm: null, reachCm: null })`, with a comment: "Only the player's own; older servers send none."
- `routes/firstRun.ts`:
  - Imports `NOT_VOID` from `../voids` and `requirePlayer` from `../auth`. Constants: `CHECKLIST_DAYS = 30`, `DAY_MS = 86_400_000`. A `noStore(c)` helper sets `Cache-Control: private, no-store` and `Vary: Cookie`.
  - `GET /checklist` reads one statement:
    ```sql
    SELECT p.created_at, p.checklist_hidden_at, p.invited_at,
      (EXISTS (SELECT 1 FROM push_subscriptions WHERE user_id = ?1)
        OR EXISTS (SELECT 1 FROM native_push_tokens WHERE player_id = ?1)) AS notifications,
      EXISTS (SELECT 1 FROM follows f JOIN players q ON q.id = f.followee_id
              WHERE f.follower_id = ?1 AND q.deleted_at IS NULL AND q.is_character = 0) AS follow,
      EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = ?1 AND ${NOT_VOID}) AS climb
    FROM players p WHERE p.id = ?1
    ```
    Then:
    1. `done = { notifications: n === 1, follow: f === 1, climb: c === 1, invite: invited_at != null }`
    2. `show = checklist_hidden_at == null && created_at > now - CHECKLIST_DAYS * DAY_MS`
    3. If `show` and all four are done, run `UPDATE players SET checklist_hidden_at = ?1 WHERE id = ?2 AND checklist_hidden_at IS NULL`.
    4. Return `{ show, done }`. `show` is computed before the latch.
  - `POST /checklist/hide`: `UPDATE players SET checklist_hidden_at = COALESCE(checklist_hidden_at, ?1) WHERE id = ?2`, then `{ ok: true }`.
  - `POST /checklist/invited`: the same pattern on `invited_at`, then `{ ok: true }`.
  - `PUT /body`:
    1. Parse `BodySizeSchema.safeParse(await c.req.json().catch(() => null))`. On failure return `400 { error: 'invalid', field }`, where `field` is `String(issues[0]?.path[0] ?? 'body')`. An unrecognised key reports `body`.
    2. Run `UPDATE players SET height_cm = ?1, reach_cm = ?2 WHERE id = ?3`.
    3. Return `{ heightCm, reachCm }`.

    No `refuseIfSuspended` (see Rulings).
- `routes/me.ts`: the `privacy` statement's column list gains `height_cm, reach_cm` and its row type gains both fields. `me.body = { heightCm: privacy?.height_cm ?? null, reachCm: privacy?.reach_cm ?? null }`. No other change in this file.
- `routes/export.ts`: the `me` statement gains `height_cm, reach_cm, invited_at, checklist_hidden_at`, and `player` gains `heightCm`, `reachCm`, `invitedAt` and `checklistHiddenAt`, each `?? null`.

- [ ] **Step 1: Failing tests (RED).**
  - `packages/shared/src/api.test.ts`:
    - `BodySizeSchema` accepts `{100, 280}`, `{250, null}` and `{null, null}`;
    - it refuses `6`, `99`, `251`, `-5`, `180.5`, `"180"`, `1e9`, `true` and `Infinity` (`z.number()` refuses it), a missing key, and an extra key (`{ heightCm: 180, reachCm: 180, public: true }`);
    - `MeSchema.parse(meWithoutBody).body` deep-equals `{ heightCm: null, reachCm: null }`;
    - `ChecklistSchema` parses the route's shape.
  - `first-run-route.test.ts` (fixture and the `player()` / `call()` helpers as in `me-route.test.ts`, extended to send a JSON body; set `created_at` with `UPDATE players SET created_at = ?` because the SQLite default ignores fake timers). It covers Review Focus 1-4:
    - signed out → 401 on all four routes;
    - unfinished profile → 403;
    - `Cache-Control: private, no-store` and `Vary: Cookie` on every answer;
    - each step on its own: insert a `push_subscriptions` row, then (separately) a `native_push_tokens` row; follow a real player through `POST /api/follows/:id`; log through the fixture's ascent insert;
    - out of order, the latch, and characters, deleted followees and voided sends not counting;
    - the 31-day account;
    - hide twice, and a second cookie for the same player (sign in again with the same preview `name`: `previewSession` in `auth.ts` finds the user by a hash of the name and creates a new session for them, so the `id` is the same and the cookie is new; assert both);
    - every body case in Review Focus 4, with `select height_cm, reach_cm from players` unchanged after each refusal;
    - `PUT` with `null` clears;
    - `f.db.prepare('update players set height_cm = 6 where id = ?').run(id)` throws.
  - `body-privacy.test.ts`: Review Focus 5's endpoint sweep. Seed the climb, A's comment, A's public list and the follow through the same routes or fixture inserts the K8, K10 and K11 tests use. Read each response as text, and assert `not.toMatch(/heightCm|reachCm|height_cm|reach_cm/)` and that `187` and `239` are absent from the climber page. Then the suspended (`suspended_until = now + DAY`) save and export, and soft-delete (`POST /api/me/delete`), 403 `deleted`, restore (`POST /api/me/restore`) and values back.
  - `export-route.test.ts`: `player.heightCm`, `reachCm`, `invitedAt` and `checklistHiddenAt` are present (values, and nulls for a fresh player).
  - `purge.test.ts`: after purge, `select count(*) from players where id = ?` is 0. This already holds; the assertion pins it for K22's columns.
  - `me-route.test.ts`: `body` matches what `PUT /api/me/body` stored, and it is nulls for a fresh player.
- [ ] **Step 2: Run, confirm RED for the right reasons** (missing module or columns, not a typo): `npx vitest run --root apps/worker --maxWorkers=2 test/first-run-route.test.ts test/body-privacy.test.ts test/me-route.test.ts test/export-route.test.ts test/purge.test.ts` and `npx vitest run --root packages/shared`.
- [ ] **Step 3: Implement** the migration, the schema mirror, the shared schemas, `firstRun.ts`, the mount, and the `me.ts` and `export.ts` changes. `git diff --stat` must show nothing under `apps/worker/src/setter/`.
- [ ] **Step 4: Full worker and shared suites and `npm run typecheck`: green.** `void-audit.test.ts` must pass with no change to `GAME_READERS`, because `firstRun.ts` uses `NOT_VOID`. `MeSchema.body` is required in the inferred `Me` type: grep for typed `Me` literals (`satisfies Me`, `: Me =`) in `apps/web/src` tests and `apps/web/e2e` fixtures and add `body: { heightCm: null, reachCm: null }` where typecheck asks.
- [ ] **Step 5: Commit** `feat(first-run): checklist and body size routes, migration 0071 (K22)`. Put the statement count per `GET /api/me/checklist` in the body (`requirePlayer`'s reads plus one).

---

### Task 2: Web: the Feed checklist card, the invite share, the Settings body form

**Files:**
- Create: `apps/web/src/feed/checklist.ts` (API and hooks), `apps/web/src/feed/Checklist.tsx`, `apps/web/src/feed/Checklist.test.tsx`, `apps/web/src/settings/BodySize.tsx`, `apps/web/src/settings/BodySize.test.tsx`
- Modify: `apps/web/src/screens/Feed.tsx` (one import, one element), `apps/web/src/screens/Settings.tsx` (one import, one `Section`), `apps/web/src/feed/ShareNote.tsx` (`share` returns its `ShareResult`)
- Test, extend: whichever existing test covers `useShare` (grep `useShare` under `apps/web/src`; if none exists, cover the return value in `Checklist.test.tsx`).

**Interfaces:**
- `feed/checklist.ts`:
  ```ts
  export const CHECKLIST_KEY = ['feed', 'checklist'] as const; // under ['feed'] so FollowButton's invalidation refetches it
  export async function fetchChecklist(): Promise<Checklist | null>; // 404 (older server) → null; other non-2xx throw
  export const hideChecklist = () => post('/api/me/checklist/hide', {});
  export const markInvited = () => post('/api/me/checklist/invited', {});
  export const putBodySize = (b: BodySize) => put('/api/me/body', b); // parse the answer with BodySizeSchema
  /** The invite link: the site's address in the apps (as lists/copy.ts listShareUrl), the page's origin in a browser. */
  export const inviteUrl = (meId: string, showName: boolean, env: { native: boolean; origin: string; apiBase: string }): string =>
    `${env.native ? env.apiBase : env.origin}${showName ? `/climber/${encodeURIComponent(meId)}` : '/'}`;
  export const useChecklist = (enabled: boolean) =>
    useQuery({ queryKey: CHECKLIST_KEY, queryFn: fetchChecklist, enabled, staleTime: 0, retry: false });
  ```
  Reuse `session.ts`'s `post` / `ApiError` helpers. If there is no `put`, use `fetch` with `method: 'PUT'` in the same style as the module's other writes.
- `feed/Checklist.tsx`:
  - The view is router-free: `ChecklistCard({ data, busy, error, note, onHide, onFollow, onInvite, go })` renders the card exactly as Rulings → Card look and Copy say. The open rows are:
    - Notifications: `<a href="/settings">` through `go('/settings')`;
    - Follow: a button calling `onFollow`;
    - First climb: `go('/')`;
    - Invite: a button calling `onInvite`.

    Done rows have no control. The count is `${doneCount} of 4 done`, counted with `Object.values(done).filter(Boolean).length`; there is no division. `ShareNote` goes under the Invite row with `label="Invite link"`.
  - The wrapper `Checklist({ meId, showName, onFollow, go })`:
    - uses `useChecklist(true)` and `useShare()`;
    - returns `null` unless `q.data?.show`;
    - `onHide` does an optimistic `setQueryData(CHECKLIST_KEY, { …, show: false })`, then `hideChecklist()`. On failure it restores the old data and sets `error = "Couldn't hide it. Try again."`;
    - `onInvite` awaits `share('Climb with me on VEKT', url)`. On `'shared'` or `'copied'` it awaits `markInvited()`, then invalidates `CHECKLIST_KEY`. If `markInvited` fails it shows `Couldn't save. Try again.`
- `screens/Feed.tsx`: in the signed-in branch, before `<UnderlineTabs …/>`, add `<Checklist meId={user.id} showName={user.showName} onFollow={() => setView('following')} go={go} />`. Nothing else in the file changes.
- `feed/ShareNote.tsx`: `share` becomes `async (title, url): Promise<ShareResult>` and returns `result`. The import of `ShareResult` comes from `./share`.
- `settings/BodySize.tsx`:
  - `BodySizeForm({ initial }: { initial: BodySize })` follows the `NameForm` pattern: a `<form aria-label="Height and reach">`, the same `input` class, `inputMode="numeric"`, `autoComplete="off"`, and `maxLength={3}`.
  - Two labelled fields, `Height` and `Reach (arm span)`, each followed by a `cm` suffix span. Under Reach goes `Fingertip to fingertip, arms out wide.` Under both: `Optional. Only you can see these. 5 ft 10 in is 178 cm.`
  - Then a `role="alert"` status line (`Saved` or the error) and `Save` (`vekt-cta`).
  - Export a pure `parseCm(raw: string): number | null | 'bad'`: trim, `''` → `null`, `/^\d{1,3}$/` → `Number`, else `'bad'`.
  - On submit, parse both fields. A `'bad'` value or one outside `BODY_LIMITS` sets the field error and sends nothing:
    - `Height is in centimetres, 100 to 250.`
    - `Reach is in centimetres, 100 to 280.`
  - Then call `putBodySize`, then `useRefreshMe()`. A server `400` with `field` maps to the same lines; anything else shows `Couldn't save. Try again.`
- `screens/Settings.tsx`: after the "Your name" `Section`, add `<Section title="Height and reach"><BodySizeForm initial={me.data.body} /></Section>`.

- [ ] **Step 1: Failing tests (RED).**
  - `Checklist.test.tsx` (`renderToStaticMarkup`, as `feed.test.tsx` does):
    - all undone → `0 of 4 done`, four open rows with their labels, no `NaN`, `Infinity` or `%`, and `Hide` with its `aria-label`;
    - two done out of order (climb and invite) → `2 of 4 done`, with check icons on exactly those rows and no control inside them;
    - all done → `4 of 4 done` and still `Hide`;
    - `show: false` and `null` → empty markup.
    - Hook tests with a `QueryClient` and mocked `fetch`: Hide's optimistic removal and its restore on a 500; invite ticks on `'copied'` and not on `'cancelled'` (mock `shareSession`); the `useShare` return value.
  - `BodySize.test.tsx`:
    - `parseCm` table: `''` → null, `' 178 '` → 178, `'180.5'`, `'-5'`, `"5'10"`, `'1e3'`, `'６'` and `'1000'` → `'bad'`;
    - the form refuses `6` and `251` with the exact line and makes no request;
    - a blank field sends `null`;
    - a server `400 { field: 'reachCm' }` shows the reach line.
- [ ] **Step 2: Run, confirm RED:** `npx vitest run --root apps/web src/feed/Checklist.test.tsx src/settings/BodySize.test.tsx`.
- [ ] **Step 3: Implement.** Use existing classes only (`TEXT_BUTTON` and `MUTED` from `lists/styles`, `band` and `quiet` as in `Feed.tsx`, `input` and `vekt-cta` as in `Settings.tsx`). Add no tokens or icons.
- [ ] **Step 4: Web, worker and shared suites and `npm run typecheck`: green.** `git diff --stat` shows nothing under `apps/web/src/design/`, `apps/web/src/setter/` or `apps/worker/src/setter/`. `Feed.tsx` and `Settings.tsx` each change by only a few lines.
- [ ] **Step 5: Commit** `feat(first-run): setup list on the Feed and height and reach in Settings (K22)`.

---

### Task 3: End to end, the check a climber would do, STATUS

**Files:**
- Create: `apps/web/e2e/checklist.spec.ts`
- Modify: `apps/web/e2e/settings.spec.ts` (the body form), `apps/web/e2e/crew.fixture.ts` (a default `**/api/me/checklist` route answering `{ show: false, done: { notifications: false, follow: false, climb: false, invite: false } }` beside its feed mock), `docs/STATUS.md`

**Interfaces:** consumes Tasks 1 and 2.

- [ ] **Step 1: e2e** (mocked API, the same way as `gym-page.spec.ts` and `climber.spec.ts`).
  - `checklist.spec.ts`:
    - `/feed` with `show: true` and all undone shows `Get set up`, `0 of 4 done` and four rows.
    - Tap `Follow a friend`: the Following view is selected. Re-mock the checklist with `follow: true` and follow someone from the suggestions (`FollowButton` invalidates `['feed']`): the row ticks and reads `1 of 4 done` with no reload.
    - Tap `Invite a friend` with `navigator.share` stubbed to resolve: `POST /api/me/checklist/invited` is sent and the row ticks.
    - Tap `Hide`: `POST …/hide` is sent and the card goes. Reload with the mock now `show: false`: still gone.
    - A mocked 500 on hide keeps the card and shows `Couldn't hide it. Try again.`
    - `/api/me/checklist` answering 404: no card and no `pageerror` (uncaught exceptions). Chromium logs a resource error for any 404, so this test doesn't assert an empty console.
  - `settings.spec.ts`:
    - enter `6` → the height line, no request;
    - enter `178` and `183` → `PUT /api/me/body` with `{ heightCm: 178, reachCm: 183 }` → `Saved`;
    - clear both → `{ heightCm: null, reachCm: null }`.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/checklist.spec.ts apps/web/e2e/settings.spec.ts --project=mobile`, then `--project=desktop`: green. Then the worker, shared and web suites and `npm run typecheck`. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: Verification rule (CLAUDE.md).** `preview_start` the local app with the local worker and D1 (migration 0071 applied **locally only**). Use the preview sign-in with test values from the project's own seed or fixtures, never real credentials.
  1. Sign in as a **new** test climber and finish onboarding. Open Feed at 390 px: the list shows `0 of 4 done`.
  2. Tap Log your first climb, log one on the map, and come back to Feed: `1 of 4 done`.
  3. Tap Invite a friend: the share sheet or `Link copied` shows. Back on Feed it reads `2 of 4 done`.
  4. Follow a climber from the suggestions: `3 of 4 done`.
  5. Open Settings and turn push on if the local browser allows. If it can't (no service worker on the dev host, or permission blocked), say so and rely on the worker test.
  6. Tap Hide, reload, and see it gone. Sign in to the same account in a second tab or profile and see it gone there too.
  7. In Settings, enter height `6` and see the error. Enter `178` and `183`, Save, reload, and see the values kept.
  8. Open your own climber page from a second test account and see no height or reach.
  9. Check desktop width too. The console must be clean. Take screenshots at 390 px of the list partly ticked, and of the Settings section after Save.
- [ ] **Step 4: STATUS row** under K15/K21, same format: "K22 first-run list on the Feed (notifications, follow a friend, first climb, invite link; ticks from live data; Hide on every device; new accounts only, 30 days) and optional height and reach in Settings (cm, private to the climber, in export and purge)". Add the branch, the session, and "migration 0071 must be applied remotely BEFORE the worker is deployed".
- [ ] **Step 5: Commit** `test(first-run): setup list and body size end to end, status (K22)`.

## Out of scope

- Showing height or reach to other climbers, a Public toggle, and the K20 size filter on beta and sends.
- A feet-and-inches input.
- Referral codes, tracking whether an invited friend joined, and a return-to after sign-up.
- A "first beta video" step (Kaya's sixth; beta video is parked until R2).
- Un-hiding the list from Settings.
- Followed gyms ("Locations") on the Feed.
- A checklist on the map, or a new Home tab.
