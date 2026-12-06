# Feed and session page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the `claude/feed` work on current `main` in the Strava pass, plus a Strava-style page for each gym session with respect, comments, report/block and share.

**Architecture:**
- Feed posts stay worked out on read (old spec, Approach A).
- A new worker route builds one session's detail with the same visibility rules as the feed (`worker/src/feed/visible.ts`).
- Comments go in one new table.
- The web gets a `/session/$id` route. Feed cards and You rows link to it.

**Tech Stack:** Hono on Workers + D1, Zod in `@vekt/shared`, React 19 + TanStack Router/Query + Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-sessions-feed-design.md` (read it with `docs/superpowers/specs/2026-12-04-feed-design.md` and `2026-12-06-strava-pass-design.md`).

## Global Constraints

- **Files other sessions own; do not edit:**
  - `apps/web/src/log/*` and `apps/worker/src/routes/log.ts`
  - `apps/web/src/screens/Stack.tsx` and `apps/web/src/stack/*`
  - `apps/web/src/main.tsx` and `apps/worker/src/auth.ts`
- **Look (Strava pass):**
  - Chivo 400/500/600 only; no `font-bold`/`font-black` in new or ported code.
  - No uppercase eyebrows.
  - No outlined tag chips and no cut corners.
  - Indigo (`text-yours`, `bg-indigo`) only on the climber's own things, active and selected states, and the primary button.
- **Layout:**
  - 16 px side margins.
  - Hairline rows (`border-hair`).
  - An 8 px `bg-tile` band between sections.
  - Stats are a 13 px muted label over a 22 px/600 number.
- **Icons:** Remix Line from `design/remixIcons.tsx`. Add the paths needed: `home` (+Fill), `thumbUp` (+Fill), `chat`, `share`, `more` (reuse `dotsThree`).
- **Migration:** `apps/worker/migrations/0030_feed.sql` (0028 and 0029 are left to other branches).
- **Data:** real data only. No made-up numbers in the UI.
- **Comments:** 1 to 500 characters after trimming; 30 per author per rolling hour.

## Review Focus

- **Private session opened by link:** another climber gets a 404, the owner sees it with a "Private" note and no comment box. Test in Task 2.
- **Blocked either way:** the page 404s, and a blocked author's comments are hidden. Test in Task 2.
- **Hidden-name owner:** a stranger gets a 404. A follower sees "A climber". Test in Task 2.
- **Comment rate limit and length:** 31st in an hour → 429 `rate_limited`. 501 characters, or only spaces → 400. Test in Task 2.
- **Session with only unscored sends:** 404 for others; the owner sees the sends with their reasons. Test in Task 2.

---

### Task 1: Port `claude/feed` onto main (done by the controller, not a subagent)

**Files:**
- Bring over: everything `git diff --name-only origin/main...claude/feed` lists, except `apps/web/src/screens/FeedProto.tsx`. Use `git checkout claude/feed -- <new files>`.
- Hand-merge the shared files against main: TabBar, router, schema, index, purge, export, inbox, names, the e2e specs and `design.test.tsx`.
- Rename the migration to `0030_feed.sql` and fix the Drizzle journal entry.

- [ ] Port, resolve, `npm run typecheck` and `npm test` green.
- [ ] Commit `feat(feed): bring the feed branch onto main`.

### Task 2: Session detail and comments (worker + shared)

**Files:**
- Modify: `packages/shared/src/feed.ts`, `apps/worker/migrations/0030_feed.sql` (+ journal), `apps/worker/src/db/schema.ts`, `apps/worker/src/index.ts`, `apps/worker/src/purge.ts`, `apps/worker/src/routes/export.ts`
- Create: `apps/worker/src/routes/sessionDetail.ts`, `apps/worker/test/session-detail-route.test.ts`

**Interfaces:**
- Consumes: `feedContext`/`visibleTo` (`worker/src/feed/visible.ts`), `feedPerson` (`feed/person.ts`), `reactionTallies` (`feed/reactions.ts`), `sessionGroups.ts` grouping, `pieceName`, `holdName`.
- Produces, in `@vekt/shared`:
  - **`SessionCommentSchema`:** `{ id: string, author: FeedPerson, body: string, at: number, own: boolean }`.
  - **`SessionDetailSchema`:**
    ```
    { id, person: FeedPerson, own: boolean, private: boolean, gym: GymSlug, day: string, startAt: number,
      minutes: number | null, sends, flashes, hardest: string | null, piecesTaken: string[] /* wall ids */,
      pieceNames: string[], climbs: { ascentId, at, grade, hold, holdHex: string | null, wall, flash, scored, reason }[],
      reactions: ReactionTally, comments: SessionComment[] }
    ```
  - **`COMMENT_MAX = 500`**.
  - **`sessionId(userId, gym, day)`**, **`parseSessionId(id)`**.
- Routes:
  - `GET /api/sessions/:userId/:gym/:day` → `SessionDetail`, or 404 `{error:'not_found'}`.
  - `POST /api/sessions/:userId/:gym/:day/comments` with `{body}` → 201 `SessionComment`. 400 `invalid`, 404, or 429 `rate_limited`.
  - `DELETE /api/comments/:id` → 204. The author or the session owner may delete; anyone else gets 404.

- [ ] **Step 1: tests** in `session-detail-route.test.ts`, seeded like `feed-route.test.ts`:
  - owner sees own session, with unscored sends and their reasons;
  - another climber sees only scored sends;
  - private → 404 for others, 200 for the owner with `private: true`;
  - blocked either way → 404;
  - hidden-name owner → 404 for a stranger, 200 for a follower with `person.name === 'A climber'`;
  - `minutes` comes from `visits` (`last_seen - first_seen`), and is null with no visit row or under 10 minutes;
  - POST comment → appears in GET, `own: true`;
  - 501 characters → 400; whitespace only → 400; the 31st comment within an hour → 429;
  - comment on a private session → 404;
  - a blocked author's comment is hidden from the viewer;
  - DELETE by a third party → 404; by the session owner → 204;
  - purge removes comments by the purged account and on its sessions; export includes your comments.
- [ ] **Step 2:** run `npx vitest run test/session-detail-route.test.ts` in `apps/worker`; expect failures.
- [ ] **Step 3:**
  - Add the `session_comments` table to the migration and the schema: `id`, `owner_id`, `gym_slug`, `day`, `author_id`, `body`, `created_at`; indexes `(owner_id, gym_slug, day, created_at)` and `(author_id, created_at)`.
  - Implement the routes and mount them in `index.ts`.
- [ ] **Step 4:** tests green, plus `npm run typecheck`.
- [ ] **Step 5:** commit `feat(worker): session detail and comments`.

### Task 3: Report a comment

**Files:** `packages/shared/src/api.ts` (`REPORT_TARGETS` adds `'comment'`), `apps/worker/src/routes/reports.ts` (`ownerOf`, `realLabel`, `resolve`: Remove deletes the comment), `apps/worker/src/routes/sessionDetail.ts`, `apps/web/src/safety/api.ts` (`fetchMyReports` adds `comment`), and the existing reports tests.

- [ ] **Tests:**
  - reporting a comment → 200, and the reporter's GET no longer lists it;
  - three reporters → hidden for everyone but its author;
  - admin Remove deletes the row;
  - reporting your own comment → 400 `self`.
- [ ] Implement, run the tests green, then commit `feat: report a comment`.

### Task 4: Feed restyle and tab bar (web)

**Files:**
- `apps/web/src/design/TabBar.tsx` (Feed in Crew's slot, icon `home`) and `remixIcons.tsx`
- `apps/web/src/feed/**`, `apps/web/src/screens/Feed.tsx`
- `design.test.tsx` and `feed.test.tsx`

**Interfaces:**
- Produces `feed/Respect.tsx`: `RespectBar({ sessionId, tally, own, name, onComment, onShare, comments?: number })`. It renders the social line and the three-button action row. It is used by the card and the session page.
- Produces `feed/share.ts`: `shareSession({ title, url }): Promise<'shared' | 'copied' | 'failed'>`.

- [ ] **Tests:**
  - the tab bar lists Map, Divisions, Log, Feed, You;
  - a session card shows the title "Took X and Y" or "{Weekday} session";
  - Respect toggles `RESPECT` and the count is the total of all kinds;
  - tapping the card navigates to `/session/{id}`;
  - grade dots carry `data-grade` and no border chip.
- [ ] **Restyle:**
  - Restyle every card to spec call 2 and swap the old `Segmented` for underline tabs.
  - No `font-bold`, `rounded-xl border` cards or Phosphor `Icon` left (`grep -rnE "font-(bold|black)|Icon name=" apps/web/src/feed apps/web/src/screens/Feed.tsx` comes back empty).
- [ ] Run tests and the typecheck green, then commit `feat(web): feed in the Strava pass`.

### Task 5: Session page (web)

**Files:**
- Create: `apps/web/src/sessions/SessionPage.tsx`, `apps/web/src/sessions/useSessionDetail.ts`, `apps/web/src/sessions/Comments.tsx`, `apps/web/src/sessions/SessionPage.test.tsx`
- Modify: `apps/web/src/router.tsx` (route `/session/$id`, lazy), `apps/web/src/sessions/SessionsSection.tsx` (each row links to its page; the private switch row is kept)

**Interfaces:** consumes `SessionDetailSchema`, `RespectBar`, `shareSession`, `PersonMenu`/`ReportSheet` from `safety/*`.

- [ ] **Tests (Testing Library with a mocked fetch):**
  - renders who/where, the stats (Time at the gym only when `minutes` is not null), the climbs and the comments;
  - posting a comment calls POST and shows it;
  - an own comment offers Delete, another's offers Report;
  - a private own session shows "Private" and no composer;
  - a 404 shows "This session isn't available.".
- [ ] Implement it to the mockup `docs/superpowers/specs/sessions-feed/session.html`.
- [ ] Run tests and the typecheck green, then commit `feat(web): session page`.

### Task 6: Crew and Following in Settings, restyled

**Files:** `apps/web/src/settings/CrewSettings.tsx`, `FollowingSettings.tsx`, `apps/web/src/screens/Settings.tsx`.

- [ ] Use plain rows, pill `.vekt-cta` for primary actions, hairline pills for secondary ones, and no bold weights. The existing tests stay green. Commit `style(web): crew and following settings in the pass`.

### Task 7: e2e, click-through, docs (controller)

- [ ] Update the e2e specs (`shell`, `crew`, `sessions`) and add `session-page.spec.ts`: feed → session → respect → comment → report comment → share (copied), and You → session.
- [ ] Local worker + dev app click-through at 390 px and desktop, light and dark, with screenshots.
- [ ] Restore the fixtures with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`. Update `STATUS.md`, plus the `DESIGN.md` Crew and nav rows. Push and open the PR.
