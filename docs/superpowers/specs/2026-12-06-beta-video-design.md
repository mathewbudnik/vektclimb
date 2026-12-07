# Beta video (2026-12-06)

A climber attaches a short video of their send or try to a climb. Anyone signed in who looks at that climb can watch every climber's beta for it. Climbers already film their sends and pass them around in group chats; VEKT keeps them on the climb, where the next climber needs them.

Mockup (static HTML at 390 px, add `#dark` for black): `beta-video/mockup.html`, with `mockup-white.png` and `mockup-black.png`. The owner said "Yes, build it" on 2026-12-06.

## Owner decisions (2026-12-06)

- **Storage:** Cloudflare R2.
- **Limits:** up to 60 seconds and 100 MB per clip.
- **Who can watch:** signed-in climbers. Signed-out visitors see "Sign in to watch beta".

## Claude's calls (approved with the mockup; owner can veto)

- **One clip per climber per climb.** Posting again replaces your old clip, file included.
- **Retention:** a clip is deleted 30 days after its climb leaves Plastic (`climbs.removed_at`).
- **No transcoding.** VEKT stores the file the phone recorded.
  - An iPhone's default 1080p, 60-second clip is about 45 MB. HEVC plays in Safari, iOS and current Chrome.
  - Some older Android phones and PCs may not play HEVC.
  - A 4K clip usually exceeds 100 MB. The app says "Over 100 MB: trim it or record at 1080p".
- **The phone does the media work.**
  - On pick, the app reads the clip's length. Over 60.5 s is refused with "Up to 60 seconds: trim it in Photos first".
  - The app draws one frame (at 1 s, or at the midpoint for clips shorter than 2 s) to a JPEG poster of at most 360 px.
  - The server enforces bytes and content type only. It records the length the client sends, clamped to 0–60.
- **Content types:** only `video/mp4`, `video/quicktime` and `video/webm` for clips, and `image/jpeg` for posters. The stored type comes from that list, never echoed from the client. Every response sends `X-Content-Type-Options: nosniff`.
- **Signed playback links.** The iOS app signs in with a bearer token, so a `<video src>` can't carry auth.
  - The authed list endpoint returns per-clip URLs carrying `exp` and an HMAC (SHA-256 over `clipId.kind.exp`, keyed from `BETTER_AUTH_SECRET` with a `beta-clip:` prefix). Links last 1 hour.
  - The media endpoint checks the signature only. No new secret.
- **Range requests.** The video endpoint answers `Range` with 206 and `Content-Range`, which Safari needs.
- **Upload path.** One streamed `PUT` through the worker into R2 (`env.BETA.put(key, request.body)`), never buffered.
  - `Content-Length` is required, at most 100,000,000 bytes.
  - The poster is a separate small `PUT` (at most 300 KB).
  - No presigned S3 URLs, which would need new secrets and can't be tested locally.
- **R2 isn't on for the account yet.**
  - The binding is `BETA?: R2Bucket`, bucket `vektclimb-assets`, keys under `beta/`. In `wrangler.jsonc` it stays commented, because a deploy that names a missing bucket fails.
  - With no binding, `GET /api/beta/...` reports `enabled: false` and the app hides every beta surface.
  - Local dev uses a gitignored `apps/worker/wrangler.local.jsonc` that adds the binding. Miniflare simulates R2.
  - **To go live (owner):** enable R2 in the dashboard, run `npx wrangler r2 bucket create vektclimb-assets`, uncomment the binding, apply migration 0033 remotely, then deploy.
- **Safety, mirroring comment reports.**
  - `clip` joins `REPORT_TARGETS`. Three distinct reporters hide a clip until the owner reviews it at `/admin/reports`.
  - Remove deletes the row and both objects. Suspend works as for other targets.
  - The admin label is "V4 Yellow · Zone 3 clip by <name>", with a link to the clip.
- **Who sees a clip.** The list leaves out a clip when:
  - it is held;
  - you reported it;
  - its climber blocked you or you blocked them;
  - its climber's account is deleted or suspended.
- **Account deletion:** the purge deletes the objects first, then the rows, plus reports and holds on the clips.
- **Data export:** includes your clips (climb, kind, length, size, posted time). No URLs.
- **Session page (PR #26, now on main):**
  - A climb row whose climber has a clip on that climb shows a small play mark.
  - Tapping it opens the player on that clip, with the climb's other clips after it.
  - A private session shows nothing extra, but the clip stays on the climb: posting it was its own share.

## What gets built

### Data (migration `0033_beta_clips.sql`, local only in this PR)

`beta_clips`:

| Column | Notes |
|---|---|
| `id` | primary key |
| `user_id` | |
| `climb_id` | |
| `gym_id` | |
| `kind` | `send` or `try` |
| `duration_ms` | |
| `bytes` | |
| `content_type` | |
| `has_poster` | |
| `created_at` | |

- A unique index on `(user_id, climb_id)` holds the one-clip rule.
- An index on `(climb_id, created_at)`.

### Worker (`apps/worker/src/routes/beta.ts`, `src/beta.ts`)

- `GET /api/beta/climbs/:climbId` (signed in): `{ enabled, clips: [{ id, userId, name, own, kind, durationMs, createdAt, videoUrl, posterUrl }] }`.
  - Order: your own clip first, then newest.
  - Signed out: 401, and the app shows the sign-in line.
- `GET /api/beta/counts?climbs=a,b,c` (signed in, at most 100 ids): `{ enabled, counts: { [climbId]: n } }`, using the same visibility rules. It feeds "▶ 2 beta" on unpicked rows.
- `PUT /api/beta/climbs/:climbId?kind=send|try&durationMs=…` with the raw video body.
  - It checks the climb is live and the player not suspended.
  - It streams the body to `beta/<clipId>.<ext>` and upserts the row. A replaced clip's old objects are deleted after the row commits.
  - Returns `{ id }`.
- `PUT /api/beta/clips/:id/poster` (owner only): JPEG at most 300 KB, to `beta/<clipId>.jpg`.
- `DELETE /api/beta/clips/:id` (owner only): deletes the row, then the objects.
- `GET /api/beta/media/:id/video?exp&sig` and `.../poster?exp&sig`: signature check, R2 get with range, the stored content type, `nosniff`, `Cache-Control: private, max-age=3600`.
- The cron (the purge tick) sweeps clips whose climb was removed more than 30 days ago.

### Web

- **`apps/web/src/beta/`:**
  - `useBeta.ts` (React Query: list, counts, upload with progress via XHR, delete).
  - `BetaStrip.tsx` (the row in the mockup: Add beta tile, then clip tiles with poster, length and name, "Try" tag).
  - `BetaPlayer.tsx` (full-screen black overlay with progress bars, close, mute, swipe or tap sides for next/previous, and a "…" menu: Report clip and Block for others, Delete for your own).
  - `AddBetaSheet.tsx` (file input `accept="video/*"`, preview, Send/Try segment defaulting to Send when the climb is marked sent, Post beta, then an upload bar in place of the button, and errors).
- **`WallSheet.tsx`:** `BetaStrip` under `TryStrip` on the picked climb; "▶ n beta" in unpicked rows' meta line.
- **`sessions/SessionPage.tsx`:** play mark on climb rows with the session climber's clip. Session detail climbs gain `climbId` and `clipId`.
- **`screens/AdminReports.tsx`:** a `clip` item shows its label and a link.
- **Placement:** inside the picked row, Strava-pass tokens, Remix Line icons (`video-add-line`, `play-fill`, `more-fill`, `flag-line`, `forbid-line`, `delete-bin-line`). The player is black in both themes.

## Goals, non-goals

- **Goal:** watch beta for the climb in front of you in two taps, and post yours in three.
- **Non-goals:** trimming, editing, comments on clips, likes, a beta feed, transcoding, clips on ropes-only gyms beyond what the climb model already allows.
- **Anti-goals:**
  - a clip that plays for some climbers and silently not for others without a message;
  - a deploy from main breaking because R2 is off.

## Tests

- **Worker unit tests:** upload limits and types, replace, delete, signature expiry and tamper, range 206, visibility (held, reported, blocked either way, deleted), report flow and admin remove, purge, export, sweep.
- **Web unit tests:** `BetaStrip` and the sheet copy.
- **e2e:** upload a tiny fixture clip with `setInputFiles`, see it in the strip, open the player.
- **Browser click-through:** at 390 px and desktop in both themes, with seeded clips.
