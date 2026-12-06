# The feed and the session page, in the Strava pass (2026-12-06)

On 2026-12-06 the owner picked a Strava-style session page and feed as the first missing fitness basic. This spec brings the unmerged `claude/feed` work (spec `2026-12-04-feed-design.md`, 18 commits) onto `main`, restyles it to the Strava pass (`2026-12-06-strava-pass-design.md`), and adds a page for each gym session with reactions, comments, report/block and share.

The 2026-12-04 feed spec still holds for what the feed shows and who sees it (calls 1 to 24, the cards, follows, the private switch). This spec only lists what changes.

Mockups (static, 390 px, add `#dark`): `docs/superpowers/specs/sessions-feed/feed.html` and `session.html`, with screenshots next to them. Reference: Strava's App Store screenshots, its Home card and its activity Discussion page.

## Owner decisions this rests on

- 2026-12-04: the Feed replaces the Crew tab, and Crew moves into Settings. Posts are worked out on read. Game characters stay out.
- 2026-11-27: 18+, so comments are allowed. The old spec's "no comments" non-goal is lifted.
- 2026-12-06: the Strava pass, app-wide.

## Claude's calls (owner can veto)

1. **Tab bar:** Feed takes Crew's slot: Map, Divisions, Log, Feed, You. That keeps five tabs and Log in the middle. Strava's feed is on Home, but the map stays VEKT's home because territory is the game. The icon is Remix `home-5` (Line, Fill when active). `/crew` redirects to `/feed?view=crew`.
2. **Feed cards restyled:**
   - No card boxes. Cards are separated by the 8 px `--tile` band.
   - Each card has a 40 px round avatar, name 15/600, and a meta line "Silver Street · 2h ago" in 13 muted, with ⋯ on the right.
   - **Title, 17/600:** "Took Comp Wall 15 and Geo 20" when pieces were taken, else "Wednesday session".
   - **Stats:** Sends / Hardest / Flashes, label over number.
   - **Drawing:** the wall drawing in the climber's own ink. Indigo appears only when the climber is you.
   - **Grades:** hold-colour dots beside each grade as plain text. No outlined chips.
   - **Social line:** "Sam R. and 3 others gave respect · 2 comments".
   - **Action row:** Respect, Comment, Share, as Remix Line icons. Respect fills in the accent when it's yours.
   - Tapping the card opens the session page.
   - The other card types (raid, together, milestone, night, new set, week) get the same header and the same type and weights.
3. **One reaction button, Respect.** This is Strava's kudos. The `reactions` table and route keep all four kinds. The count shows every kind, so old Send/Burl/Clean reactions still count, and the button toggles `RESPECT`. Four glyph pills read as outlined tags, which the pass retired.
4. **Session page** at `/session/$id` (id `{userId}:{gymSlug}:{YYYY-MM-DD}`). From the top:
   - **Top bar:** back, "Session", Share.
   - **Who and where:** avatar, name, "Tue 3 Dec · 6:12 PM · Silver Street" (the first send's time), and a ⋯ menu.
     - Your own session: the private switch.
     - Someone else's: Report and Block, from `safety/PersonMenu`.
   - **Title:** as on the card.
   - **Stats, label over number, three across:**
     - **Time at the gym:** from `visits`, last seen minus first seen. It's left out when there's no visit row, or when the visit is under 10 minutes. It is never derived from send times.
     - **Sends, Flashes and Hardest.**
     - **Walls taken:** pieces that became theirs that day.
   - **The wall drawing.**
   - **8 px band, then "N climbs":** one row per scored send, with hold dot, grade, wall, and "Flash" in muted text.
     - Hardest first, then time.
     - On your own session, unscored sends also show, with their reason in muted text, as You does today.
   - **8 px band, then the social line and action row.**
   - **"N comments":** avatar, name, time, text, and a ⋯ per comment.
     - Your own comment: Delete.
     - Someone else's: Report comment, Block, and Report climber.
   - **A sticky "Add a comment" field with Post.** It isn't shown on a private session, or when signed out.
5. **Who can open a session page:** the same rules as the feed's This gym, plus followers and crew (call 3 and call 13 of the old spec).
   - The owner always can.
   - Anyone else can only when the session is public, neither has blocked the other, and the owner shows their name (or the viewer is in their crew or already follows them).
   - The owner must not be deleted and must not be a game character.
   - Everything else gets the same 404, so a link reveals nothing.
   - Others see scored sends only. A session with no scored send is a 404 for others.
6. **Comments:**
   - Plain text, 1 to 500 characters, trimmed.
   - At most 30 comments per climber per rolling hour.
   - Only people who can open the page can read or write them. Nobody can comment on a private session.
   - A comment from a climber blocked either way is hidden from the viewer.
   - The author or the session owner can delete it. A deleted comment is gone; there's no tombstone.
   - A hidden-name author shows as "A climber" to strangers, by the same rules as names elsewhere (`names.ts`).
7. **Reporting a comment:**
   - `REPORT_TARGETS` gains `comment`. The owner of a comment is its author.
   - Three reporters hide it for everyone except its author until the owner reviews it, as for FA names. The owner's review page can Clear it or Remove it; Remove deletes the comment.
   - The reporter stops seeing the comment at once (`/api/reports/mine`).
8. **Share:**
   - The Share button calls `navigator.share` with the title, "Lena's session at Silver Street", and the page URL.
   - Where there's no share sheet, it copies the URL and says "Link copied".
   - The link opens only for people allowed by call 5. The per-set recap card is about a set, not a session, so it's not reused.
9. **From You:** each session row on You is a link to its page. The private switch stays as one row on You's session list, because the feed branch put it there and the owner approved it. You itself is redesigned later.
10. **Crew in Settings:** kept as built on the feed branch (roster, invite code, ink, Leave), restyled to plain rows and pill buttons. **Following in Settings:** kept.

## Data

- **Migration `0030_feed.sql`:** `follows`, `session_privacy`, `session_comments` and the `ascents(gym_id, logged_at)` index.
  - Numbers 0028 and 0029 are left to the two open branches that both claim 0028 (projects, iOS).
  - Wrangler applies migrations by file name, so the gap is harmless.
- **`session_comments`:**
  - Columns: `id`, `owner_id`, `gym_slug`, `day`, `author_id`, `body`, `created_at`.
  - Index on (`owner_id`, `gym_slug`, `day`, `created_at`), and one on `author_id`.
  - Comments are included in the export (your own comments) and removed by the 30-day purge (authored by, or on sessions of, the purged account).

## API

- The feed routes from `claude/feed`, unchanged: `GET /api/feed`, follows, session privacy, feed reactions.
- `GET /api/sessions/:userId/:gym/:day` returns `SessionDetail`: person, gym, day, first send time, time at the gym or null, stats, pieces taken, climbs, reaction tally, comments, and `own`/`private` flags.
- `POST /api/sessions/:userId/:gym/:day/comments` with `{ body }` returns the comment.
- `DELETE /api/comments/:id`.
- The shared types live in `packages/shared/src/feed.ts`. `REPORT_TARGETS` in `api.ts` gets one more value.

## Done means

A climber signed in on a local worker with seeded data can:
- open Feed and open a session;
- give respect, comment, and report a comment;
- share the session;
- open the same page from You.

It's checked at 390 px and desktop, light and dark, with a clean console. Worker, web and e2e tests pass.
