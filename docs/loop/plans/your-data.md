# Plan: Your data, first slice (1b, lap 16)

The owner approved settings, privacy, export and delete. This lap ships the parts that can't lose anyone's data: **a settings screen with name change and export**. Privacy and delete are a second lap with their own plan:
- **Privacy switch:** it changes the league, crew and board queries.
- **Delete:** it cascades through every player table, and its confirm flow needs care.

## Worker
- `GET /api/me/export`: signed in only.
  - Returns a JSON download, `Content-Disposition: attachment; filename="vekt-export-YYYY-MM-DD.json"`, `Cache-Control: private, no-store`.
  - **Contents:** `{ exportedAt, player: { displayName, createdAt }, ascents: [...], xp: [...], scouts: [...], reactions: [...], league: [...], banners: [...] }`.
  - The player's **own rows only**. Each row keeps its own fields, plus the climb's grade label, hold colour and wall name for readability.
  - Never include other players' ids or names, emails, or session tokens.
  - Include `birthYear` (it is the player's own data).
- Name change reuses `POST /api/me/profile` (display name and birth year, same moderation). Read the route to confirm it can be called again after onboarding. If it can't, add `POST /api/me/name`, which runs the same validation.

## Web
- A `/settings` route: `Frame title="Settings"` with a back button (as `screens/Inbox.tsx` does).
- **Display name:**
  - a labelled input and a Save button
  - shows the server's validation error inline
  - says "Saved" after a successful save
- **Your data:** the line "Download everything VEKT has stored about you as a JSON file." and a "Download my data" button. It fetches `/api/me/export` and saves it via a Blob and an `<a download>`.
- **Entry point:** a "Settings" link on You, next to Sign out, with the same style.
- **Signed out:** a sign-in link.
- All targets 44 px or larger, sentence case, tokens only.

## Tests
- **Worker** (`test/export-route.test.ts`):
  - signed out → 401
  - your ascents and XP are in the export
  - another player's rows are not
  - no email anywhere in the body
  - the filename has the date
- **e2e** (`apps/web/e2e/settings.spec.ts`, mocked), at both viewports:
  - open Settings from You
  - rename and save, then "Saved" shows
  - a server error shows inline
  - Download triggers a download (Playwright `waitForEvent('download')`)
