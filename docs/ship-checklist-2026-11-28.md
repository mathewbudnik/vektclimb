# Ship checklist: multi-gym (2026-11-28)

Live is https://vektclimb.com (since 2026-11-29; www and the old https://vektclimb.dailylab.workers.dev forward there) (worker `vektclimb`, D1 `DB`). Checked read-only on 2026-11-28.

## Already done (by another session, 2026-11-28 16:35 UTC)

- [x] Live D1 has every migration through `0021_crew_ink` (`wrangler d1 migrations list DB --remote`: nothing to apply).
- [x] A worker version with the new code is live (16:35 UTC deploy): `/api/push/key` answers, so the push routes are there.

## Still to do, each on the owner's yes

1. **Set the live push key.** Live answers `{"publicKey":null}`, so nobody can get a push (the cron sweep and the instant nudge both skip without keys). Run, with a real contact address:

   ```bash
   node apps/worker/scripts/vapid-live.mjs mailto:you@example.com | npx wrangler secret bulk --cwd apps/worker
   ```

   It makes a fresh key pair and pipes it straight into Cloudflare; the private key is never shown or saved. Setting secrets rolls out a new worker version.
2. **Deploy the push-key fix** (this branch): until the key is set, the app now hides the push ask and the Settings switch instead of letting a climber grant permission and then fail.
3. **Land PR 1** (multi-gym into main), so main matches what is live.
4. **Check live by hand** at 390 px and desktop: open the map, log a climb, Continue, see the ask, Turn on, then have a second account take that wall and watch for the push on a real phone (iPhone: from the Home Screen app).

## Don't forget

- Changing VAPID keys later drops every existing subscription; climbers would have to turn push on again. Set them once.
- `PREVIEW_LOGIN_KEY` is set on live; remove it before a public launch if the preview sign-in should not exist there.
